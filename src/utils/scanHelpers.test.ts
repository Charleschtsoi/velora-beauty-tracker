import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEMO_PRODUCTS } from '../config/demoProducts';
import {
  formatDemoProductLabel,
  formatDetectionSummary,
  mapLookupDataToFields,
} from './scanHelpers';

describe('formatDemoProductLabel', () => {
  it('joins brand and product name with a middle dot', () => {
    const sample = DEMO_PRODUCTS[0];
    assert.equal(formatDemoProductLabel(sample), `${sample.brand} · ${sample.name}`);
  });
});

describe('formatDetectionSummary', () => {
  it('prefers brand and name over packaging color', () => {
    assert.equal(
      formatDetectionSummary({
        brand: { value: 'CeraVe', confidence: 0.9, source: 'ai' },
        name: { value: 'Daily Moisturizer', confidence: 0.85, source: 'ai' },
        packagingColor: { value: 'white-blue', confidence: 0.7, source: 'ai' },
      }),
      'CeraVe · Daily Moisturizer',
    );
  });

  it('falls back to packaging color when text fields are missing', () => {
    assert.equal(
      formatDetectionSummary({
        name: { value: null, confidence: null, source: 'ai' },
        packagingColor: { value: 'translucent-blue', confidence: 0.6, source: 'ai' },
      }),
      'packaging (translucent-blue)',
    );
  });

  it('returns null when nothing usable was detected', () => {
    assert.equal(formatDetectionSummary(null), null);
    assert.equal(formatDetectionSummary({}), null);
  });
});

describe('mapLookupDataToFields', () => {
  it('maps camelCase and snake_case barcode payload fields with barcode source', () => {
    const mapped = mapLookupDataToFields(
      {
        name: 'Mild Eye Makeup Remover',
        brand: 'MUJI',
        category: 'makeup',
        expiration_date: '2027-10-31',
        ingredients: 'Olive squalane',
      },
      0.92,
    );

    assert.equal(mapped.name.value, 'Mild Eye Makeup Remover');
    assert.equal(mapped.name.confidence, 0.92);
    assert.equal(mapped.name.source, 'barcode');
    assert.equal(mapped.expirationDate.value, '2027-10-31');
    assert.equal(mapped.ingredients.value, 'Olive squalane');
    assert.equal(mapped.notes.value, null);
  });

  it('handles undefined lookup payloads safely', () => {
    const mapped = mapLookupDataToFields(undefined, null);
    assert.equal(mapped.name.value, null);
    assert.equal(mapped.brand.value, null);
    assert.equal(mapped.expirationDate.value, null);
  });
});
