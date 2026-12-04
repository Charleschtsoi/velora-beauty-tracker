import { supabase } from './supabase';
import { toUserFacingLookupError } from '../utils/userFacingErrors';

export interface BarcodeLookupField {
  value: string | null;
  confidence: number | null;
  source: string;
}

export type BarcodeLookupResult = {
  success: boolean;
  fromCache: boolean;
  data?: Record<string, unknown>;
  confidence?: number;
  error?: string;
};

const EDGE_FUNCTION_NAME = 'lookup-product';

export async function lookupProductByBarcode(barcode: string): Promise<BarcodeLookupResult> {
  try {
    const { data, error } = await supabase.functions.invoke<BarcodeLookupResult>(EDGE_FUNCTION_NAME, {
      body: { barcode },
    });

    if (error) {
      return {
        success: false,
        error: toUserFacingLookupError(error),
        fromCache: false,
      };
    }

    if (!data) {
      return {
        success: false,
        error: toUserFacingLookupError('No response from lookup-product function'),
        fromCache: false,
      };
    }

    return data;
  } catch (err: unknown) {
    return {
      success: false,
      error: toUserFacingLookupError(err),
      fromCache: false,
    };
  }
}
