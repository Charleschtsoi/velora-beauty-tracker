import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProductCategory } from '../types/product.types';
import { mapAICategoryToEnum, PRODUCT_CATEGORY_OPTIONS } from './productCategoryMapper';

describe('mapAICategoryToEnum', () => {
  it('defaults empty or missing category to SKINCARE', () => {
    assert.equal(mapAICategoryToEnum(undefined), ProductCategory.SKINCARE);
    assert.equal(mapAICategoryToEnum(''), ProductCategory.SKINCARE);
  });

  it('maps canonical categories and common spacing/synonym variants', () => {
    assert.equal(mapAICategoryToEnum('  Skincare '), ProductCategory.SKINCARE);
    assert.equal(mapAICategoryToEnum('Sunscreen'), ProductCategory.SKINCARE);
    assert.equal(mapAICategoryToEnum('Makeup'), ProductCategory.MAKEUP);
    assert.equal(mapAICategoryToEnum('cosmetics'), ProductCategory.MAKEUP);
    assert.equal(mapAICategoryToEnum('Hair Care'), ProductCategory.HAIRCARE);
    assert.equal(mapAICategoryToEnum('perfume'), ProductCategory.FRAGRANCE);
    assert.equal(mapAICategoryToEnum('Body Care'), ProductCategory.BODYCARE);
    assert.equal(mapAICategoryToEnum('nail care'), ProductCategory.NAILCARE);
  });

  it('falls back to OTHER for unrecognized categories', () => {
    assert.equal(mapAICategoryToEnum('accessories'), ProductCategory.OTHER);
    assert.equal(mapAICategoryToEnum('tools'), ProductCategory.OTHER);
  });
});

describe('PRODUCT_CATEGORY_OPTIONS', () => {
  it('includes every ProductCategory enum value once', () => {
    const values = PRODUCT_CATEGORY_OPTIONS.map((o) => o.value);
    assert.equal(new Set(values).size, Object.values(ProductCategory).length);
  });
});
