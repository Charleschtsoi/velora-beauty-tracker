// Supabase Edge Function: analyze-product-image
// Calls Gemini Vision API with server-side secret via x-goog-api-key header; returns strict JSON schema.
// No AI keys are exposed to the client.

import {
  getClientIp,
  jsonResponse,
  optionsResponse,
  sanitizeKnownFields,
  SlidingWindowRateLimiter,
  validateBase64Image,
} from '../_shared/security.ts';
import {
  extractFieldsWithGemini,
  UpstreamGeminiError,
  type AIFieldMap,
} from '../_shared/gemini.ts';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
const rateLimiter = new SlidingWindowRateLimiter(20, 60_000); // 20 req / min per IP

interface ResponsePayload {
  success: boolean;
  data?: AIFieldMap;
  error?: string;
  telemetry?: {
    latencyMs: number;
    parseSuccess: boolean;
    knownFieldsProvided: boolean;
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return optionsResponse();
  }

  const start = Date.now();
  let parseSuccess = false;
  let knownFieldsProvided = false;

  try {
    if (req.method !== 'POST') {
      return jsonResponse({ success: false, error: 'Method not allowed' } as ResponsePayload, 405);
    }

    const limit = rateLimiter.check(getClientIp(req));
    if (!limit.allowed) {
      return jsonResponse(
        {
          success: false,
          error: 'Too many requests. Please wait a moment and try again.',
          telemetry: { latencyMs: Date.now() - start, parseSuccess: false, knownFieldsProvided: false },
        } as ResponsePayload,
        429,
        { 'Retry-After': String(limit.retryAfterSeconds) },
      );
    }

    if (!GEMINI_API_KEY) {
      return jsonResponse(
        {
          success: false,
          error: 'AI service not configured',
          telemetry: { latencyMs: Date.now() - start, parseSuccess: false, knownFieldsProvided: false },
        } as ResponsePayload,
        500,
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse(
        {
          success: false,
          error: 'Invalid JSON request body',
          telemetry: { latencyMs: Date.now() - start, parseSuccess: false, knownFieldsProvided: false },
        } as ResponsePayload,
        400,
      );
    }

    const knownFields = sanitizeKnownFields((body as Record<string, unknown>).knownFields);
    knownFieldsProvided = knownFields !== null;

    const imageCheck = validateBase64Image(
      (body as Record<string, unknown>).imageBase64 ?? (body as Record<string, unknown>).image,
    );
    if (!imageCheck.ok) {
      return jsonResponse(
        {
          success: false,
          error: imageCheck.error,
          telemetry: { latencyMs: Date.now() - start, parseSuccess: false, knownFieldsProvided },
        } as ResponsePayload,
        imageCheck.status,
      );
    }

    const result = await extractFieldsWithGemini({
      apiKey: GEMINI_API_KEY,
      rawBase64: imageCheck.rawBase64,
      mimeType: imageCheck.mimeType,
      knownFields,
    });

    // Preserve known expiration date when model could not extract it confidently.
    if (
      knownFields?.expirationDate &&
      (!result.expirationDate.value || result.expirationDate.confidence === null)
    ) {
      result.expirationDate = {
        value: knownFields.expirationDate,
        confidence: 1,
        source: 'knownField',
      };
    }

    parseSuccess = true;

    return jsonResponse({
      success: true,
      data: result,
      telemetry: {
        latencyMs: Date.now() - start,
        parseSuccess: true,
        knownFieldsProvided,
      },
    } as ResponsePayload);
  } catch (e) {
    if (e instanceof UpstreamGeminiError) {
      return jsonResponse(
        {
          success: false,
          error: e.message,
          telemetry: { latencyMs: Date.now() - start, parseSuccess: false, knownFieldsProvided },
        } as ResponsePayload,
        e.status,
      );
    }

    const message = e instanceof Error ? e.message : 'Unknown error';
    return jsonResponse(
      {
        success: false,
        error: message,
        telemetry: { latencyMs: Date.now() - start, parseSuccess, knownFieldsProvided },
      } as ResponsePayload,
      500,
    );
  }
});
