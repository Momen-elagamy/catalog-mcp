export type Product = {
  id: number;
  name: string;
  price: number;
  stock: number;
  description: string;
  category: string;
  sku: string;
  active: boolean;
  updated_at: string;
};

export type Shop = {
  id: number;
  slug: string;
  name: string;
  city: string;
  currency: string;
  policy: string;
  contact: string;
};

export type CatalogPayload = {
  shop: { slug: string; name: string; city: string; currency: string; contact: string; policy: string };
  product_count: number;
  in_stock_count: number;
  products: {
    id: number;
    name: string;
    description: string;
    category: string;
    price: number;
    currency: string;
    in_stock: boolean;
    stock: number;
    sku: string;
  }[];
  generated_at: string;
};

export type Dashboard = {
  shop: { slug: string; name: string; currency: string };
  window_days: number;
  totals: { questions: number; answered: number; no_match: number; out_of_stock: number };
  top_questions: { query: string; count: number; last_asked: string }[];
  not_in_catalog: { query: string; count: number; last_asked: string }[];
  ran_out: { id: number; name: string; price: number; asked: boolean }[];
  recent: { id: number; query: string; result: string; source: string; created_at: string }[];
  live_viewers: number;
};

const TOKEN_KEY = "catalog_mcp_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";

  const response = await fetch(path, { ...options, headers });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
      /* keep the status text */
    }
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; shop_slug: string }>("/api/auth/token", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  shop: (slug: string) => request<Shop>(`/api/shops/${slug}`),
  products: (slug: string) => request<Product[]>(`/api/shops/${slug}/products`),
  createProduct: (slug: string, payload: Partial<Product>) =>
    request<Product>(`/api/shops/${slug}/products`, { method: "POST", body: JSON.stringify(payload) }),
  updateProduct: (slug: string, id: number, payload: Partial<Product>) =>
    request<Product>(`/api/shops/${slug}/products/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteProduct: (slug: string, id: number) =>
    request<void>(`/api/shops/${slug}/products/${id}`, { method: "DELETE" }),
  importText: (slug: string, text: string) =>
    request<{ created: number; updated: number; products: Product[] }>(`/api/shops/${slug}/products/import-text`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  importFile: (slug: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ created: number; updated: number; products: Product[] }>(`/api/shops/${slug}/products/import`, {
      method: "POST",
      body: form,
    });
  },
  publish: (slug: string) =>
    request<{ status: string; catalog_url: string; product_count: number; in_stock_count: number }>(
      `/api/shops/${slug}/publish`,
      { method: "POST" }
    ),
  catalog: (slug: string) => request<CatalogPayload>(`/shops/${slug}/catalog.json`),
  ask: (slug: string, question: string) =>
    request<{ answer: string; result: string; matched: any[] }>(`/shops/${slug}/ask`, {
      method: "POST",
      body: JSON.stringify({ question }),
    }),
  dashboard: (slug: string) => request<Dashboard>(`/api/shops/${slug}/dashboard`),
};
