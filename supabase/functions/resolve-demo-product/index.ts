// Supabase Edge Function: resolve-demo-product
// Resolves curated demo products via exact barcode match or Gemini Vision + OCR cue scoring.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getClientIp,
  jsonResponse,
  optionsResponse,
  sanitizeKnownFields,
  SlidingWindowRateLimiter,
  validateBarcode,
  validateBase64Image,
} from '../_shared/security.ts';
import {
  extractFieldsWithGemini,
  FIELDS,
  UpstreamGeminiError,
  type AIFieldMap,
} from '../_shared/gemini.ts';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SERVICE_ROLE_KEY =
  Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const rateLimiter = new SlidingWindowRateLimiter(20, 60_000); // 20 req / min per IP

interface DemoProductRow {
  id: string;
  name: string;
  brand: string;
  category: string;
  volume: string;
  expiration_date: string;
  production_date: string | null;
  notes: string;
  demo_photo_uri: string | null;
  barcode: string | null;
  primary_ocr_cues: string[];
  secondary_ocr_cues: string[];
  packaging_color: string;
  ingredients_summary: string;
  routine_advice: string;
  enabled: boolean;
  sort_order: number;
}

interface MatchResult {
  product: DemoProductRow | null;
  score: number;
  matchedCues: string[];
}

const supabase =
  SUPABASE_URL && SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeColor(value: string | null | undefined): string[] {
  if (!value) return [];
  return normalize(value)
    .split(/[\s-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);
}

function mapDemoProductRow(row: DemoProductRow) {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    category: row.category,
    volume: row.volume,
    expirationDate: row.expiration_date,
    productionDate: row.production_date,
    notes: row.notes,
    demoPhotoUri: row.demo_photo_uri,
    barcode: row.barcode,
    matcherHints: {
      primaryOcrCues: row.primary_ocr_cues,
      secondaryOcrCues: row.secondary_ocr_cues,
      packagingColor: row.packaging_color,
    },
    mockAiEnrichment: {
      ingredientsSummary: row.ingredients_summary,
      routineAdvice: row.routine_advice,
    },
  };
}

function buildHaystack(fields: Partial<AIFieldMap>): string {
  return normalize(
    FIELDS.map((key) => fields[key]?.value)
      .filter(Boolean)
      .join(' '),
  );
}

function scoreColorHint(expectedColor: string, detectedColor: string | null | undefined) {
  const expected = normalize(expectedColor);
  const detected = normalize(detectedColor ?? '');

  if (!expected || !detected) {
    return { score: 0, cue: null as string | null };
  }

  if (expected === detected) {
    return { score: 5, cue: `color:${detectedColor}` };
  }

  const expectedTokens = tokenizeColor(expectedColor);
  const detectedTokens = tokenizeColor(detectedColor);
  const overlap = expectedTokens.filter((token) => detectedTokens.includes(token));

  if (overlap.length >= 2) {
    return { score: 4, cue: `color:${detectedColor}` };
  }

  if (overlap.length === 1) {
    return { score: 2, cue: `color:${detectedColor}` };
  }

  return { score: 0, cue: null as string | null };
}

function scoreProductAgainstFields(
  product: DemoProductRow,
  fields: Partial<AIFieldMap>,
): MatchResult {
  const haystack = buildHaystack(fields);
  const detectedColor = fields.packagingColor?.value ?? null;

  if (!haystack && !detectedColor) {
    return { product: null, score: 0, matchedCues: [] };
  }

  const matchedCues: string[] = [];
  let score = 0;

  const brand = normalize(product.brand);
  const name = normalize(product.name);

  if (haystack.includes(brand)) {
    score += 7;
    matchedCues.push(product.brand);
  }

  const nameTokens = name
    .split(' ')
    .filter((token) => token.length >= 4)
    .slice(0, 3);
  const matchedNameTokens = nameTokens.filter((token) => haystack.includes(token));
  score += matchedNameTokens.length * 3;
  matchedCues.push(...matchedNameTokens);

  product.primary_ocr_cues.forEach((cue) => {
    const normalizedCue = normalize(cue);
    if (normalizedCue && haystack.includes(normalizedCue)) {
      score += 10;
      matchedCues.push(cue);
    }
  });

  product.secondary_ocr_cues.forEach((cue) => {
    const normalizedCue = normalize(cue);
    if (normalizedCue && haystack.includes(normalizedCue)) {
      score += 4;
      matchedCues.push(cue);
    }
  });

  const colorScore = scoreColorHint(product.packaging_color, detectedColor);
  score += colorScore.score;
  if (colorScore.cue) {
    matchedCues.push(colorScore.cue);
  }

  if (score === 0) {
    return { product: null, score: 0, matchedCues: [] };
  }

  return {
    product,
    score,
    matchedCues: Array.from(new Set(matchedCues)),
  };
}

