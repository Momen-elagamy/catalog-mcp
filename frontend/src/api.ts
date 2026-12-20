export type Product = {
  id: number;
  name: string;
  name_ar?: string;
  name_en?: string;
  price: number;
  stock: number;
  description: string;
  description_ar?: string;
  description_en?: string;
  category: string;
  category_ar?: string;
  category_en?: string;
  sku: string;
  active: boolean;
  updated_at: string;
  image_url: string;
  has_image: boolean;
};

export type Shop = {
  id: number;
  slug: string;
  name: string;
  name_ar?: string;
  name_en?: string;
  city: string;
  city_ar?: string;
  city_en?: string;
  currency: string;
  policy: string;
  policy_en?: string;
  contact: string;
  contact_en?: string;
  instapay_handle?: string;
  vodafone_cash?: string;
  default_lang?: "ar" | "en";
  badge?: string;
  tagline_ar?: string;
  tagline_en?: string;
  hero_product_id?: number | null;
  has_logo?: boolean;
  logo_version?: number;
  zones?: { id: number; name_ar: string; name_en: string; fee: number; days_min: number; days_max: number }[];
};

export type CatalogPayload = {
  shop: {
    slug: string;
    name: string;
    name_ar?: string;
    name_en?: string;
    city: string;
    city_ar?: string;
    city_en?: string;
    currency: string;
    contact: string;
    contact_en?: string;
    policy: string;
    policy_en?: string;
  };
  product_count: number;
  in_stock_count: number;
  products: {
    id: number;
    name: string;
    name_ar?: string;
    name_en?: string;
    description: string;
    description_ar?: string;
    description_en?: string;
    category: string;
    category_ar?: string;
    category_en?: string;
    price: number;
    currency: string;
    in_stock: boolean;
    stock: number;
    sku: string;
  }[];
  generated_at: string;
};

