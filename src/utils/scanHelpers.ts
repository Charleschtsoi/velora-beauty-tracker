import type { DemoProductInput } from '../config/demoProducts';
import type { AIFieldMap } from '../services/aiService';

export function formatDemoProductLabel(product: DemoProductInput): string {
  return `${product.brand} · ${product.name}`;
}

export function formatDetectionSummary(fields?: Partial<AIFieldMap> | null): string | null {
  if (!fields) return null;
  const brand = fields.brand?.value?.trim();
  const name = fields.name?.value?.trim();
  const parts = [brand, name].filter(Boolean) as string[];
  if (parts.length > 0) return parts.join(' · ');
  const color = fields.packagingColor?.value?.trim();
  if (color) return `packaging (${color})`;
  return null;
}

export type MappedLookupFields = Record<
  string,
  { value: string | null; confidence: number | null; source: string }
>;

export function mapLookupDataToFields(
  lookupData: Record<string, unknown> | undefined,
  confidence: number | null,
): MappedLookupFields {
  return {
    name: { value: (lookupData?.name as string | null) ?? null, confidence, source: 'barcode' },
    brand: { value: (lookupData?.brand as string | null) ?? null, confidence, source: 'barcode' },
    category: { value: (lookupData?.category as string | null) ?? null, confidence, source: 'barcode' },
    expirationDate: {
      value:
        (lookupData?.expirationDate as string | null) ??
        (lookupData?.expiration_date as string | null) ??
        null,
      confidence,
      source: 'barcode',
    },
    ingredients: {
      value: (lookupData?.ingredients as string | null) ?? null,
      confidence,
      source: 'barcode',
    },
    notes: { value: null, confidence: null, source: 'barcode' },
  };
}
