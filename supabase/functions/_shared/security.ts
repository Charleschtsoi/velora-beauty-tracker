/**
 * Shared security, validation, timeout, and rate-limiting helpers for Supabase Edge Functions.
 * Uses only standard Web APIs so it executes identically in Deno and Node.js test runners.
 */

export const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
export const GEMINI_TIMEOUT_MS = 20_000;
export const OPEN_FOOD_FACTS_TIMEOUT_MS = 8_000;
export const MAX_KNOWN_FIELD_LENGTH = 300;

export const ALLOWED_KNOWN_FIELDS = [
  'name',
  'brand',
  'category',
  'packagingColor',
  'expirationDate',
  'ingredients',
  'notes',
] as const;

export type KnownFieldKey = (typeof ALLOWED_KNOWN_FIELDS)[number];
export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json',
      ...(extraHeaders ?? {}),
    },
  });
}

export function optionsResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      ...SECURITY_HEADERS,
    },
  });
}

/**
 * Inspect magic bytes of decoded image data to verify it is a genuine JPEG, PNG, or WEBP.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export type ImageValidationResult =
  | { ok: true; rawBase64: string; mimeType: AllowedImageMime; sizeBytes: number }
  | { ok: false; error: string; status: number };

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Validates a base64 (or data-URI base64) image payload:
 * - rejects empty / non-base64 strings
 * - enforces MAX_IMAGE_SIZE_BYTES before decoding
 * - verifies JPEG, PNG, or WEBP magic bytes on the header bytes
 */
export function validateBase64Image(input: unknown): ImageValidationResult {
  if (typeof input !== 'string' || !input.trim()) {
    return { ok: false, error: 'Missing imageBase64 in request body', status: 400 };
  }

  const trimmed = input.trim();
  const commaIdx = trimmed.indexOf(',');
  const rawBase64 = (commaIdx !== -1 ? trimmed.slice(commaIdx + 1) : trimmed).replace(/\s+/g, '');

  if (rawBase64.length < 16) {
    return { ok: false, error: 'Invalid base64 image payload', status: 400 };
  }

  const padding = rawBase64.endsWith('==') ? 2 : rawBase64.endsWith('=') ? 1 : 0;
  const sizeBytes = Math.floor((rawBase64.length * 3) / 4) - padding;

  if (sizeBytes <= 0) {
    return { ok: false, error: 'Image payload is empty', status: 400 };
  }

  if (sizeBytes > MAX_IMAGE_SIZE_BYTES) {
    return { ok: false, error: 'Image too large (max 4 MB)', status: 413 };
  }

  if (!BASE64_PATTERN.test(rawBase64)) {
    return { ok: false, error: 'Invalid base64 image payload', status: 400 };
  }

  // Decode just the first 24 base64 characters (18 bytes) to inspect magic bytes safely.
  let headerBytes: Uint8Array;
  try {
    const headerSlice = rawBase64.slice(0, 24);
    const decoded = atob(headerSlice);
    headerBytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) {
      headerBytes[i] = decoded.charCodeAt(i);
    }
  } catch {
    return { ok: false, error: 'Malformed base64 image encoding', status: 400 };
  }

  const mimeType = detectImageMimeFromBytes(headerBytes);
  if (!mimeType) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a JPEG, PNG, or WEBP photo.',
      status: 415,
    };
  }

  return { ok: true, rawBase64, mimeType, sizeBytes };
}

const BARCODE_PATTERN = /^[A-Za-z0-9-]{5,32}$/;

/**
 * Validates and normalizes barcode inputs (EAN-8, EAN-13, UPC-A/E, Code128, etc.).
 */
export function validateBarcode(input: unknown): { ok: true; barcode: string } | { ok: false; error: string } {
  if (typeof input !== 'string' && typeof input !== 'number') {
    return { ok: false, error: 'Invalid barcode' };
  }
  const barcode = String(input).trim();
  if (!BARCODE_PATTERN.test(barcode)) {
    return { ok: false, error: 'Invalid barcode format' };
  }
  return { ok: true, barcode };
}

/**
 * Allowlist and bound user-supplied `knownFields` before interpolating into LLM prompts.
 */
export function sanitizeKnownFields(input: unknown): Partial<Record<KnownFieldKey, string>> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const sanitized: Partial<Record<KnownFieldKey, string>> = {};

  for (const key of ALLOWED_KNOWN_FIELDS) {
    const val = record[key];
    if (typeof val === 'string') {
      const cleaned = val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_KNOWN_FIELD_LENGTH);
      if (cleaned) {
        sanitized[key] = cleaned;
      }
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('cf-connecting-ip')?.trim() || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Lightweight sliding-window in-memory rate limiter (per edge isolate).
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): RateLimitDecision {
    const cutoff = now - this.windowMs;
    const prev = this.hits.get(key) ?? [];
    const recent = prev.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    recent.push(now);
    this.hits.set(key, recent);

    // Opportunistic bound on map cardinality
    if (this.hits.size > 1000) {
      for (const [k, timestamps] of this.hits.entries()) {
        const active = timestamps.filter((ts) => ts > cutoff);
        if (active.length === 0) this.hits.delete(k);
        else this.hits.set(k, active);
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }
}