export type Dashboard = {
  shop: { slug: string; name: string; name_ar?: string; name_en?: string; currency: string };
  window_days: number;
  totals: { questions: number; answered: number; no_match: number; out_of_stock: number };
  top_questions: { query: string; count: number; last_asked: string }[];
  not_in_catalog: { query: string; count: number; last_asked: string }[];
  ran_out: { id: number; name: string; name_ar?: string; name_en?: string; price: number; asked: boolean }[];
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

export type Account = {
  id: number;
  email: string;
  name: string;
  role: "owner" | "admin" | "buyer";
  is_verified: boolean;
  shop_slug: string | null;
};

export type TokenAccount = {
  access_token: string;
  shop_slug: string;
  email: string;
  name: string;
  role: "owner" | "admin" | "buyer";
};

/** One order a buyer placed with their own address. */
export type BuyerOrder = {
  id: number;
  shop_slug: string;
  shop_name: string;
  total: number;
  currency: string;
  status: string;
  created_at: string;
  token: string;
};

export type PublicShop = {
  slug: string;
  name: string;
  name_ar?: string;
  name_en?: string;
  city: string;
  city_ar?: string;
  city_en?: string;
  currency: string;
  contact: string;
  contact_en?: string;
  policy: string;
  policy_en?: string;
  instapay_handle?: string;
  vodafone_cash?: string;
  badge?: string;
  tagline?: string;
  tagline_ar?: string;
  tagline_en?: string;
  hero_product_id?: number | null;
  tagline?: string;
  tagline_ar?: string;
  tagline_en?: string;
  logo?: string;
  zones?: Zone[];
  /** The discount window running right now, if any. */
  discount?: { percent: number; label_ar: string; label_en: string; starts_at: string; ends_at: string } | null;
  products: {
    id: number;
    name: string;
    category: string;
    price: number;
    price_was?: number | null;
    stock: number;
    in_stock: boolean;
    description: string;
    image: string;
  }[];
};

export type Discount = {
  id: number;
  percent: number;
  label_ar: string;
  label_en: string;
  starts_at: string;
  ends_at: string;
  state: "running" | "scheduled" | "ended";
};

export type OrderStatus = {
  id: number;
  status: string;
  cancel_reason?: string;
  cancelled_by?: string;
  total: number;
  currency: string;
  shop_name: string;
  shop_name_en: string;
  payment_method: string;
  payment_status: string;
  has_proof: boolean;
  shipping_area_ar: string;
  shipping_area_en: string;
  shipping_fee: number;
  shipping_days: string;
  tracking_number: string;
  carrier: string;
  created_at: string;
  items: { name: string; price: number; quantity: number; product_id?: number | null }[];
};

export type Zone = { id: number; name_ar: string; name_en: string; fee: number; days_min: number; days_max: number };

export type Order = {
  id: number;
  buyer_name: string;
  buyer_phone: string;
  buyer_email?: string;
  note: string;
  total: number;
  status: string;
  created_at: string;
  payment_method?: string;
  payment_status?: string;
  has_proof?: boolean;
  token?: string;
  items: { name: string; price: number; quantity: number; product_id?: number | null }[];
};

export type AdminOverview = {
  users: number;
  orders: number;
  products: number;
  shops: {
    slug: string;
    name: string;
    name_en?: string;
    owner_id: number;
    owner_email: string;
    products: number;
    orders: number;
    questions?: number;
    revenue: number;
    disabled: boolean;
    whatsapp?: boolean;
    payments?: boolean;
    methods?: string[];
    created_at: string;
  }[];
};

export type CodeSent = { sent: boolean; provider: string; expires_in: number; dev_code: string | null };

/** Sign-up answers either with a code to type, or with a session when this
 *  deployment has no email sender configured. */
export type SignupResult = CodeSent & {
  email_delivery?: boolean;
  access_token?: string | null;
  shop_slug?: string | null;
  email?: string | null;
  name?: string;
  role?: string;
};

export const api = {
  login: (email: string, password: string) =>
    request<TokenAccount>("/api/auth/token", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  signup: (payload: {
    name: string;
    email: string;
    password: string;
    shop_name?: string;
    account_type?: "merchant" | "buyer";
  }) =>
    request<SignupResult>("/api/auth/signup", { method: "POST", body: JSON.stringify(payload) }),
  verify: (email: string, code: string) =>
    request<TokenAccount>("/api/auth/verify", { method: "POST", body: JSON.stringify({ email, code }) }),
  resend: (email: string) =>
    request<CodeSent>("/api/auth/resend", { method: "POST", body: JSON.stringify({ email }) }),
  forgot: (email: string) =>
    request<CodeSent>("/api/auth/forgot", { method: "POST", body: JSON.stringify({ email }) }),
  reset: (email: string, code: string, password: string) =>
    request<TokenAccount>("/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ email, code, password }),
    }),
  me: () => request<Account>("/api/auth/me"),
  accountOrders: () => request<BuyerOrder[]>("/api/account/orders"),
  googleStart: () => request<{ configured: boolean; url: string | null }>("/api/auth/google/start"),
  stats: () => request<{ shops: number; products: number; orders: number; answers: number }>(`/api/public/stats`),
  publicShop: (slug: string) => request<PublicShop>(`/api/public/shops/${slug}`),
  plan: (slug: string) =>
    request<{
      plan: string;
      name_ar: string;
      name_en: string;
      price: number;
      currency: string;
      expires_at: string;
      limits: { products: number; answers_per_month: number };
      usage: { products: number; answers_this_month: number };
      products_left: number;
      answers_left: number;
      at_product_limit: boolean;
      at_answer_limit: boolean;
      upgrade: { plan: string; price: number; currency: string; methods: string[] };
      instructions: { provider: string; instapay_handle: string; vodafone_cash: string; period_days: number };
      pending_request: { id: number; method: string; reference: string; status: string } | null;
    }>(`/api/shops/${slug}/plan`),
  requestPlan: (slug: string, payload: { method: string; reference: string; note?: string }) =>
    request<{ id: number; status: string }>(`/api/shops/${slug}/plan/requests`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminPlanRequests: () =>
    request<{ id: number; shop_slug: string; shop_name: string; method: string; reference: string; amount: number; created_at: string }[]>(
      "/api/admin/plan-requests"
    ),
  decidePlan: (id: number, approve: boolean) =>
    request<{ id: number; status: string }>(`/api/admin/plan-requests/${id}/decide`, {
      method: "POST",
      body: JSON.stringify({ approve }),
    }),
  mailStatus: () =>
    request<{ provider: string; configured: boolean; missing: string[]; last_error: string }>("/api/mail/status"),
  zones: (slug: string) => request<Zone[]>(`/api/shops/${slug}/zones`),
  discounts: (slug: string) => request<Discount[]>(`/api/shops/${slug}/discounts`),
  createDiscount: (
    slug: string,
    payload: { percent: number; starts_at: string; ends_at: string; label_ar: string; label_en: string },
  ) => request<Discount>(`/api/shops/${slug}/discounts`, { method: "POST", body: JSON.stringify(payload) }),
  deleteDiscount: (slug: string, id: number) =>
    request<{ deleted: boolean }>(`/api/shops/${slug}/discounts/${id}`, { method: "DELETE" }),
  addZone: (slug: string, payload: Omit<Zone, "id">) =>
    request<Zone>(`/api/shops/${slug}/zones`, { method: "POST", body: JSON.stringify(payload) }),
  deleteZone: (slug: string, id: number) =>
    request<void>(`/api/shops/${slug}/zones/${id}`, { method: "DELETE" }),
  uploadProof: (slug: string, token: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Order>(`/api/public/shops/${slug}/orders/${token}/proof`, { method: "POST", body: form });
  },
  paymentsStatus: () =>
    request<{ provider: string; configured: boolean; methods: string[] }>(`/api/payments/status`),
  whatsappStatus: () =>
    request<{ provider: string; configured: boolean; webhook_path: string; verify_token: string }>(
      `/api/whatsapp/status`,
    ),
  editOrder: (
    slug: string,
    token: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string;
      note?: string;
      items?: { product_id: number; quantity: number }[];
    },
  ) => request<OrderStatus>(`/api/public/shops/${slug}/orders/${token}`, { method: "PATCH", body: JSON.stringify(payload) }),
  cancelOrder: (slug: string, token: string, reason: string) =>
    request<OrderStatus>(`/api/public/shops/${slug}/orders/${token}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  orderStatus: (slug: string, token: string) =>
    request<OrderStatus>(`/api/public/shops/${slug}/orders/${token}`),
  placeOrder: (
    slug: string,
    payload: {
      name: string;
      phone: string;
      email?: string;
      lang?: "ar" | "en";
      note: string;
      payment_method?: string;
      payment_reference?: string;
      shipping_zone_id?: number | null;
      items: { product_id: number; quantity: number }[];
    },
  ) =>
    request<Order>(`/api/public/shops/${slug}/orders`, { method: "POST", body: JSON.stringify(payload) }),
  orders: (slug: string) => request<Order[]>(`/api/shops/${slug}/orders`),
  updateOrder: (
    slug: string,
    id: number,
    patch: { status?: string; payment_status?: string; tracking_number?: string; carrier?: string },
  ) => request<Order>(`/api/shops/${slug}/orders/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  adminOverview: () => request<AdminOverview>("/api/admin/overview"),
  setUserDisabled: (id: number, disabled: boolean) =>
    request<{ id: number; email: string; disabled: boolean }>(`/api/admin/users/${id}/disabled`, {
      method: "POST",
      body: JSON.stringify({ disabled }),
    }),
  shop: (slug: string) => request<Shop>(`/api/shops/${slug}`),
  updateShop: (slug: string, payload: Partial<Shop> & { new_slug?: string }) =>
    request<Shop>(`/api/shops/${slug}`, { method: "PATCH", body: JSON.stringify(payload) }),
  uploadShopLogo: (slug: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Shop>(`/api/shops/${slug}/logo`, { method: "POST", body: form });
  },
  removeShopLogo: (slug: string) => request<Shop>(`/api/shops/${slug}/logo`, { method: "DELETE" }),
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
  uploadProductImage: (slug: string, id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Product>(`/api/shops/${slug}/products/${id}/image`, { method: "POST", body: form });
  },
  removeProductImage: (slug: string, id: number) =>
    request<Product>(`/api/shops/${slug}/products/${id}/image`, { method: "DELETE" }),
  publish: (slug: string) =>
    request<{ status: string; catalog_url: string; product_count: number; in_stock_count: number }>(
      `/api/shops/${slug}/publish`,
      { method: "POST" }
    ),
  catalog: (slug: string) => request<CatalogPayload>(`/shops/${slug}/catalog.json`),
  ask: (slug: string, question: string, lang = "en") =>
    request<{ answer: string; result: string; matched: any[] }>(`/shops/${slug}/ask`, {
      method: "POST",
      body: JSON.stringify({ question, lang }),
    }),
  dashboard: (slug: string) => request<Dashboard>(`/api/shops/${slug}/dashboard`),
};
