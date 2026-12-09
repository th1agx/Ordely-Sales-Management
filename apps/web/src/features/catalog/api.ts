import {
  type ProductInput,
  type ProductUpdate,
  categoryListSchema,
  categorySchema,
  nextSkuSchema,
  productActivitySchema,
  productPageSchema,
  productSchema,
  type ProductQuery,
} from '@ordely/contracts';
import { api } from '@/lib/api';

export type ProductStatus = 'active' | 'inactive' | 'all';

export const CATEGORIES_KEY = ['categories'] as const;

export const catalogApi = {
  products: (query: {
    status: ProductStatus;
    search: string;
    categoryId?: string;
    offset?: number;
    limit?: number;
    sort?: ProductQuery['sort'];
  }) => {
    const params = new URLSearchParams({ status: query.status });
    if (query.search) params.set('search', query.search);
    if (query.categoryId) params.set('categoryId', query.categoryId);
    if (query.offset) params.set('offset', String(query.offset));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.sort && query.sort !== 'name') params.set('sort', query.sort);
    return api.get(`/products?${params}`, productPageSchema);
  },
  product: (id: string) => api.get(`/products/${id}`, productSchema),
  activity: (id: string) => api.get(`/products/${id}/activity`, productActivitySchema),
  nextSku: () => api.get('/products/next-sku', nextSkuSchema),
  createProduct: async (input: ProductInput) =>
    productSchema.parse(await api.post('/products', input)),
  updateProduct: async (id: string, input: ProductUpdate) =>
    productSchema.parse(await api.patch(`/products/${id}`, input)),
  savePhoto: async (id: string, image: Blob) =>
    productSchema.parse(await api.putFile(`/products/${id}/photo`, image)),
  removePhoto: async (id: string) => productSchema.parse(await api.delete(`/products/${id}/photo`)),
  categories: () => api.get('/categories', categoryListSchema),
  createCategory: async (name: string) =>
    categorySchema.parse(await api.post('/categories', { name })),
  renameCategory: (id: string, name: string) => api.patch(`/categories/${id}`, { name }),
  removeCategory: (id: string) => api.delete(`/categories/${id}`),
};
