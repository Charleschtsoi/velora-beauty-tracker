/**
 * Shared Gemini Vision extraction helper for Supabase Edge Functions.
 * Centralizes prompt construction, header-based API auth (x-goog-api-key),
 * upstream timeout enforcement, and confidence normalization.
 */

import {
  ALLOWED_KNOWN_FIELDS,
  GEMINI_TIMEOUT_MS,
  type AllowedImageMime,
  type KnownFieldKey,
} from './security.ts';

export const GEMINI_MODEL = 'gemini-2.0-flash-lite';
export const FIELDS = ALLOWED_KNOWN_FIELDS;

export type FieldKey = KnownFieldKey;

export interface AIFieldEntry {
  value: string | null;
  confidence: number | null;
  source: string;
}

export type AIFieldMap = Record<FieldKey, AIFieldEntry>;

export function summariseKnownFields(knownFields: Partial<Record<FieldKey, string>> | null): string {
  if (!knownFields || Object.keys(knownFields).length === 0) {
    return 'None';
  }
  return JSON.stringify(knownFields, null, 2);
}

export function buildExtractionPrompt(knownFields: Partial<Record<FieldKey, string>> | null): string {
  return `You are a diligent assistant extracting beauty product metadata. Use the provided label image and known fields.

Known fields (JSON):
${summariseKnownFields(knownFields)}

Return STRICT JSON with the following shape:
{
  "name": {"value": string | null, "confidence": number},
  "brand": {"value": string | null, "confidence": number},
  "category": {"value": string | null, "confidence": number},
  "packagingColor": {"value": string | null, "confidence": number},
  "expirationDate": {"value": string | null, "confidence": number, "format": "YYYY-MM-DD"},
  "ingredients": {"value": string | null, "confidence": number},
  "notes": {"value": string | null, "confidence": number}
}

- confidence MUST be between 0 and 1.
- If a value is unknown, set value to null and confidence to 0.
- packagingColor should be a short lowercase hyphenated description of the package appearance, e.g. "yellow-gold", "white-silver", "transparent-brown", "dark-red", "glass-pink", "matte-black".
- Do not invent information.`;
}

export function parseJsonFromContent(content: string): unknown {
  const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON found in response');
  return JSON.parse(match[0]);
}

function clampConfidence(raw: unknown): number | null {
  const parsed =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string'
        ? Number.parseFloat(raw)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(1, parsed));
}

export function normaliseFieldEntry(entry: unknown): { value: string | null; confidence: number | null } {
  if (entry == null) {
    return { value: null, confidence: null };
  }

  if (typeof entry === 'object' && 'value' in entry) {
    const typed = entry as { value?: unknown; confidence?: unknown };
    const rawValue = typed.value;
    return {
      value: typeof rawValue === 'string' ? rawValue.trim() || null : rawValue == null ? null : String(rawValue),
      confidence: clampConfidence(typed.confidence),
    };
  }

  return {
    value: typeof entry === 'string' ? entry.trim() || null : String(entry),
    confidence: null,
  };
}

export class UpstreamGeminiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'UpstreamGeminiError';
  }
}

export async function extractFieldsWithGemini(params: {
  apiKey: string;
  rawBase64: string;
  mimeType: AllowedImageMime;
  knownFields: Partial<Record<FieldKey, string>> | null;
}): Promise<AIFieldMap> {
  const { apiKey, rawBase64, mimeType, knownFields } = params;
  const prompt = buildExtractionPrompt(knownFields);

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: rawBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 1024,
          },
        }),
      },
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new UpstreamGeminiError('AI service timed out', 504);
    }
    throw new UpstreamGeminiError('Unable to reach AI service', 502);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = (err as { error?: { message?: string } })?.error?.message ?? res.statusText;
    throw new UpstreamGeminiError(`AI service error: ${msg}`, 502);
  }

  const data = await res.json();
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
  const raw = parseJsonFromContent(content);

  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Model response was not an object');
  }

  return FIELDS.reduce((acc, field) => {
    const { value, confidence } = normaliseFieldEntry((raw as Record<string, unknown>)[field]);
    acc[field] = {
      value: value ?? null,
      confidence: confidence ?? null,
      source: 'ai',
    };
    return acc;
  }, {} as AIFieldMap);
}
