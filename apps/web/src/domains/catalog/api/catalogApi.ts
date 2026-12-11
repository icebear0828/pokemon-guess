import { CatalogIndexResponseSchema, type CatalogIndexResponse } from '@pokemon/shared';
import { requestJson } from '../../../shared/http/apiClient';

export const catalogApi = {
  getIndex(signal?: AbortSignal): Promise<CatalogIndexResponse> {
    return requestJson('/api/catalog/index', CatalogIndexResponseSchema, {
      includeGuestToken: false,
      signal,
    });
  },
};
