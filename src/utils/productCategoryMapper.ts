import { ProductCategory } from '../types/product.types';

export const PRODUCT_CATEGORY_OPTIONS: { label: string; value: ProductCategory }[] = [
  { label: 'Skincare', value: ProductCategory.SKINCARE },
  { label: 'Makeup', value: ProductCategory.MAKEUP },
  { label: 'Haircare', value: ProductCategory.HAIRCARE },
  { label: 'Fragrance', value: ProductCategory.FRAGRANCE },
  { label: 'Bodycare', value: ProductCategory.BODYCARE },
  { label: 'Nailcare', value: ProductCategory.NAILCARE },
  { label: 'Other', value: ProductCategory.OTHER },
];

/**
 * Maps an AI or barcode-provided category string to a canonical ProductCategory enum.
 */
export function mapAICategoryToEnum(aiCategory?: string): ProductCategory {
  if (!aiCategory) return ProductCategory.SKINCARE;

  const normalized = aiCategory.toLowerCase().trim();
  switch (normalized) {
    case 'skincare':
    case 'skin care':
    case 'sunscreen':
      return ProductCategory.SKINCARE;
    case 'makeup':
    case 'make-up':
    case 'cosmetics':
      return ProductCategory.MAKEUP;
    case 'haircare':
    case 'hair care':
      return ProductCategory.HAIRCARE;
    case 'fragrance':
    case 'perfume':
      return ProductCategory.FRAGRANCE;
    case 'bodycare':
    case 'body care':
      return ProductCategory.BODYCARE;
    case 'nailcare':
    case 'nail care':
      return ProductCategory.NAILCARE;
    default:
      return ProductCategory.OTHER;
  }
}
