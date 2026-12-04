// Supabase Edge Function: lookup-product
// Looks up product metadata by barcode using demo catalog -> cache -> Open Food Facts.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getClientIp,
  jsonResponse,
  OPEN_FOOD_FACTS_TIMEOUT_MS,
  optionsResponse,
  SlidingWindowRateLimiter,
  validateBarcode,
} from '../_shared/security.ts';

interface CacheRecord {
  barcode: string;
  payload: Record<string, unknown>;
  confidence: number | null;
  source: string | null;
  updated_at: string;
}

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

interface LookupResponse {
  success: boolean;
  fromCache: boolean;
  data?: Record<string, unknown>;
  confidence?: number;
  error?: string;
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SERVICE_ROLE_KEY =
  Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

if (!SUPABASE_URL) {
  console.warn('SUPABASE_URL is not set. Edge function cache/catalog lookup disabled.');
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

const CACHE_TTL_HOURS = 24 * 7; // 7 days
const rateLimiter = new SlidingWindowRateLimiter(60, 60_000); // 60 req / min per IP

function mapDemoProductRow(row: DemoProductRow): Record<string, unknown> {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    category: row.category,
    size: row.volume,
    volume: row.volume,
    expirationDate: row.expiration_date,
    productionDate: row.production_date,
    notes: row.notes,
    ingredients: row.ingredients_summary,
    routineAdvice: row.routine_advice,
    demoPhotoUri: row.demo_photo_uri,
    barcode: row.barcode,
    packagingColor: row.packaging_color,
    primaryOcrCues: row.primary_ocr_cues,
    secondaryOcrCues: row.secondary_ocr_cues,
    source: 'demo_catalog',
    confidence: 1,
    demoProduct: {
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
    },
  };
}

async function fetchFromDemoCatalog(barcode: string): Promise<LookupResponse | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from<DemoProductRow>('demo_products')
    .select(`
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
    `)
    .eq('barcode', barcode)
    .eq('enabled', true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    success: true,
    fromCache: false,
    data: mapDemoProductRow(data),
    confidence: 1,
  };
}

async function fetchFromCache(barcode: string): Promise<LookupResponse | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from<CacheRecord>('product_cache')
    .select('payload, confidence, updated_at')
    .eq('barcode', barcode)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const updatedAt = new Date(data.updated_at).getTime();
  const isFresh = Date.now() - updatedAt < CACHE_TTL_HOURS * 60 * 60 * 1000;
  if (!isFresh) {
    return null;
  }

  return {
    success: true,
    fromCache: true,
    data: data.payload,
    confidence: data.confidence ?? undefined,
  };
}

async function saveToCache(
  barcode: string,
  payload: Record<string, unknown>,
  confidence: number | undefined,
) {
  if (!supabase) return;
  await supabase.from('product_cache').upsert(
    {
      barcode,
      payload,
      confidence: confidence ?? null,
      source: 'openfoodfacts',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'barcode' },
  );
}

function mapOpenFoodFacts(
  raw: Record<string, unknown>,
): { data: Record<string, unknown>; confidence: number } {
  const product = (raw.product as Record<string, unknown> | undefined) ?? {};
  const status = raw.status;
  const confidence = status === 1 ? 0.9 : 0.3;

  const categories = Array.isArray(product.categories_tags) ? product.categories_tags : [];
  const firstCategory =
    typeof categories[0] === 'string' ? categories[0].replace('en:', '') : null;

  const cleaned = {
    name: product.product_name || null,
    brand: product.brands ? String(product.brands).split(',')[0]?.trim() ?? null : null,
    category: firstCategory,
    size: product.quantity || null,
    ingredients: product.ingredients_text || null,
    image: product.image_front_small_url || product.image_url || null,
    source: 'openfoodfacts',
    confidence,
    barcode: product._id || raw.code,
  };

  return { data: cleaned, confidence };
}

async function fetchFromOpenFoodFacts(barcode: string): Promise<{ body: LookupResponse; status: number }> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': 'VeloraBeautyTracker/1.0 (https://github.com/Charleschtsoi/velora-beauty-tracker)' },
      signal: AbortSignal.timeout(OPEN_FOOD_FACTS_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      return {
        status: 504,
        body: { success: false, fromCache: false, error: 'Barcode lookup timed out' },
      };
    }
    return {
      status: 502,
      body: { success: false, fromCache: false, error: 'Unable to reach product lookup service' },
    };
  }

  if (!res.ok) {
    return {
      status: 502,
      body: {
        success: false,
        fromCache: false,
        error: `External API error: ${res.status} ${res.statusText}`,
      },
    };
  }

  const json = (await res.json()) as Record<string, unknown>;
  if (json.status !== 1) {
    return {
      status: 404,
      body: {
        success: false,
        fromCache: false,
        error: 'Product not found in Open Food Facts',
      },
    };
  }

  const { data, confidence } = mapOpenFoodFacts(json);
  await saveToCache(barcode, data, confidence);

  return {
    status: 200,
    body: {
      success: true,
      fromCache: false,
      data,
      confidence,
    },
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return optionsResponse();
  }

  if (req.method !== 'POST') {
    return jsonResponse({ success: false, fromCache: false, error: 'Method not allowed' }, 405);
  }

  const limit = rateLimiter.check(getClientIp(req));
  if (!limit.allowed) {
    return jsonResponse(
      { success: false, fromCache: false, error: 'Too many requests. Please wait a moment.' },
      429,
      { 'Retry-After': String(limit.retryAfterSeconds) },
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const barcodeCheck = validateBarcode((body as Record<string, unknown> | null)?.barcode);

    if (!barcodeCheck.ok) {
      return jsonResponse({ success: false, fromCache: false, error: barcodeCheck.error }, 400);
    }

    const { barcode } = barcodeCheck;

    const demoCatalogResult = await fetchFromDemoCatalog(barcode);
    if (demoCatalogResult) {
      return jsonResponse(demoCatalogResult);
    }

    const cached = await fetchFromCache(barcode);
    if (cached) {
      return jsonResponse(cached);
    }

    const upstream = await fetchFromOpenFoodFacts(barcode);
    return jsonResponse(upstream.body, upstream.status);
  } catch (error) {
    console.error('lookup-product error', error);
    return jsonResponse({ success: false, fromCache: false, error: 'Unexpected error' }, 500);
  }
});
