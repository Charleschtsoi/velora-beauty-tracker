import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  resolveDemoProductByAiFields,
  resolveDemoProductByBarcode,
  resolveDemoProductManually,
} from './demoScanResolver';

describe('resolveDemoProductByBarcode', () => {
  it('matches known demo products and strips non-digit separators', () => {
    const res = resolveDemoProductByBarcode('3145-8914-18989');
    assert.ok(res.product);
    assert.equal(res.product.brand, 'CHANEL');
    assert.equal(res.matchedBy, 'barcode');
    assert.equal(res.score, 100);
  });

  it('returns null match for unknown or empty barcodes', () => {
    assert.equal(resolveDemoProductByBarcode('').product, null);
    assert.equal(resolveDemoProductByBarcode('9999999999999').product, null);
  });
});

describe('resolveDemoProductByAiFields', () => {
  it('matches a product with clear OCR cues and packaging color', () => {
    const res = resolveDemoProductByAiFields({
      brand: { value: 'KOSÉ Cosmeport', confidence: 0.9, source: 'ai' },
      name: { value: 'Suncut UV Perfect Milk SPF50+', confidence: 0.92, source: 'ai' },
      packagingColor: { value: 'yellow-gold', confidence: 0.8, source: 'ai' },
    });

    assert.ok(res.product);
    assert.equal(res.product.id, 'demo_001_suncut');
    assert.equal(res.matchedBy, 'ocr-hints');
    assert.ok(res.score >= 10);
  });

  it('rejects weak matches below score threshold', () => {
    const res = resolveDemoProductByAiFields({
      name: { value: 'Unrelated Soap Bar', confidence: 0.9, source: 'ai' },
      packagingColor: { value: 'purple', confidence: 0.8, source: 'ai' },
    });

    assert.equal(res.product, null);
  });
});

describe('resolveDemoProductManually', () => {
  it('resolves existing demo product by id and returns null for unknown id', () => {
    const found = resolveDemoProductManually('demo_001_suncut');
    assert.ok(found.product);
    assert.equal(found.matchedBy, 'presenter');

    const missing = resolveDemoProductManually('does_not_exist');
    assert.equal(missing.product, null);
    assert.equal(missing.matchedBy, null);
  });
});
