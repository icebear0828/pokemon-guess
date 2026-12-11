import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../api/catalogApi';

export function useCatalogIndex() {
  return useQuery({
    queryKey: ['catalog-index'],
    queryFn: ({ signal }) => catalogApi.getIndex(signal),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 60,
    retry: 2,
  });
}