const DEMO_PRODUCT_COLUMNS = `
  id,
  name,
  brand,
  category,
  volume,
  expiration_date,
  production_date,
  notes,
  demo_photo_uri,
  barcode,
  primary_ocr_cues,
  secondary_ocr_cues,
  packaging_color,
  ingredients_summary,
  routine_advice,
  enabled,
  sort_order
`;

async function fetchEnabledDemoProducts(): Promise<DemoProductRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from<DemoProductRow>('demo_products')
    .select(DEMO_PRODUCT_COLUMNS)
    .eq('enabled', true)
    .order('sort_order', { ascending: true });

  if (error || !data) {
    return [];
  }

  return data;
}

async function fetchDemoProductByBarcode(barcode: string): Promise<DemoProductRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from<DemoProductRow>('demo_products')
    .select(DEMO_PRODUCT_COLUMNS)
    .eq('barcode', barcode)
    .eq('enabled', true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return optionsResponse();
  }

  const start = Date.now();

  try {
    if (req.method !== 'POST') {
      return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
    }

    const limit = rateLimiter.check(getClientIp(req));
    if (!limit.allowed) {
      return jsonResponse(
        {
          success: false,
          error: 'Too many requests. Please wait a moment and try again.',
          telemetry: { latencyMs: Date.now() - start },
        },
        429,
        { 'Retry-After': String(limit.retryAfterSeconds) },
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ success: false, error: 'Invalid JSON request body' }, 400);
    }

    const payload = body as Record<string, unknown>;
    const knownFields = sanitizeKnownFields(payload.knownFields);

    if (payload.barcode != null && String(payload.barcode).trim() !== '') {
      const barcodeCheck = validateBarcode(payload.barcode);
      if (barcodeCheck.ok) {
        const exactMatch = await fetchDemoProductByBarcode(barcodeCheck.barcode);
        if (exactMatch) {
          return jsonResponse({
            success: true,
            matched: true,
            confidence: 1,
            product: mapDemoProductRow(exactMatch),
            matchedCues: [barcodeCheck.barcode],
            extractedFields: null,
            candidates: [],
            telemetry: {
              latencyMs: Date.now() - start,
              knownFieldsProvided: knownFields !== null,
              matchSource: 'barcode',
            },
          });
        }
      }
    }

    if (!GEMINI_API_KEY) {
      return jsonResponse({ success: false, error: 'AI service not configured' }, 500);
    }

    const imageCheck = validateBase64Image(payload.imageBase64 ?? payload.image);
    if (!imageCheck.ok) {
      return jsonResponse({ success: false, error: imageCheck.error }, imageCheck.status);
    }

    const products = await fetchEnabledDemoProducts();
    if (products.length === 0) {
      return jsonResponse({ success: false, error: 'No demo products configured' }, 500);
    }

    const extractedFields = await extractFieldsWithGemini({
      apiKey: GEMINI_API_KEY,
      rawBase64: imageCheck.rawBase64,
      mimeType: imageCheck.mimeType,
      knownFields,
    });

    const ranked = products
      .map((product) => scoreProductAgainstFields(product, extractedFields))
      .filter((result) => result.product)
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    const runnerUp = ranked[1];
    const matched =
      !!best?.product && best.score >= 10 && (!runnerUp || best.score - runnerUp.score >= 3);

    return jsonResponse({
      success: true,
      matched,
      confidence: best?.score ?? 0,
      product: matched && best?.product ? mapDemoProductRow(best.product) : null,
      matchedCues: matched ? best.matchedCues : [],
      extractedFields,
      candidates: ranked
        .slice(0, 3)
        .map((result) => result.product)
        .filter(Boolean)
        .map((product) => mapDemoProductRow(product as DemoProductRow)),
      telemetry: {
        latencyMs: Date.now() - start,
        knownFieldsProvided: knownFields !== null,
        matchSource: matched ? 'ocr-hints' : 'candidate-list',
      },
    });
  } catch (error) {
    if (error instanceof UpstreamGeminiError) {
      return jsonResponse(
        {
          success: false,
          error: error.message,
          telemetry: { latencyMs: Date.now() - start },
        },
        error.status,
      );
    }

    const message = error instanceof Error ? error.message : 'Unexpected error';
    return jsonResponse(
      {
        success: false,
        error: message,
        telemetry: { latencyMs: Date.now() - start },
      },
      500,
    );
  }
});
