import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  toUserFacingAiError,
  toUserFacingLookupError,
  toUserFacingSaveError,
  userFacingErrorCopy,
} from './userFacingErrors';

describe('toUserFacingAiError', () => {
  it('hides Edge status/response blobs', () => {
    const raw =
      'status 500 | Edge Function error | response: {"error":"GEMINI_API_KEY missing"}';
    assert.equal(toUserFacingAiError(raw), userFacingErrorCopy.aiLabelFailure);
    assert.doesNotMatch(toUserFacingAiError(raw), /GEMINI|status 500|response:/i);
  });

  it('maps network failures to unavailable copy', () => {
    assert.equal(
      toUserFacingAiError(new Error('Network request failed')),
      userFacingErrorCopy.aiServiceUnavailable,
    );
  });

  it('keeps short friendly messages', () => {
    assert.equal(
      toUserFacingAiError('Analysis failed'),
      'Analysis failed',
    );
  });
});

describe('toUserFacingLookupError', () => {
  it('hides raw Edge status blobs on barcode lookup failures', () => {
    assert.equal(
      toUserFacingLookupError('status 502 | Edge Function error | response: {}'),
      userFacingErrorCopy.barcodeLookupUnavailable,
    );
  });

  it('keeps short friendly messages', () => {
    assert.equal(
      toUserFacingLookupError('Invalid barcode format'),
      'Invalid barcode format',
    );
  });
});

describe('toUserFacingSaveError', () => {
  it('sanitizes noisy transport errors', () => {
    assert.equal(
      toUserFacingSaveError('status 401 | jwt expired'),
      userFacingErrorCopy.genericSaveFailure,
    );
  });

  it('passes through short app errors', () => {
    assert.equal(
      toUserFacingSaveError(new Error('Product was not created')),
      'Product was not created',
    );
  });
});
