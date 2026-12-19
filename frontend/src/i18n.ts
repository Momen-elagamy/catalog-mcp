/** Two languages, one dictionary. Arabic is the default on the buyer side. */

export type Lang = "ar" | "en";

const KEY = "catalog_mcp_lang";

type Dict = Record<string, { ar: string; en: string }>;

export const dict: Dict = {
  shop: { ar: "المتجر", en: "Shop" },
  products: { ar: "منتج", en: "products" },
  in_stock: { ar: "متوفر", en: "in stock" },
  out: { ar: "خلص", en: "out" },
  search_products: { ar: "دوّر على منتج", en: "Search products" },
  ask_shop: { ar: "اسأل عن أي حاجة", en: "Ask about anything" },
  ask: { ar: "اسأل", en: "Ask" },
  all: { ar: "الكل", en: "All" },
  only_in_stock: { ar: "المتوفر", en: "In stock" },
  only_out: { ar: "اللي خلص", en: "Out" },
  add: { ar: "أضف", en: "Add" },
  added: { ar: "في السلة", en: "In cart" },
  cart: { ar: "السلة", en: "Cart" },
  empty_cart: { ar: "السلة فاضية", en: "Your cart is empty" },
  total: { ar: "الإجمالي", en: "Total" },
  order: { ar: "اطلب", en: "Place order" },
  your_name: { ar: "اسمك", en: "Your name" },
  your_phone: { ar: "رقم الموبايل", en: "Phone number" },
  note: { ar: "ملاحظة (اختياري)", en: "Note (optional)" },
  order_sent: { ar: "وصلنا طلبك", en: "Order received" },
  order_sent_copy: { ar: "هنتواصل معاك لتأكيد الطلب.", en: "We will call you to confirm." },
  whatsapp: { ar: "كمّل على واتساب", en: "Continue on WhatsApp" },
  order_again: { ar: "اطلب حاجة تانية", en: "Order something else" },
  delivery: { ar: "التوصيل", en: "Delivery" },
  policy: { ar: "الشروط", en: "Policy" },
  no_match: { ar: "مفيش منتج بالاسم ده", en: "Nothing matches that" },
  answer: { ar: "الرد", en: "Answer" },
  catalogue: { ar: "الكتالوج", en: "Catalogue" },
  ai_page: { ar: "صفحة الذكاء", en: "AI page" },
  owner: { ar: "صاحب المحل", en: "Owner" },
  admin: { ar: "الإدارة", en: "Admin" },
  overview: { ar: "نظرة عامة", en: "Overview" },
  orders: { ar: "الطلبات", en: "Orders" },
  questions_answered: { ar: "أسئلة اتجاوبت", en: "Questions answered" },
  answer_rate: { ar: "نسبة الإجابة", en: "Answer rate" },
  not_stocked: { ar: "مش عندك", en: "Not stocked" },
  ran_out: { ar: "خلص", en: "Ran out" },
  top_questions: { ar: "أكتر الأسئلة", en: "Top questions" },
  latest_questions: { ar: "آخر الأسئلة", en: "Latest questions" },
  not_in_catalogue: { ar: "مش في الكتالوج", en: "Not in catalogue" },
  ran_out_panel: { ar: "خلص من المخزن", en: "Ran out" },
  where_landed: { ar: "الأسئلة راحت فين", en: "Where the questions landed" },
  live: { ar: "مباشر", en: "Live" },
  buyer: { ar: "اسم الشاري", en: "Buyer" },
  phone: { ar: "الموبايل", en: "Phone" },
  status: { ar: "الحالة", en: "Status" },
  new: { ar: "جديد", en: "New" },
  confirmed: { ar: "متأكد", en: "Confirmed" },
  done: { ar: "تم", en: "Done" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
  no_orders: { ar: "مفيش طلبات لسه", en: "No orders yet" },
  shops: { ar: "المحلات", en: "Shops" },
  users: { ar: "الحسابات", en: "Accounts" },
  revenue: { ar: "المبيعات", en: "Revenue" },
  disable: { ar: "اقفل الحساب", en: "Disable" },
  enable: { ar: "افتح الحساب", en: "Enable" },
  disabled: { ar: "مقفول", en: "Disabled" },
  active: { ar: "شغال", en: "Active" },
  sign_in: { ar: "دخول", en: "Sign in" },
  sign_up: { ar: "حساب جديد", en: "Create account" },
  sign_out: { ar: "خروج", en: "Sign out" },
  email: { ar: "الإيميل", en: "Email" },
  password: { ar: "الباسورد", en: "Password" },
  forgot: { ar: "نسيت الباسورد؟", en: "Forgot your password?" },
  verify_title: { ar: "أكد إيميلك", en: "Verify your email" },
  verify_copy: { ar: "بعتنا كود 6 أرقام على إيميلك.", en: "We sent a 6-digit code to your email." },
  code: { ar: "الكود", en: "Code" },
  verify: { ar: "تأكيد", en: "Verify" },
  resend: { ar: "ابعت الكود تاني", en: "Send a new code" },
  reset_title: { ar: "باسورد جديد", en: "Set a new password" },
  save: { ar: "احفظ", en: "Save" },
  back_to_sign_in: { ar: "رجوع للدخول", en: "Back to sign in" },
  shop_name: { ar: "اسم المحل", en: "Shop name" },
  your_name_label: { ar: "اسمك", en: "Your name" },
  continue_google: { ar: "كمّل بجوجل", en: "Continue with Google" },
  google_off: { ar: "جوجل هيتفعّل أول ما المفاتيح تتضاف", en: "Google turns on once the keys are added" },
  product: { ar: "المنتج", en: "Product" },
  price: { ar: "السعر", en: "Price" },
  stock: { ar: "المخزون", en: "Stock" },
  publish: { ar: "نشر للذكاء", en: "Publish to AI" },
  publishing: { ar: "بيتنشر…", en: "Publishing…" },
  add_product: { ar: "أضف منتج", en: "Add a product" },
  nothing_yet: { ar: "مفيش منتجات لسه", en: "Nothing in the catalogue yet" },
  nothing_yet_copy: { ar: "الصق قائمة أو ارفع شيت، منتج في كل سطر.", en: "Paste a list or upload a sheet, one product per line." },
  paste_list: { ar: "الصق قائمة", en: "Paste a list" },
  of_asked: { ar: "من", en: "of" },
  asked: { ar: "سؤال", en: "asked" },
  answered: { ar: "اتجاوب", en: "Answered" },
  answered_short: { ar: "من الكتالوج", en: "answered from the catalogue" },
  demand_add: { ar: "طلب تقدر تضيفه", en: "demand you could add" },
  asked_at_zero: { ar: "اتسأل عليه ومخزونه صفر", en: "asked for at zero stock" },
  asked_in: { ar: "سؤال في", en: "asked in" },
  days: { ar: "أيام", en: "days" },
  refreshing: { ar: "بيتحدث كل ثانيتين", en: "refreshing every 2s" },
  machine_sees: { ar: "اللي بيشوفه الذكاء", en: "Machine sees" },
  customer_sees: { ar: "اللي بيشوفه الشاري", en: "Customer sees" },
  same_data: { ar: "نفس البيانات في جملة", en: "same data, one sentence" },
  mcp_server: { ar: "سيرفر MCP", en: "MCP server" },
  for_ai: { ar: "لبرامج الذكاء", en: "for AI clients" },
  copy_url: { ar: "انسخ اللينك", en: "Copy URL" },
  copied: { ar: "اتنسخ", en: "Copied" },
  ask_placeholder: { ar: "اسأل المحل سؤال", en: "Ask the shop a question" },
  product_photo: { ar: "صورة المنتج", en: "Product photo" },
  upload_photo: { ar: "ارفع صورة", en: "Upload photo" },
  replace_photo: { ar: "بدّل الصورة", en: "Replace photo" },
  remove: { ar: "حذف", en: "Delete" },
  photo_link: { ar: "أو حط لينك لصورة عندك", en: "Or use a link to a photo you host" },
  save_link: { ar: "احفظ اللينك", en: "Save link" },
  close: { ar: "اقفل", en: "Close" },
  photo_saved: { ar: "الصورة اتحفظت.", en: "Photo saved." },
  photo_removed: { ar: "الصورة اتشالت.", en: "Photo removed." },
  this_week: { ar: "الأسبوع ده", en: "this week" },
  demand_to_add: { ar: "طلب تضيفه", en: "demand to add" },
  at_zero: { ar: "مخزونه صفر", en: "at zero" },
  no_questions_yet: { ar: "مفيش أسئلة لسه. اسأل سؤال من صفحة الذكاء.", en: "No questions yet. Ask one on the AI page." },
  no_feed_yet: { ar: "لسه مفيش. الأسئلة بتوصل هنا أول ما حد يسأل.", en: "Nothing yet. Questions land here the moment they are asked." },
  nothing_missing: { ar: "محدش طلب حاجة مش عندك.", en: "Nothing asked for that you don't stock." },
  all_in_stock: { ar: "كل حاجة في الكتالوج متوفرة.", en: "Everything in the catalogue is in stock." },
  restock_note: { ar: "زوّد مخزون أو ضيف منتج، والصفحة اللي الذكاء بيقراها بتتحدث معاه.", en: "Restock an item or add one, and the page the AI reads updates with it." },
  never_sees: { ar: "مش شايف الرف.", en: "It never sees the shelf." },
  never_sees_copy: { ar: "مفيش صور ولا تصميم ولا ألوان. بس المستند اللي تحت: الأسماء والأسعار والمخزون وسياسة المحل.", en: "No photos, no layout, no colour. Only the document below: names, prices, stock, the shop's policy." },
  ask_hint: { ar: "اسأل زي ما الشاري بيسأل. الرد بيجي من الكتالوج مش من موديل.", en: "Ask something a buyer would type. The answer comes from the catalogue, not from a model." },
  mcp_hint: { ar: "وجّه أي عميل MCP على اللينك ده. كل نداء بيظهر في لوحتك.", en: "Point any MCP client at that endpoint. Every call lands on your dashboard." },
  served_at: { ar: "متاح كمان كبيانات منظمة على", en: "Also served as structured data at" },
  paste_title: { ar: "الصق القائمة", en: "Paste the list" },
  paste_hint: { ar: "منتج في كل سطر: الاسم | السعر | المخزون. صف العناوين والأرقام العربية عادي.", en: "One product per line: name | price | stock. A header row and Arabic digits are fine." },
  cancel: { ar: "إلغاء", en: "Cancel" },
  import_products: { ar: "استورد المنتجات", en: "Import products" },
  selected: { ar: "مختار", en: "selected" },
  set_stock_to: { ar: "خلي المخزون", en: "Set stock to" },
  apply: { ar: "طبّق", en: "Apply" },
  clear: { ar: "إلغاء التحديد", en: "Clear selection" },
  page_of: { ar: "صفحة", en: "Page" },
  previous: { ar: "السابق", en: "Previous" },
  next: { ar: "التالي", en: "Next" },
  edits_save: { ar: "التعديل بيتحفظ أول ما تسيب الخانة", en: "edits save as you leave the field" },
  no_products_show: { ar: "مفيش منتجات تتعرض", en: "No products to show" },
  filter_clear: { ar: "شيل الفلتر", en: "Clear the filter" },
};

export function storedLang(): Lang | null {
  const value = localStorage.getItem(KEY);
  return value === "ar" || value === "en" ? value : null;
}

export function applyLang(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

export function storeLang(lang: Lang) {
  localStorage.setItem(KEY, lang);
  applyLang(lang);
}

/** "1 selected" needs the right word for the count, not just the number. */
export function selectionLabel(count: number, lang: Lang): string {
  if (lang === "en") return `${count} selected`;
  if (count === 1) return "عنصر واحد مختار";
  if (count === 2) return "عنصرين مختارين";
  if (count <= 10) return `${count} عناصر مختارة`;
  return `${count} عنصر مختار`;
}

export function translator(lang: Lang) {
  return (key: keyof typeof dict | string) => {
    const entry = dict[key as string];
    return entry ? entry[lang] : String(key);
  };
}
