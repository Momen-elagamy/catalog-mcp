/** Two languages, one dictionary. Arabic is the default on the buyer side.
 *  Arabic is formal (فصحى), never colloquial, and every visible string in
 *  Arabic mode comes from here - no Latin words leak through the UI. */

export type Lang = "ar" | "en";

const KEY = "catalog_mcp_lang";

type Dict = Record<string, { ar: string; en: string }>;

export const dict: Dict = {
  shop: { ar: "المتجر", en: "Shop" },
  products: { ar: "منتج", en: "products" },
  products_tile: { ar: "المنتجات", en: "Products" },
  in_stock: { ar: "متوفر", en: "in stock" },
  out: { ar: "نفد", en: "out" },
  search_products: { ar: "ابحث عن منتج", en: "Search products" },
  ask_shop: { ar: "اسأل عن أي شيء", en: "Ask about anything" },
  assistant: { ar: "المساعد", en: "Assistant" },
  checkout_title: { ar: "إتمام الطلب", en: "Checkout" },
  and: { ar: "و", en: "&" },
  ask: { ar: "اسأل", en: "Ask" },
  all: { ar: "الكل", en: "All" },
  only_in_stock: { ar: "المتوفر", en: "In stock" },
  only_out: { ar: "النافد", en: "Out" },
  add: { ar: "أضف", en: "Add" },
  added_check: { ar: "تمت الإضافة", en: "Added" },
  shop_powered: { ar: "متجر يعمل على دكان", en: "A shop running on Dokkan" },
  downloads_title: { ar: "ملفات الهوية", en: "Brand files" },
  downloads_lede: {
    ar: "الشعار ودليل الهوية، جاهزة للتنزيل. نفس الملفات التي بُني بها هذا الموقع.",
    en: "The logo and the identity guide, ready to download. The same files this site was built from.",
  },
  downloads_note: {
    ar: "الحزمة تشمل الشعار العربي والإنجليزي بصيغتي SVG وPNG، والعلامة، وأيقونة المتصفح، وخط روبيك.",
    en: "The kit holds the Arabic and English lockups in SVG and PNG, the mark, the browser icon, and the Rubik typeface.",
  },
  download: { ar: "تنزيل", en: "Download" },
  sale: { ar: "عرض", en: "Sale" },
  discounts_title: { ar: "عرض سعري مؤقت", en: "A timed sale" },
  discount_none: { ar: "لا يوجد عرض يعمل الآن", en: "No sale running" },
  discounts_sub: {
    ar: "حدّد نسبة وموعد بداية ونهاية. المتجر يعرض السعر القديم مشطوبًا والسعر الجديد، ويرجع السعر وحده بعد انتهاء المدة.",
    en: "Set a percentage, a start and an end. The shop shows the old price struck through and the new one, and the price returns by itself when the window closes.",
  },
  discount_percent: { ar: "نسبة الخصم %", en: "Percent off %" },
  discount_from: { ar: "من", en: "From" },
  discount_to: { ar: "إلى", en: "To" },
  discount_label: { ar: "وصف العرض", en: "Sale label" },
  discount_label_hint: { ar: "مثال: عرض نهاية الأسبوع", en: "e.g. Weekend sale" },
  discount_add: { ar: "أضف العرض", en: "Schedule the sale" },
  discount_remove: { ar: "إلغاء", en: "Remove" },
  discount_remove_confirm: {
    ar: "إلغاء هذا العرض؟ يرجع السعر الأصلي فورًا.",
    en: "Remove this sale? The original price comes back straight away.",
  },
  sign_out_confirm: { ar: "تسجيل الخروج من هذا الحساب؟", en: "Sign out of this account?" },
  discount_running: { ar: "يعمل الآن", en: "Running" },
  discount_scheduled: { ar: "لم يبدأ", en: "Scheduled" },
  discount_ended: { ar: "انتهى", en: "Ended" },
  discount_percent_note: { ar: "النسبة بين 1 و90.", en: "The percentage has to be between 1 and 90." },
  discount_dates_note: { ar: "حدّد تاريخ البداية والنهاية.", en: "Pick a start and an end date." },
  brand_kit_name: { ar: "حزمة الهوية الكاملة", en: "The full brand kit" },
  brand_kit_note: {
    ar: "الشعار العربي والإنجليزي والعلامة والأيقونة والخط، لكل خلفية.",
    en: "The Arabic and English lockups, the mark, the icon and the typeface, for either background.",
  },
  brand_guide_ar_name: { ar: "دليل الهوية، عربي", en: "Identity guide, Arabic" },
  brand_guide_ar_note: {
    ar: "الألوان والخطوط وقواعد الاستخدام، مشروحة بالعربية.",
    en: "The colours, the type and the usage rules, explained in Arabic.",
  },
  brand_guide_en_name: { ar: "دليل الهوية، إنجليزي", en: "Identity guide, English" },
  brand_guide_en_note: {
    ar: "نفس الدليل بالإنجليزية.",
    en: "The same guide in English.",
  },
  brand_files_link: { ar: "ملفات الهوية", en: "Brand files" },
  receipt_keep: {
    ar: "احتفظ برقم الطلب ورابط المتابعة. صاحب المتجر سيتواصل معك على رقمك لتأكيد التسليم.",
    en: "Keep the order number and the tracking link. The shop will contact you on your number to confirm delivery.",
  },
  shop_now: { ar: "تسوق الآن", en: "Shop now" },
  shop_empty_title: { ar: "المتجر قيد الإنشاء", en: "This shop is still being set up" },
  shop_empty_copy: {
    ar: "لم تُضف منتجات إلى هذا المتجر بعد. عُد إلى هذه الصفحة قريبًا.",
    en: "No products have been added to this shop yet. Check back soon.",
  },
  contact_shop: { ar: "تواصل مع المتجر", en: "Contact the shop" },
  added: { ar: "في السلة", en: "In cart" },
  cart: { ar: "السلة", en: "Cart" },
  empty_cart: { ar: "سلتك فارغة", en: "Your cart is empty" },
  total: { ar: "الإجمالي", en: "Total" },
  order: { ar: "اطلب", en: "Place order" },
  your_name: { ar: "اسمك", en: "Your name" },
  confirm_delete_product: { ar: "حذف منتج", en: "Delete product" },
  confirm_delete_product_body: {
    ar: "سيُحذف «{name}» من الكتالوج، ولن يظهر للعميل بعد ذلك. لا يمكن التراجع.",
    en: "“{name}” will be removed from the catalogue and the shop page. This cannot be undone.",
  },
  confirm_delete_selected: { ar: "حذف المنتجات المحددة", en: "Delete the selected products" },
  confirm_delete_selected_body: {
    ar: "سيُحذف {n} منتجًا من الكتالوج. لا يمكن التراجع.",
    en: "{n} products will be removed from the catalogue. This cannot be undone.",
  },
  confirm_delete_yes: { ar: "حذف", en: "Delete" },
  confirm_delete_no: { ar: "إلغاء", en: "Cancel" },
  stock_set_flash: { ar: "تم ضبط المخزون على {n} لهذه المنتجات.", en: "Stock set to {n} for those products." },
  selection_removed_flash: { ar: "تم حذف المنتجات المحددة.", en: "The selected products were removed." },
  address_title: { ar: "عنوان التوصيل", en: "Delivery address" },
  address_hint: {
    ar: "الحقول المعلّمة بـ * مطلوبة. اكتب العنوان كما يعرفه المندوب.",
    en: "Fields marked * are required. Write it the way a courier would need it.",
  },
  addr_governorate: { ar: "المحافظة *", en: "Governorate *" },
  addr_city: { ar: "المدينة أو المركز *", en: "City *" },
  addr_area: { ar: "المنطقة أو الحي *", en: "Area *" },
  addr_street: { ar: "الشارع *", en: "Street *" },
  addr_building: { ar: "رقم العمارة *", en: "Building number *" },
  addr_floor: { ar: "الدور (اختياري)", en: "Floor (optional)" },
  addr_apartment: { ar: "الشقة (اختياري)", en: "Apartment (optional)" },
  addr_landmark: { ar: "علامة مميزة أو ملاحظات (اختياري)", en: "Landmark or notes (optional)" },
  addr_required: {
    ar: "أكمل عنوان التوصيل: المحافظة والمدينة والمنطقة والشارع ورقم العمارة.",
    en: "Complete the delivery address: governorate, city, area, street and building number.",
  },
  your_phone: { ar: "رقم الهاتف", en: "Phone number" },
  your_email: { ar: "بريدك الإلكتروني (اختياري)", en: "Your email (optional)" },
  email_hint: {
    ar: "لا نرسل بريدًا الآن. تأكيد الطلب ورابط متابعته يظهران في صفحة الطلب بعد الإرسال.",
    en: "No email is sent yet. Your confirmation and tracking link appear on the order page after you send it.",
  },
  mail_unconfigured_title: { ar: "البريد الإلكتروني غير مُهيّأ", en: "Email is not configured" },
  mail_unconfigured_body: {
    ar: "لن يصل تأكيد الطلب إلى العميل ولا تنبيه الطلب الجديد إليك حتى تُضاف مفاتيح مزوّد البريد.",
    en: "Order confirmations and new-order alerts will not be delivered until the mail provider keys are added.",
  },
  mail_missing_keys: { ar: "المفاتيح الناقصة", en: "Missing keys" },
  mail_provider: { ar: "مزوّد البريد", en: "Mail provider" },
  mail_last_error: { ar: "آخر خطأ في الإرسال", en: "Last delivery error" },
  mail_ready: { ar: "البريد الإلكتروني يعمل.", en: "Email is working." },
  hero_product: { ar: "منتج الواجهة", en: "Hero product" },
  hero_product_auto: { ar: "تلقائي (أول منتج متوفر)", en: "Automatic (first product in stock)" },
  hero_product_hint: {
    ar: "المنتج الذي يظهر في أعلى صفحة المتجر. اختر منتجًا بصورته واضحة.",
    en: "The product shown at the top of the shop page. Pick one with a clear photo.",
  },
  plan_panel: { ar: "الخطة", en: "Plan" },
  plan_current: { ar: "خطتك الحالية", en: "Your plan" },
  plan_products_used: { ar: "المنتجات", en: "Products" },
  plan_answers_used: { ar: "الأسئلة هذا الشهر", en: "Questions this month" },
  plan_of: { ar: "من", en: "of" },
  plan_at_limit: {
    ar: "وصلت إلى حد الخطة المجانية. لن تُضاف منتجات جديدة حتى ترقية الخطة.",
    en: "You have reached the free plan limit. No new products can be added until the plan is upgraded.",
  },
  plan_near_limit: {
    ar: "بقي القليل على حد الخطة المجانية.",
    en: "You are close to the free plan limit.",
  },
  plan_upgrade_title: { ar: "الترقية إلى الخطة المدفوعة", en: "Upgrade to the paid plan" },
  plan_upgrade_body: {
    ar: "حوّل المبلغ بأحد الطريقتين، ثم أدخل رقم العملية هنا ليصل طلبك إلى إدارة الموقع للتفعيل.",
    en: "Transfer the amount by either method, then enter the transaction reference here so the site admin can activate it.",
  },
  plan_period: { ar: "لمدة 30 يومًا", en: "for 30 days" },
  plan_reference: { ar: "رقم عملية التحويل", en: "Transfer reference" },
  plan_submit: { ar: "أرسل طلب الترقية", en: "Send the upgrade request" },
  plan_sent: { ar: "وصل طلبك، وسيُفعّل بعد التأكد من التحويل.", en: "Request received; it activates once the transfer is confirmed." },
  plan_pending: { ar: "طلب ترقية قيد المراجعة.", en: "An upgrade request is being reviewed." },
  plan_active: { ar: "الخطة المدفوعة مُفعّلة.", en: "The paid plan is active." },
  plan_expires: { ar: "تنتهي في", en: "Ends on" },
  plan_method: { ar: "طريقة التحويل", en: "Transfer method" },
  plan_no_handles: {
    ar: "أضف رقم إنستاباي أو فودافون كاش في بيانات المتجر ليظهر هنا.",
    en: "Add an InstaPay or Vodafone Cash handle in the shop details to see it here.",
  },
  plan_limit_products: {
    ar: "وصلت إلى حد الخطة المجانية للمنتجات. رقِّ الخطة لإضافة المزيد.",
    en: "You reached the free plan product limit. Upgrade to add more.",
  },
  plan_already_pro: { ar: "خطتك مدفوعة بالفعل.", en: "Your plan is already paid." },
  plan_request_pending: { ar: "لديك طلب ترقية قيد المراجعة.", en: "You already have an upgrade request pending." },
  plan_bad_method: { ar: "اختر طريقة تحويل صحيحة.", en: "Pick a valid transfer method." },
  plan_reference_required: { ar: "أدخل رقم عملية التحويل.", en: "Enter the transfer reference." },
  admin_plans: { ar: "طلبات الترقية", en: "Upgrade requests" },
  admin_plans_empty: { ar: "لا توجد طلبات ترقية معلّقة.", en: "No upgrade requests are pending." },
  admin_approve: { ar: "فعّل", en: "Approve" },
  admin_reject: { ar: "ارفض", en: "Reject" },
  admin_reference: { ar: "رقم العملية", en: "Reference" },
  note: { ar: "ملاحظة (اختياري)", en: "Note (optional)" },
  order_sent: { ar: "وصلنا طلبك", en: "Order received" },
  order_sent_copy: {
    ar: "سيتواصل معك المتجر على رقمك لتأكيد التسليم. لا يُرسل بريد الآن، وتفاصيل الطلب في صفحة المتابعة.",
    en: "The shop will call you to confirm delivery. No email is sent yet; the details live on the tracking page.",
  },
  whatsapp: { ar: "تابع على واتساب", en: "Continue on WhatsApp" },
  order_again: { ar: "اطلب شيئًا آخر", en: "Order something else" },
  delivery: { ar: "التوصيل", en: "Delivery" },
  no_match: { ar: "لا يوجد منتج بهذا الاسم", en: "Nothing matches that" },
  answer: { ar: "الرد", en: "Answer" },
  catalogue: { ar: "الكتالوج", en: "Catalogue" },
  ai_reads: { ar: "اللي بيقراه ChatGPT", en: "what ChatGPT reads" },
  ai_page: { ar: "صفحة الذكاء الاصطناعي", en: "AI page" },
  owner: { ar: "المالك", en: "Owner" },
  dashboard: { ar: "نظرة عامة", en: "Overview" },
  whatsapp_connected: { ar: "واتساب متصل", en: "WhatsApp connected" },
  whatsapp_off: { ar: "واتساب غير متصل", en: "WhatsApp off" },
  method_cod: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
  method_instapay: { ar: "إنستاباي", en: "InstaPay" },
  method_vodafone: { ar: "فودافون كاش", en: "Vodafone Cash" },
  method_card: { ar: "بطاقة", en: "Card" },
  dashboard_title: { ar: "لوحة التحكم", en: "Dashboard" },
  admin: { ar: "الإدارة", en: "Admin" },
  overview: { ar: "نظرة عامة", en: "Overview" },
  orders: { ar: "الطلبات", en: "Orders" },
  questions_answered: { ar: "أسئلة تمت الإجابة عنها", en: "Questions answered" },
  answer_rate: { ar: "نسبة الإجابة", en: "Answer rate" },
  not_stocked: { ar: "غير موجود في الكتالوج", en: "Not stocked" },
  ran_out: { ar: "نفد من المخزون", en: "Ran out" },
  top_questions: { ar: "أكثر الأسئلة", en: "Top questions" },
  latest_questions: { ar: "أحدث الأسئلة", en: "Latest questions" },
  not_in_catalogue: { ar: "غير موجود في الكتالوج", en: "Not in catalogue" },
  ran_out_panel: { ar: "نفد من المخزون", en: "Ran out" },
  // The week's demand, as one ranked list: what buyers asked for and the shop
  // could not give them.
  demand_week_title: { ar: "الطلب الأسبوعي", en: "This week's demand" },
  demand_week_lede: {
    ar: "ما سأل عنه المشترون ولم يجده المتجر، مرتبًا حسب عدد الأسئلة. من هذه القائمة تعرف ما تضيفه إلى الكتالوج وما تعيد توريده.",
    en: "What buyers asked for and the shop could not give them, ranked by how many asked. This is the list to stock from.",
  },
  demand_week_asks: { ar: "سؤال بلا إجابة", en: "unanswered asks" },
  demand_week_empty: {
    ar: "لم يبقَ سؤال بلا إجابة هذا الأسبوع.",
    en: "Nothing went unanswered this week.",
  },
  demand_add_item: { ar: "أضفه إلى الكتالوج", en: "Add to catalogue" },
  demand_restock: { ar: "أعد توريده", en: "Restock" },
  demand_wordings: { ar: "كما كتبها المشترون", en: "As buyers wrote it" },
  demand_rank: { ar: "الترتيب", en: "Rank" },
  // The assistant offering the nearest thing the shop does have.
  alt_suggested: { ar: "بديل متوفر", en: "In stock instead" },
  alt_add: { ar: "أضف البديل", en: "Add the alternative" },
  where_landed: { ar: "أين ذهبت الأسئلة", en: "Where the questions landed" },
  view_all: { ar: "عرض الكل", en: "View all" },
  state_in: { ar: "متوفر", en: "In stock" },
  state_out: { ar: "نفد من المخزون", en: "Out of stock" },
  state_off: { ar: "غير موجود في الكتالوج", en: "Not in catalogue" },
  product_state: { ar: "حالة المنتج", en: "Product state" },
  status: { ar: "الحالة", en: "Status" },
  shortcuts: { ar: "اختصارات", en: "Shortcuts" },
  next_step: { ar: "الخطوة التالية", en: "Next step" },
  order_controls: { ar: "تحكم في الطلب", en: "Order controls" },
  latest_orders: { ar: "آخر الطلبات", en: "Latest orders" },
  activity: { ar: "النشاط", en: "Activity" },
  seg_latest: { ar: "أحدث", en: "Latest" },
  seg_top: { ar: "الأكثر", en: "Top" },
  seg_missing: { ar: "غير موجود", en: "Missing" },
  source_site: { ar: "الموقع", en: "Site" },
  source_whatsapp: { ar: "واتساب", en: "WhatsApp" },
  source_mcp: { ar: "مساعد ذكي", en: "Assistant" },
  group_open: { ar: "اعرض كل الأسئلة", en: "Show every question" },
  group_close: { ar: "اطوِ الأسئلة", en: "Hide the questions" },
  seg_out: { ar: "نفد", en: "Ran out" },
  settings_group: { ar: "إعدادات المتجر", en: "Shop settings" },
  settings_group_hint: { ar: "البيانات، واتساب، الخطة، والمشاركة", en: "Details, WhatsApp, plan and sharing" },
  shortcut_orders: { ar: "الطلبات", en: "Orders" },
  shortcut_add: { ar: "أضف منتجًا", en: "Add product" },
  shortcut_sale: { ar: "عرض سعر", en: "A sale" },
  shortcut_shop: { ar: "المتجر", en: "Shop" },
  open_orders: { ar: "طلبات تحتاج عملًا", en: "Orders needing work" },
  no_open_orders: { ar: "لا يوجد طلب يحتاج عملًا الآن", en: "Nothing waiting right now" },
  distribution: { ar: "توزيع الأسئلة", en: "Where questions went" },
  live: { ar: "مباشر", en: "Live" },
  live_polling: { ar: "مباشر · تحديث دوري", en: "Live · polling" },
  live_streaming: { ar: "مباشر · بث حي", en: "Live · streaming" },
  reconnecting: { ar: "إعادة الاتصال", en: "Reconnecting" },
  streaming_note: { ar: "بث حي", en: "streaming" },
  last: { ar: "آخر", en: "Last" },
  just_now: { ar: "الآن", en: "just now" },
  minutes_ago: { ar: "قبل {n} دقيقة", en: "{n}m ago" },
  hours_ago: { ar: "قبل {n} ساعة", en: "{n}h ago" },
  days_ago: { ar: "قبل {n} يوم", en: "{n}d ago" },
  error_dashboard: { ar: "تعذر تحميل لوحة التحكم", en: "Could not load the dashboard" },
  buyer: { ar: "اسم المشتري", en: "Buyer" },
  phone: { ar: "الهاتف", en: "Phone" },
  new: { ar: "جديد", en: "New" },
  preparing: { ar: "قيد التجهيز", en: "Preparing" },
  out_for_delivery: { ar: "في الطريق إليك", en: "Out for delivery" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
  track_order: { ar: "تابع الطلب", en: "Track order" },
  order_status: { ar: "حالة الطلب", en: "Order status" },
  cancel_reason_label: { ar: "سبب الإلغاء", en: "Reason for cancelling" },
  cancel_reason_ask: {
    ar: "اكتب سبب الإلغاء (مطلوب).",
    en: "Type the reason for cancelling (required).",
  },
  cancel_reason_show: { ar: "سبب الإلغاء", en: "Cancelled because" },
  cancel_reason_hint: {
    ar: "لا يمكن الإلغاء بدون سبب. السبب يظهر للمتجر.",
    en: "A reason is required. The shop sees it.",
  },
  order_shipped_note: {
    ar: "تم شحن هذا الطلب، ولا يمكن تعديله أو إلغاؤه بعد الشحن.",
    en: "This order has shipped and can no longer be changed or cancelled.",
  },
  order_open_note: {
    ar: "يمكنك تعديل الطلب أو إلغاؤه حتى يخرج للتوصيل. بعد الشحن لا يتغير.",
    en: "You can change or cancel this order until it ships. After that it is fixed.",
  },
  edit_order: { ar: "تعديل الطلب", en: "Change the order" },
  edit: { ar: "تعديل", en: "Edit" },
  not_found_title: { ar: "الصفحة غير موجودة", en: "Page not found" },
  error_title: { ar: "تعذّر فتح المتجر", en: "The shop could not open" },
  error_retry: { ar: "حاول تحديث الصفحة بعد قليل.", en: "Try refreshing the page in a moment." },
  shop_not_found_title: { ar: "المتجر غير موجود", en: "Shop not found" },
  shop_not_found_body: {
    ar: "لا يوجد متجر بهذا الرابط. ربما تغيّر اسمه أو أُغلق. تحقق من الرابط الذي وصلك.",
    en: "No shop lives at that link. Its name may have changed, or it may have closed. Check the link you were given.",
  },
  not_found_body: {
    ar: "الرابط الذي فتحته لا يقابل صفحة في دكان. تأكد من العنوان، أو ابدأ من الصفحة الرئيسية.",
    en: "That link does not match a page in Dokkan. Check the address, or start again from the home page.",
  },
  not_found_home: { ar: "إلى الصفحة الرئيسية", en: "Back to the home page" },
  cancel_order: { ar: "إلغاء الطلب", en: "Cancel the order" },
  confirm_cancel_order: { ar: "تأكيد الإلغاء", en: "Confirm the cancellation" },
  cancel: { ar: "إلغاء", en: "Cancel" },
  cancel_confirm: { ar: "تأكيد الإلغاء", en: "Confirm cancel" },
  cancel_edit: { ar: "تراجع", en: "Back" },
  order_placed_at: { ar: "وقت الطلب", en: "Placed" },
  order_not_found: { ar: "لم نجد هذا الطلب.", en: "We could not find that order." },
  no_orders: { ar: "لا توجد طلبات بعد", en: "No orders yet" },
  orders_lede: { ar: "كل طلب يفتح تحت سطره: الحالة، والعنوان، وإثبات التحويل.", en: "Each order opens in place: status, address and transfer proof." },
  orders_empty_copy: { ar: "الطلبات تظهر هنا أول ما يشتري أحد من صفحة متجرك.", en: "Orders show up here as soon as someone buys from your shop page." },
  open_shop_page: { ar: "افتح صفحة المتجر", en: "Open the shop page" },
  refresh: { ar: "تحديث", en: "Refresh" },
  live_now: { ar: "يُحدَّث تلقائيًا", en: "updates by itself" },
  shops: { ar: "المتاجر", en: "Shops" },
  users: { ar: "الحسابات", en: "Accounts" },
  revenue: { ar: "المبيعات", en: "Revenue" },
  disable: { ar: "تعطيل الحساب", en: "Disable" },
  enable: { ar: "تفعيل الحساب", en: "Enable" },
  disabled: { ar: "معطّل", en: "Disabled" },
  active: { ar: "نشط", en: "Active" },
  sign_in: { ar: "تسجيل الدخول", en: "Sign in" },
  sign_up: { ar: "إنشاء حساب", en: "Create account" },
  sign_out: { ar: "تسجيل الخروج", en: "Sign out" },
  email: { ar: "البريد الإلكتروني", en: "Email" },
  password: { ar: "كلمة المرور", en: "Password" },
  forgot: { ar: "نسيت كلمة المرور؟", en: "Forgot your password?" },
  verify_title: { ar: "أكّد بريدك الإلكتروني", en: "Verify your email" },
  verify_copy: { ar: "أرسلنا رمزًا من 6 أرقام إلى بريدك الإلكتروني.", en: "We sent a 6-digit code to your email." },
  code: { ar: "الرمز", en: "Code" },
  verify: { ar: "تأكيد", en: "Verify" },
  resend: { ar: "أعد إرسال الرمز", en: "Send a new code" },
  reset_title: { ar: "كلمة مرور جديدة", en: "Set a new password" },
  save: { ar: "حفظ", en: "Save" },
  back_to_sign_in: { ar: "العودة إلى تسجيل الدخول", en: "Back to sign in" },
  shop_name: { ar: "اسم المتجر", en: "Shop name" },
  your_name_label: { ar: "اسمك", en: "Your name" },
  continue_google: { ar: "تسجيل الدخول باستخدام Google", en: "Sign in with Google" },
  or: { ar: "أو", en: "or" },
  // The demo card and the simulated WhatsApp channel. Both say what they are,
  // in the same place the buyer meets them.
  pay_card_demo: { ar: "بطاقة (تجريبي)", en: "Card (demo)" },
  demo_chip: { ar: "تجريبي", en: "Demo" },
  demo_card_title: { ar: "بطاقة تجريبية", en: "Demo card" },
  demo_card_note: {
    ar: "دفع تجريبي. لن يتم خصم أي مبلغ، ولا نطلب أي بيانات بطاقة حقيقية.",
    en: "Demo payment. Nothing is charged and no real card details are collected.",
  },
  demo_card_holder: { ar: "اسم حامل البطاقة", en: "Cardholder name" },
  demo_card_holder_value: { ar: "عميل تجريبي", en: "Demo buyer" },
  demo_card_expiry: { ar: "تاريخ الانتهاء", en: "Expires" },
  demo_order_line: { ar: "طلب من عرض تجريبي", en: "Order from a demo" },
  wa_demo_link: { ar: "جرّب الطلب على واتساب", en: "Try ordering on WhatsApp" },
  wa_demo_title: { ar: "واتساب · عرض تجريبي", en: "WhatsApp · demo" },
  wa_demo_banner: {
    ar: "عرض تجريبي. الرسائل هنا لا تُرسل إلى واتساب ولا تمر على ميتا. نفس المعالج الذي سيرد على الرسائل الحقيقية هو الذي يرد هنا، والطلب الذي ينشأ صف حقيقي في لوحة المتجر.",
    en: "Demo. Messages here are not sent to WhatsApp or through Meta. The same handler that will answer real messages answers here, and the order it creates is a real row in the shop dashboard.",
  },
  wa_demo_footer: {
    ar: "القناة الحقيقية تعمل بمجرد ضبط معرّف رقم الهاتف والرمز السري.",
    en: "The real channel switches on as soon as the phone number ID and app secret are set.",
  },
  wa_demo_back: { ar: "رجوع إلى المتجر", en: "Back to the shop" },
  wa_demo_online: { ar: "حساب تجاري · يرد فورًا", en: "Business account · replies instantly" },
  wa_demo_placeholder: { ar: "اكتب رسالة", en: "Type a message" },
  wa_demo_send: { ar: "إرسال", en: "Send" },
  wa_demo_try: { ar: "جرّب هذه الرسائل", en: "Try these messages" },
  wa_demo_typing: { ar: "يكتب…", en: "typing…" },
  wa_demo_greeting: {
    ar: "أهلًا بك. اكتب سؤالك عن أي منتج، أو اطلب مباشرة.",
    en: "Welcome. Ask about any product, or order straight away.",
  },
  wa_demo_order_made: { ar: "تم إنشاء طلب حقيقي برقم", en: "A real order was created, number" },
  wa_demo_open_order: { ar: "افتح صفحة الطلب", en: "Open the order page" },
  wa_demo_see_dashboard: { ar: "سيظهر في لوحة المتجر", en: "It appears in the shop dashboard" },
  wa_demo_you: { ar: "أنت", en: "You" },
  google_off: { ar: "الدخول بحساب جوجل غير مُتاح بعد", en: "Signing in with Google is not available yet" },
  auth_google_cancelled: { ar: "ألغيت الدخول بجوجل.", en: "Google sign-in was cancelled." },
  auth_google_expired: { ar: "انتهت محاولة الدخول. أعد المحاولة.", en: "That sign-in attempt expired. Try again." },
  auth_google_failed: { ar: "تعذّر إتمام الدخول بجوجل. جرّب تاني.", en: "Google sign-in could not be completed. Try again." },
  auth_google_no_email: { ar: "حساب جوجل ما بعتش بريده.", en: "That Google account did not share an email address." },
  auth_google_unverified: { ar: "بريد حساب جوجل غير مؤكَّد.", en: "That Google account's email is not verified." },
  auth_google_disabled: { ar: "الحساب موقوف. كلّم الإدارة.", en: "This account is switched off. Talk to the admin." },
  product: { ar: "المنتج", en: "Product" },
  price: { ar: "السعر", en: "Price" },
  stock: { ar: "المخزون", en: "Stock" },
  publish: { ar: "النشر بالذكاء الاصطناعي", en: "Publish to AI" },
  publishing: { ar: "جارٍ النشر…", en: "Publishing…" },
  publish_hint: { ar: "يعيد بناء الكتالوج العام الذي يقرأه المساعد.", en: "Rebuilds the public catalogue the assistant reads." },
  add_product: { ar: "أضف منتجًا", en: "Add a product" },
  nothing_yet: { ar: "لا توجد منتجات بعد", en: "Nothing in the catalogue yet" },
  nothing_yet_copy: { ar: "الصق قائمة أو ارفع ملفًا، منتج في كل سطر.", en: "Paste a list or upload a sheet, one product per line." },
  paste_list: { ar: "الصق قائمة", en: "Paste a list" },
  of_asked: { ar: "من", en: "of" },
  asked: { ar: "سؤال", en: "asked" },
  answered: { ar: "تمت الإجابة", en: "Answered" },
  answered_short: { ar: "من الكتالوج", en: "answered from the catalogue" },
  demand_add: { ar: "طلب يمكنك إضافته", en: "demand you could add" },
  asked_at_zero: { ar: "سُئل عنه ومخزونه صفر", en: "asked for at zero stock" },
  asked_in: { ar: "سؤال في", en: "asked in" },
  days: { ar: "أيام", en: "days" },
  refreshing: { ar: "يُحدَّث كل ثانيتين", en: "refreshing every 2s" },
  machine_sees: { ar: "ما يراه الذكاء الاصطناعي", en: "Machine sees" },
  customer_sees: { ar: "ما يراه المشتري", en: "Customer sees" },
  same_data: { ar: "البيانات نفسها في جملة واحدة", en: "same data, one sentence" },
  mcp_server: { ar: "خادم MCP", en: "MCP server" },
  for_ai: { ar: "لبرامج الذكاء الاصطناعي", en: "for AI clients" },
  copy_url: { ar: "انسخ الرابط", en: "Copy URL" },
  copied: { ar: "تم النسخ", en: "Copied" },
  ask_placeholder: { ar: "اسأل المتجر سؤالًا", en: "Ask the shop a question" },
  product_photo: { ar: "صورة المنتج", en: "Product photo" },
  upload_photo: { ar: "ارفع صورة", en: "Upload photo" },
  replace_photo: { ar: "استبدل الصورة", en: "Replace photo" },
  remove: { ar: "حذف", en: "Delete" },
  photo_link: { ar: "أو ضع رابطًا لصورة تستضيفها", en: "Or use a link to a photo you host" },
  save_link: { ar: "احفظ الرابط", en: "Save link" },
  close: { ar: "إغلاق", en: "Close" },
  photo_saved: { ar: "تم حفظ الصورة.", en: "Photo saved." },
  photo_removed: { ar: "تمت إزالة الصورة.", en: "Photo removed." },
  this_week: { ar: "هذا الأسبوع", en: "this week" },
  demand_to_add: { ar: "طلب يمكن إضافته", en: "demand to add" },
  at_zero: { ar: "مخزونه صفر", en: "at zero" },
  no_questions_yet: { ar: "لا توجد أسئلة بعد. اسأل سؤالًا من صفحة الذكاء الاصطناعي.", en: "No questions yet. Ask one on the AI page." },
  no_feed_yet: { ar: "لا شيء بعد. تصل الأسئلة هنا فور طرحها.", en: "Nothing yet. Questions land here the moment they are asked." },
  nothing_missing: { ar: "لم يطلب أحد شيئًا غير موجود لديك.", en: "Nothing buyers asked for is missing from your catalogue." },
  all_in_stock: { ar: "كل ما في الكتالوج متوفر.", en: "Everything in the catalogue is in stock." },
  restock_note: { ar: "أضف مخزونًا أو منتجًا، وستتحدث الصفحة التي يقرأها الذكاء الاصطناعي.", en: "Restock an item or add one, and the page the AI reads updates with it." },
  never_sees: { ar: "لا يرى الرف.", en: "It never sees the shelf." },
  never_sees_copy: { ar: "لا صور ولا تصميم ولا ألوان. فقط المستند أدناه: الأسماء والأسعار والمخزون وسياسة المتجر.", en: "No photos, no layout, no colour. Only the document below: names, prices, stock, the shop's policy." },
  ask_hint: { ar: "اسأل كما يسأل المشتري. تأتي الإجابة من الكتالوج لا من نموذج.", en: "Ask something a buyer would type. The answer comes from the catalogue, not from a model." },
  mcp_hint: { ar: "وجّه أي عميل MCP إلى هذا الرابط. كل نداء يظهر في لوحة التحكم.", en: "Point any MCP client at that endpoint. Every call lands on your dashboard." },
  served_at: { ar: "متاح أيضًا كبيانات منظمة على", en: "Also served as structured data at" },
  paste_title: { ar: "الصق القائمة", en: "Paste the list" },
  paste_hint: { ar: "منتج في كل سطر: الاسم | السعر | المخزون. صف العناوين والأرقام العربية مقبول.", en: "One product per line: name | price | stock. A header row and Arabic digits are fine." },
  edit_product: { ar: "تعديل المنتج", en: "Edit product" },
  field_ar: { ar: "بالعربية", en: "Arabic" },
  field_en: { ar: "بالإنجليزية (اختياري)", en: "English (optional)" },
  name: { ar: "الاسم", en: "Name" },
  category: { ar: "التصنيف", en: "Category" },
  description: { ar: "الوصف", en: "Description" },
  name_en_optional: { ar: "الاسم بالإنجليزية (اختياري)", en: "English name (optional)" },
  english_fallback: { ar: "إن تُرك فارغًا يظهر النص العربي", en: "Left empty, the Arabic text is shown" },
  product_saved: { ar: "تم حفظ المنتج.", en: "Product saved." },
  saved: { ar: "تم الحفظ", en: "Saved" },
  shop_details: { ar: "بيانات المتجر", en: "Shop details" },
  city: { ar: "المدينة", en: "City" },
  policy: { ar: "سياسة التوصيل والاسترجاع", en: "Delivery and returns policy" },
  contact: { ar: "وسيلة التواصل", en: "Contact" },
  shop_saved: { ar: "تم حفظ بيانات المتجر.", en: "Shop details saved." },
  logo: { ar: "الشعار", en: "Logo" },
  logo_hint: { ar: "صورة مربعة بأحد الصيغ الشائعة، حتى 2 ميجابايت.", en: "A square image in a common format, up to 2 MB." },
  logo_upload: { ar: "ارفع شعارًا", en: "Upload a logo" },
  logo_remove: { ar: "احذف الشعار", en: "Remove logo" },
  logo_saved: { ar: "تم حفظ الشعار.", en: "Logo saved." },
  logo_change: { ar: "غيّر الشعار", en: "Change logo" },
  logo_panel_title: { ar: "شعار متجرك", en: "Your shop logo" },
  logo_panel_hint: { ar: "بيظهر في رأس صفحة المتجر وعلى الفاتورة. صورة مربعة حتى 2 ميجابايت.", en: "It shows at the top of your shop page and on the invoice. A square image up to 2 MB." },
  badge: { ar: "الحروف المختصرة", en: "Initials badge" },
  badge_hint: {
    ar: "حرفان أو ثلاثة تظهر مكان الشعار إن لم ترفع صورة.",
    en: "Two or three letters, shown when there is no logo image.",
  },
  tagline: { ar: "وصف قصير", en: "Short description" },
  tagline_hint: {
    ar: "سطر واحد يظهر أعلى صفحة المتجر وتحت اسمه في نتيجة البحث.",
    en: "One line shown at the top of the shop page and in link previews.",
  },
  address: { ar: "رابط المتجر", en: "Shop address" },
  shop_address_hint: {
    ar: "حروف إنجليزية صغيرة وأرقام وشرطات. الرابط القديم سيحوّل إلى الجديد.",
    en: "Lowercase letters, numbers and dashes. The old address redirects to the new one.",
  },
  address_saved: {
    ar: "تم تحديث رابط المتجر، والرابط القديم يحوّل إلى الجديد.",
    en: "Shop address updated; the old one redirects to it.",
  },
  payment: { ar: "طريقة الدفع", en: "Payment" },
  pay_instapay: { ar: "إنستا باي", en: "InstaPay" },
  pay_vodafone: { ar: "فودافون كاش", en: "Vodafone Cash" },
  transfer_to: { ar: "حوّل إلى", en: "Transfer to" },
  transfer_ref: { ar: "رقم عملية التحويل (اختياري)", en: "Transfer reference (optional)" },
  upload_proof: { ar: "ارفع صورة التحويل", en: "Upload the transfer screenshot" },
  proof_sent: { ar: "وصلت الصورة، والطلب في انتظار تأكيد المتجر.", en: "Screenshot received. The shop will confirm your transfer." },
  awaiting_confirmation: { ar: "بانتظار تأكيد الدفع", en: "Awaiting payment confirmation" },
  rejected: { ar: "التحويل مرفوض", en: "Transfer rejected" },
  shipping: { ar: "التوصيل", en: "Delivery" },
  delivery_area: { ar: "منطقة التوصيل", en: "Delivery area" },
  delivery_days: { ar: "مدة التوصيل", en: "Delivery time" },
  tracking_number: { ar: "رقم التتبع", en: "Tracking number" },
  confirm_payment: { ar: "تأكيد الدفع", en: "Confirm payment" },
  reject_payment: { ar: "رفض التحويل", en: "Reject transfer" },
  view_proof: { ar: "عرض صورة التحويل", en: "View the screenshot" },
  area_name: { ar: "المنطقة", en: "Area" },
  area_fee: { ar: "السعر", en: "Fee" },
  area_days: { ar: "المدة (أيام)", en: "Days" },
  add_area: { ar: "أضف منطقة", en: "Add area" },
  no_areas: { ar: "لم تُضف مناطق توصيل بعد.", en: "No delivery areas yet." },
  remove_item: { ar: "إزالة من السلة", en: "Remove from cart" },
  pay_cod: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
  pay_card: { ar: "بطاقة", en: "Card" },
  paid: { ar: "مدفوع", en: "Paid" },
  unpaid: { ar: "غير مدفوع", en: "Not paid" },
  whatsapp_panel: { ar: "واتساب", en: "WhatsApp" },
  whatsapp_hint: { ar: "ألصق عنوان الويب هوك ورمز التحقق في إعدادات تطبيق ميتا ليصل واتساب إلى المتجر ويأخذ الطلبات.", en: "Paste the webhook URL and verify token into your Meta app settings so WhatsApp reaches the shop and takes orders." },
  webhook_url: { ar: "عنوان الويب هوك", en: "Webhook URL" },
  verify_token: { ar: "رمز التحقق", en: "Verify token" },
  whatsapp_console: { ar: "وضع التجربة: الردود تُسجَّل ولا تُرسل حتى تُضاف بيانات ميتا.", en: "Test mode: replies are logged, not sent, until Meta credentials are added." },
  whatsapp_live: { ar: "متصل برقم واتساب أعمال.", en: "Connected to a WhatsApp business number." },
  wa_ready: { ar: "الرقم متصل ويعمل.", en: "The number is connected and live." },
  wa_not_ready: { ar: "لم يُربط رقم واتساب أعمال بعد.", en: "No WhatsApp business number is connected yet." },
  wa_checklist: { ar: "ما يلزم لتشغيل رقم حقيقي", en: "What a real number needs" },
  wa_owner_items: { ar: "هذه البنود تحتاج حسابك ومستندات نشاطك التجاري:", en: "These need your own account and business documents:" },
  wa_config_items: { ar: "هذه البنود نضبطها نحن على الخادم:", en: "These we set on the server:" },
  wa_business_portfolio: { ar: "حساب أعمال في ميتا", en: "A Meta business portfolio" },
  wa_business_verification: {
    ar: "توثيق النشاط التجاري لدى ميتا بمستندات رسمية (سجل تجاري أو بطاقة ضريبية)",
    en: "Meta business verification with official documents (commercial register or tax card)",
  },
  wa_phone_number: {
    ar: "رقم هاتف مملوك لك بمفتاح دولة، يستقبل رسالة أو مكالمة، وغير مستخدم حاليًا في واتساب",
    en: "A phone number you own, with a country code, able to receive SMS or a call, and not already on WhatsApp",
  },
  wa_display_name: { ar: "اسم العرض الذي توافق عليه ميتا للرقم", en: "A display name approved by Meta for the number" },
  wa_payment_method: { ar: "وسيلة دفع على حساب واتساب الأعمال لسعر الرسائل", en: "A payment method on the WhatsApp Business account for message pricing" },
  wa_templates: { ar: "قوالب رسائل معتمدة للرسائل التي تبدأها أنت", en: "Approved message templates for messages you start" },
  wa_access_token: { ar: "رمز وصول دائم من ميتا", en: "A permanent access token from Meta" },
  wa_phone_number_id: { ar: "معرّف الرقم داخل حساب واتساب الأعمال", en: "The number's ID inside the WhatsApp Business account" },
  wa_webhook: { ar: "عنوان الويب هوك ورمز التحقق", en: "The webhook address and verify token" },
  brand: { ar: "دكان", en: "Dokkan" },
  legal_privacy: { ar: "الخصوصية", en: "Privacy" },
  legal_terms: { ar: "الشروط", en: "Terms" },
  legal_back: { ar: "العودة إلى دكان", en: "Back to Dokkan" },
  questions: { ar: "الأسئلة", en: "Questions" },
  channels: { ar: "القنوات", en: "Channels" },
  landing_eyebrow: { ar: "متجرك أونلاين، جاهز في دقيقة", en: "Your shop online, ready in a minute" },
  landing_title: { ar: "اعرض منتجاتك، واستقبل الطلبات، وأجب المشترين تلقائيًا", en: "Show your products, take the orders, answer buyers automatically" },
  landing_lede: { ar: "دكان يبني لك صفحة متجر برابط ورمز QR، وكتالوج يقرأه أي مساعد ذكي، وطلبات تصل إلى لوحة واحدة، وواتساب يرد على المشترين ويأخذ الطلب.", en: "Dokkan builds you a shop page with a link and a QR code, a catalogue any assistant can read, orders that land in one dashboard, and WhatsApp that answers buyers and takes the order." },
  start_free: { ar: "ابدأ مجانًا", en: "Start free" },
  start_pro: { ar: "ابدأ بالخطة الاحترافية", en: "Start on Pro" },
  see_demo: { ar: "شاهد متجرًا جاهزًا", en: "See a ready shop" },
  point_link: { ar: "رابط ورمز QR لمتجرك", en: "A link and a QR code for your shop" },
  point_orders: { ar: "الطلبات في لوحة واحدة", en: "Orders in one dashboard" },
  point_whatsapp: { ar: "واتساب يرد ويأخذ الطلب", en: "WhatsApp that answers and takes orders" },
  how_it_works: { ar: "كيف يعمل", en: "How it works" },
  step1_title: { ar: "أنشئ متجرك", en: "Create your shop" },
  step1_copy: { ar: "بريد وكلمة مرور، وتصلك رسالة تحقق، ويصبح لك متجر باسمك ورابط خاص.", en: "An email and a password, one verification code, and you have a shop with its own name and link." },
  step2_title: { ar: "أضف منتجاتك", en: "Add your products" },
  step2_copy: { ar: "اكتبها يدويًا أو ألصق قائمة أو ارفع ملفًا، وبالعربية والإنجليزية معًا.", en: "Type them, paste a list or upload a file, in Arabic and English together." },
  step3_title: { ar: "شارك واستقبل الطلبات", en: "Share and take orders" },
  step3_copy: { ar: "اطبع رمز QR أو انشر الرابط، وتصل الطلبات والأسئلة إلى لوحتك مباشرة.", en: "Print the QR or post the link, and orders and questions land in your dashboard." },
  conversation_title: { ar: "المحادثة التي يعمل عليها", en: "The conversation it runs on" },
  chat_q1: { ar: "عندكم واقي شمس؟", en: "Do you have sunscreen?" },
  chat_a1: { ar: "نعم، واقي شمس 50 بمعامل حماية، 350 ج.م، ومتوفر.", en: "Yes, sunscreen SPF 50, EGP 350, in stock." },
  chat_q2: { ar: "اطلب واحد، التوصيل للمنصورة", en: "Order one, delivery to Mansoura" },
  chat_a2: { ar: "تم تسجيل طلبك رقم 12، والتوصيل خلال يوم إلى يومين، والدفع عند الاستلام.", en: "Order 12 is in, delivery in one to two days, cash on delivery." },
  conversation_note: { ar: "الإجابة تأتي من كتالوجك أنت، لا من نموذج يخترع. والطلب يُسجَّل في نفس اللوحة.", en: "The answer comes from your catalogue, not from a model making things up. The order lands in the same dashboard." },
  pricing: { ar: "الأسعار", en: "Pricing" },
  plan_free: { ar: "المجانية", en: "Free" },
  plan_pro: { ar: "الاحترافية", en: "Pro" },
  per_month: { ar: "ج.م شهريًا", en: "EGP a month" },
  free_line1: { ar: "حتى 20 منتجًا", en: "Up to 20 products" },
  free_line2: { ar: "رابط ورمز QR وكتالوج للذكاء الاصطناعي", en: "Link, QR code and an AI-readable catalogue" },
  free_line3: { ar: "الطلبات والأسئلة في لوحة واحدة", en: "Orders and questions in one dashboard" },
  pro_line1: { ar: "منتجات بلا حد", en: "Unlimited products" },
  pro_line2: { ar: "واتساب آلي يرد ويأخذ الطلبات", en: "Automatic WhatsApp that answers and takes orders" },
  pro_line3: { ar: "تقارير ما يبحث عنه المشترون", en: "Reports on what buyers look for" },
  payment_honest: { ar: "الدفع بالبطاقة غير متاح بعد؛ الاشتراك حاليًا بفاتورة شهرية أو تحويل.", en: "Card payment is not live yet; for now Pro is invoiced monthly or by transfer." },
  landing_foot: { ar: "متجرك، كتالوجه، وطلباته في مكان واحد.", en: "Your shop, its catalogue and its orders in one place." },
  shop_eyebrow_neutral: { ar: "متجر على دكان", en: "A shop on Dokkan" },
  hero_eyebrow: { ar: "متجر أونلاين لمشروع صغير في مصر", en: "An online shop for a small business in Egypt" },
  hero_sub: { ar: "صفحة متجر برابط ورمز QR، كتالوج يقرأه أي مساعد ذكي، وطلبات تصل إلى لوحة واحدة.", en: "A shop page with a link and a QR code, a catalogue any assistant can read, and orders that land in one dashboard." },
  stats_shops: { ar: "متاجر", en: "Shops" },
  stats_products: { ar: "منتجًا معروضًا", en: "Products listed" },
  stats_orders: { ar: "طلبًا وصل", en: "Orders received" },
  stats_answers: { ar: "سؤالًا أُجيب", en: "Questions answered" },
  stats_note: { ar: "أرقام حقيقية من هذا التشغيل، لا أرقام تسويقية.", en: "Real counts from this running instance, not marketing numbers." },
  feat_conv_label: { ar: "المحادثة", en: "The conversation" },
  feat_conv_title: { ar: "يسأل المشتري، والجواب من كتالوجك", en: "The buyer asks, the answer comes from your catalogue" },
  feat_conv_copy: { ar: "لا نموذج يخترع أسعارًا. الإجابة تُبنى من منتجاتك ومخزونك وسياسة التوصيل التي كتبتها، وإن لم يجد شيئًا قال ذلك.", en: "No model inventing prices. The answer is built from your products, your stock and the delivery policy you wrote, and when nothing matches it says so." },
  feat_dash_label: { ar: "لوحة المالك", en: "The owner's dashboard" },
  feat_dash_title: { ar: "طلبات وأسئلة في شاشة واحدة", en: "Orders and questions on one screen" },
  feat_dash_copy: { ar: "كل طلب بحالته من جديد إلى تم التسليم، وكل سؤال سأله مشتر لم تجده في الكتالوج، أمامك في نفس المكان.", en: "Every order with its state from new to delivered, and every question a buyer asked that your catalogue could not answer, in the same place." },
  feat_qr_label: { ar: "الرابط والرمز", en: "The link and the code" },
  feat_qr_title: { ar: "اطبع الرمز، ويدخل المشتري المتجر", en: "Print the code and the buyer walks into the shop" },
  feat_qr_copy: { ar: "لكل متجر رابط ثابت ورمز QR يُنزَّل صورة، فيصل المشتري إلى نفس الصفحة من أي هاتف.", en: "Every shop gets a stable link and a QR code you can download as an image, so a buyer lands on the same page from any phone." },
  feat_order_label: { ar: "حالة الطلب", en: "Order status" },
  feat_order_title: { ar: "المشتري يتابع طلبه بنفسه", en: "The buyer follows their own order" },
  feat_order_copy: { ar: "صفحة خاصة بالطلب برابط لا يُخمَّن: الحالة، ورقم التتبع، وطريقة الدفع. لا اتصال ولا سؤال عن الطلب.", en: "A private order page behind an unguessable link: the state, the tracking number and how it was paid. No phone call to ask where it is." },
  compare_title: { ar: "الفرق في العمليّة اليومية", en: "The difference in daily work" },
  compare_feature: { ar: "ما تحتاجه", en: "What you need" },
  compare_wa: { ar: "واتساب فقط", en: "WhatsApp only" },
  compare_page: { ar: "صفحة عادية", en: "A plain page" },
  compare_dokkan: { ar: "دكان", en: "Dokkan" },
  row_catalogue: { ar: "كتالوج يقرأه المشتري", en: "A catalogue a buyer can read" },
  row_orders: { ar: "طلبات مسجّلة لا تُنسى", en: "Orders recorded, not forgotten" },
  row_answers: { ar: "جواب على الأسئلة في أي وقت", en: "Answers at any hour" },
  row_qr: { ar: "رمز QR للطباعة", en: "A QR code to print" },
  row_ai: { ar: "كتالوج تقرأه المساعدات الذكية", en: "A catalogue assistants can read" },
  val_no: { ar: "لا", en: "No" },
  val_partial: { ar: "جزئيًا", en: "Partly" },
  val_yes: { ar: "نعم", en: "Yes" },
  faq_title: { ar: "أسئلة متكررة", en: "Questions" },
  faq1_q: { ar: "هل أحتاج بطاقة بنكية للبدء؟", en: "Do I need a bank card to start?" },
  faq1_a: { ar: "لا. الحساب المجاني يبدأ ببريد وكلمة مرور ورمز تحقق، ويشمل حتى 20 منتجًا والطلبات والأسئلة.", en: "No. The free account starts with an email, a password and one code, and covers up to 20 products, orders and questions." },
  faq2_q: { ar: "هل يعمل على الهاتف؟", en: "Does it work on a phone?" },
  faq2_a: { ar: "نعم، كل شاشة مبنية على الهاتف أولًا، والعربية من اليمين إلى اليسار في كل صفحة.", en: "Yes. Every screen is built phone first, and Arabic runs right to left throughout." },
  faq3_q: { ar: "كيف أستلم الفلوس؟", en: "How do I get paid?" },
  faq3_a: { ar: "الدفع عند الاستلام يعمل الآن، وإنستا باي وفودافون كاش بتحويل يدوي وصورة التحويل يؤكدها صاحب المتجر. البطاقة تحتاج حساب تاجر ولا تعمل بعد.", en: "Cash on delivery works now, and InstaPay or Vodafone Cash as a manual transfer the owner confirms from the screenshot. Cards need a merchant account and are not live yet." },
  faq4_q: { ar: "هل تختفي المنتجات إن توقفت الخدمة؟", en: "Do my products disappear if the service stops?" },
  faq4_a: { ar: "الكتالوج ملف عام بصيغة معروفة، ويمكنك تنزيله في أي وقت. لا نحبس بياناتك.", en: "The catalogue is a public file in a documented format, and you can download it any time. Your data is not locked in." },
  cta_title: { ar: "افتح متجرك الآن", en: "Open your shop now" },
  cta_sub: { ar: "الحساب المجاني جاهز في دقيقة، والخطة الاحترافية 299 ج.م شهريًا.", en: "The free account takes a minute, and Pro is 299 EGP a month." },
  shot_shop: { ar: "صفحة المتجر على الهاتف", en: "The shop page on a phone" },
  shot_dash: { ar: "لوحة المالك", en: "The owner's dashboard" },
  shot_order: { ar: "صفحة تتبع الطلب", en: "The order status page" },
  share_shop: { ar: "شارك المتجر", en: "Share the shop" },
  share_qr: { ar: "رمز الاستجابة السريعة لصفحة المتجر", en: "QR code for the shop page" },
  copy_link: { ar: "انسخ الرابط", en: "Copy link" },
  download_qr: { ar: "نزّل الرمز", en: "Download QR" },
  share_hint: { ar: "اطبع الرمز أو اعرضه على الهاتف، ويصل المشتري إلى المتجر مباشرة.", en: "Print the code or show it on a phone and the buyer lands straight in the shop." },
  import_products: { ar: "استيراد المنتجات", en: "Import products" },
  selected: { ar: "محدد", en: "selected" },
  set_stock_to: { ar: "تعيين المخزون", en: "Set stock to" },
  apply: { ar: "تطبيق", en: "Apply" },
  clear: { ar: "إلغاء التحديد", en: "Clear selection" },
  page_of: { ar: "صفحة", en: "Page" },
  of_total: { ar: "من", en: "of" },
  previous: { ar: "السابق", en: "Previous" },
  next: { ar: "التالي", en: "Next" },
  edits_save: { ar: "يُحفظ التعديل عند مغادرة الحقل", en: "changes save when you leave the field" },
  no_products_show: { ar: "لا توجد منتجات للعرض", en: "No products to show" },
  filter_clear: { ar: "إزالة الفلتر", en: "Clear the filter" },
  language: { ar: "اللغة", en: "Language" },
  head_sign_in: { ar: "تسجيل الدخول", en: "Sign in" },
  head_sign_in_short: { ar: "دخول", en: "Sign in" },
  head_account: { ar: "لوحة المتجر", en: "My shop" },
  head_account_short: { ar: "لوحتي", en: "My shop" },
  signup_merchant: { ar: "صاحب متجر", en: "Shop owner" },
  signup_buyer: { ar: "مشترٍ", en: "Shopper" },
  account_type_label: { ar: "نوع الحساب", en: "Account type" },
  signup_merchant_hint: {
    ar: "تفتح متجرك: كتالوج فارغ من أول لحظة، وصفحة برابط تشاركه مع عملائك.",
    en: "You open your shop: an empty catalogue from the first moment, and a page with a link you share.",
  },
  signup_buyer_hint: {
    ar: "حساب للمشتري: طلباتك ومتابعتها في مكان واحد، بلا متجر.",
    en: "A shopper's account: your orders and their tracking in one place, with no shop.",
  },
  buyer_title: { ar: "حسابي", en: "My account" },
  buyer_orders_title: { ar: "طلباتي", en: "My orders" },
  buyer_orders_empty: {
    ar: "لا توجد طلبات بعد. أي طلب تسجّله بهذا البريد يظهر هنا.",
    en: "No orders yet. Any order you place with this address shows up here.",
  },
  buyer_verified: { ar: "البريد موثَّق", en: "Email verified" },
  buyer_unverified: { ar: "البريد غير موثَّق بعد", en: "Email not verified yet" },
  buyer_orders_failed: { ar: "تعذر تحميل الطلبات الآن.", en: "Could not load your orders just now." },
  buyer_account_note: {
    ar: "هذا حساب مشترٍ ولا يملك متجرًا. لفتح متجر، أنشئ حساب صاحب متجر.",
    en: "This is a shopper's account and owns no shop. To open a shop, create a shop-owner account.",
  },
  theme: { ar: "المظهر", en: "Theme" },
  catalogue_sub: { ar: "كتالوج المتجر", en: "Shop catalogue" },
  sections: { ar: "الأقسام", en: "Sections" },
  view: { ar: "عرض", en: "View" },
  loading: { ar: "جارٍ التحميل…", en: "Loading…" },
  from_left_page: { ar: "من الصفحة على اليسار", en: "from the page on the left" },
  copy_mcp: { ar: "انسخ رابط MCP", en: "Copy the MCP endpoint" },
  demo_badge: { ar: "نموذج", en: "SAMPLE" },
  signin_title: { ar: "متجرك، مقروء لكل مساعد ذكاء اصطناعي.", en: "Your shop, readable by every AI assistant." },
  signin_sub: { ar: "كتالوج واحد: صفحة يقرأها الناس، وملف يقرأه أي مساعد، وسجل لما يسأل عنه المشترون.", en: "One catalogue. A page people read, a machine file any assistant can query, and a record of what buyers ask for." },
  signing_in: { ar: "جارٍ تسجيل الدخول…", en: "Signing in…" },
  asked_for: { ar: " · سُئل عنه", en: " · asked for" },
  none_left: { ar: "لا يوجد", en: "0 left" },
  filter_products: { ar: "تصفية المنتجات", en: "Filter products" },
  select_all: { ar: "تحديد كل المنتجات في هذه الصفحة", en: "Select all products on this page" },
  new_product_name: { ar: "اسم المنتج الجديد", en: "New product name" },
  new_product_price: { ar: "سعر المنتج الجديد", en: "New product price" },
  new_product_stock: { ar: "مخزون المنتج الجديد", en: "New product stock" },
  add_product_btn: { ar: "إضافة منتج", en: "Add product" },
  paste_product_list: { ar: "الصق قائمة المنتجات", en: "Paste the product list" },

  /* Reports */
  reports: { ar: "التقارير", en: "Reports" },
  reports_lede: {
    ar: "أرقام متجرك كما هي في الطلبات، لا تقديرات. الطلبات الملغاة تُحسب وحدها ولا تدخل في الإيرادات.",
    en: "Your shop's numbers as they stand in the orders, not estimates. Cancelled orders are counted apart, not in revenue.",
  },
  orders_count: { ar: "الطلبات", en: "Orders" },
  aov: { ar: "متوسط الطلب", en: "Average order" },
  units_sold: { ar: "القطع المباعة", en: "Units sold" },
  last_week: { ar: "الأسبوع الماضي", en: "Last week" },
  week_compare: { ar: "هذا الأسبوع مقابل الأسبوع الماضي", en: "This week against last week" },
  best_sellers: { ar: "الأكثر مبيعًا", en: "Best sellers" },
  sales_over_time: { ar: "المبيعات يومًا بيوم", en: "Sales day by day" },
  no_sales_yet: {
    ar: "لا مبيعات في هذه المدة بعد. الأرقام تظهر مع أول طلب.",
    en: "No sales in this period yet. The numbers appear with the first order.",
  },
  cancelled_orders: { ar: "طلبات ملغاة", en: "Cancelled orders" },
  share_of_revenue: { ar: "من الإيرادات", en: "of revenue" },
  days_7: { ar: "7 أيام", en: "7 days" },
  days_30: { ar: "30 يومًا", en: "30 days" },
  days_90: { ar: "90 يومًا", en: "90 days" },
  up_from: { ar: "أعلى من", en: "up from" },
  down_from: { ar: "أقل من", en: "down from" },
  level_with: { ar: "بلا تغيير عن", en: "level with" },

  /* Coupons */
  coupons_title: { ar: "أكواد الخصم", en: "Coupon codes" },
  coupon_none: { ar: "لا يوجد كود يعمل الآن", en: "No code running now" },
  coupons_sub: {
    ar: "كود يكتبه المشتري عند إتمام الطلب. الخادم هو من يحسب الخصم ويتحقق من حدوده، والسعر على الشاشة يطابقه.",
    en: "A code the buyer types at checkout. The server works out the discount and checks its limits, and the price on screen matches it.",
  },
  coupon_code: { ar: "الكود", en: "Code" },
  coupon_kind: { ar: "نوع الخصم", en: "Discount type" },
  coupon_percent: { ar: "نسبة", en: "Percent" },
  coupon_amount: { ar: "مبلغ", en: "Amount" },
  coupon_value: { ar: "القيمة", en: "Value" },
  coupon_min: { ar: "أقل قيمة للطلب", en: "Minimum order" },
  coupon_max_uses: { ar: "أقصى عدد استخدامات", en: "Maximum uses" },
  coupon_expires: { ar: "ينتهي في", en: "Expires on" },
  coupon_create: { ar: "أضف الكود", en: "Add the code" },
  coupon_optional: { ar: "اتركه فارغًا ليصنعه المتجر", en: "Leave empty and the shop makes one" },
  coupon_unlimited: { ar: "بلا حد", en: "No limit" },
  coupon_uses: { ar: "الاستخدامات", en: "Uses" },
  coupon_state_running: { ar: "يعمل", en: "Running" },
  coupon_state_ended: { ar: "منتهي", en: "Ended" },
  coupon_state_used_up: { ar: "استُهلك", en: "Used up" },
  coupon_state_off: { ar: "موقوف", en: "Off" },
  coupon_stop: { ar: "إيقاف", en: "Stop" },
  coupon_start: { ar: "تشغيل", en: "Start" },
  coupon_remove: { ar: "حذف", en: "Delete" },
  coupon_at_checkout: { ar: "كود الخصم", en: "Coupon code" },
  coupon_apply: { ar: "تطبيق", en: "Apply" },
  coupon_applied: { ar: "تم تطبيق الكود", en: "Code applied" },
  coupon_discount_line: { ar: "الخصم", en: "Discount" },
  coupon_not_found: { ar: "هذا الكود غير موجود في المتجر", en: "That code is not in this shop" },
  coupon_off: { ar: "هذا الكود موقوف", en: "That code is stopped" },
  coupon_ended: { ar: "انتهت مدة هذا الكود", en: "That code has expired" },
  coupon_used_up: { ar: "استُهلك هذا الكود", en: "That code has been used up" },
  coupon_min_order: { ar: "قيمة الطلب أقل من حد الكود", en: "The order is below the code's minimum" },
  coupon_clear: { ar: "إزالة", en: "Remove" },

  /* Reviews */
  reviews: { ar: "التقييمات", en: "Reviews" },
  reviews_none: { ar: "لا تقييمات بعد. التقييم يأتي من مشترٍ استلم المنتج.", en: "No reviews yet. A review comes from a buyer who ordered the product." },
  review_count: { ar: "تقييم", en: "reviews" },
  review_one: { ar: "تقييم", en: "review" },
  zones_title: { ar: "مناطق التوصيل", en: "Delivery areas" },
  zones_hint: { ar: "كل منطقة بسعرها ومدتها. المشتري يختار منطقته عند الطلب، والسعر يدخل في الإجمالي.", en: "Each area with its fee and its days. The buyer picks one at checkout and the fee joins the total." },
  zones_empty: { ar: "لا توجد مناطق بعد. أضف أول منطقة ليصبح الطلب ممكنًا.", en: "No areas yet. Add the first one so an order can be placed." },
  zone_name_ar: { ar: "اسم المنطقة بالعربية", en: "Area name in Arabic" },
  zone_name_en: { ar: "اسم المنطقة بالإنجليزية", en: "Area name in English" },
  zone_fee: { ar: "سعر التوصيل", en: "Delivery fee" },
  zone_days_min: { ar: "أقل مدة بالأيام", en: "Fewest days" },
  zone_days_max: { ar: "أطول مدة بالأيام", en: "Most days" },
  zone_add: { ar: "أضف منطقة", en: "Add area" },
  zone_saved: { ar: "تم حفظ المنطقة", en: "Area saved" },
  zone_removed: { ar: "تم حذف المنطقة", en: "Area removed" },
  zone_days: { ar: "يوم", en: "days" },
  zone_need_name: { ar: "اكتب اسم المنطقة أولًا", en: "Name the area first" },
  delivery_areas: { ar: "مناطق التوصيل", en: "Delivery areas" },
  zone_free: { ar: "بلا مقابل", en: "No fee" },
  zone_edit: { ar: "تعديل", en: "Edit" },
  zone_edit_save: { ar: "احفظ التعديل", en: "Save changes" },
  zone_edit_cancel: { ar: "ألغي التعديل", en: "Cancel" },
  zone_updated: { ar: "تم تحديث المنطقة.", en: "Area updated." },
  choose_zone: { ar: "اختر المنطقة", en: "Choose an area" },
  invoice_title: { ar: "فاتورة", en: "Invoice" },
  invoice_print: { ar: "اطبع الفاتورة", en: "Print invoice" },
  invoice_back: { ar: "رجوع للطلب", en: "Back to the order" },
  invoice_date: { ar: "التاريخ", en: "Date" },
  invoice_customer: { ar: "العميل", en: "Customer" },
  invoice_item: { ar: "المنتج", en: "Item" },
  invoice_qty: { ar: "الكمية", en: "Qty" },
  invoice_unit: { ar: "سعر الوحدة", en: "Unit" },
  invoice_line: { ar: "الإجمالي", en: "Line" },
  invoice_subtotal: { ar: "المنتجات", en: "Items" },
  invoice_shipping: { ar: "التوصيل", en: "Delivery" },
  invoice_delivery_area: { ar: "منطقة التوصيل", en: "Delivery area" },
  invoice_customer_phone: { ar: "هاتف العميل", en: "Customer phone" },
  invoice_total: { ar: "الإجمالي المستحق", en: "Total due" },
  invoice_status: { ar: "حالة الطلب", en: "Order status" },
  invoice_pickup: { ar: "استلام من المتجر", en: "Pickup at the shop" },
  invoice_open: { ar: "الفاتورة", en: "Invoice" },
  invoice_delivers_to: { ar: "يوصّل إلى", en: "Delivers to" },
  invoice_notes: { ar: "ملاحظات", en: "Notes" },
  invoice_notes_body: { ar: "الاستبدال خلال 14 يومًا مع الفاتورة. للاستفسار عن الطلب اتصل بالمتجر.", en: "Exchanges within 14 days with this invoice. Call the shop about this order." },
  invoice_sign: { ar: "توقيع المستلم", en: "Received by" },



  export_done: { ar: "تم تنزيل الملف", en: "Downloaded" },
  review_write: { ar: "قيّم هذا المنتج", en: "Rate this product" },
  review_yours: { ar: "تقييمك", en: "Your rating" },
  review_body: { ar: "اكتب رأيك في المنتج", en: "Write your review" },
  review_send: { ar: "أرسل التقييم", en: "Send the review" },
  review_thanks: { ar: "شكرًا، وصل تقييمك", en: "Thank you, your review is in" },
  review_rate_this: { ar: "قيّم", en: "Rate" },
  review_hide: { ar: "إخفاء", en: "Hide" },
  review_show: { ar: "إظهار", en: "Show" },
  review_hidden: { ar: "مخفي", en: "Hidden" },
  reviews_lede: { ar: "تقييمات من مشترين طلبوا المنتج فعلًا. لا شيء مكتوب من عندنا.", en: "Ratings from buyers who actually ordered the product. Nothing is written by us." },

  /* Gallery */
  photos: { ar: "الصور", en: "Photos" },
  photo_add: { ar: "أضف صورًا", en: "Add photos" },
  photo_main: { ar: "الرئيسية", en: "Main" },
  photo_make_main: { ar: "اجعلها رئيسية", en: "Make it main" },
  photo_delete: { ar: "حذف", en: "Delete" },
  photo_limit: { ar: "حتى ست صور للمنتج", en: "Up to six photos per product" },
  gallery_of: { ar: "صور المنتج", en: "Product photos" },

  /* Alerts and low stock */
  alerts_title: { ar: "التنبيهات", en: "Alerts" },
  alert_phone: { ar: "رقم واتساب لتنبيهات الطلبات", en: "WhatsApp number for order alerts" },
  alert_phone_hint: { ar: "بالصيغة الدولية، مثال 201000000000", en: "In international form, e.g. 201000000000" },
  alert_threshold: { ar: "حد التنبيه للمخزون", en: "Low-stock line" },
  alert_threshold_hint: { ar: "المنتج يظهر في التنبيه عند هذا الرقم أو أقل", en: "A product is flagged at or below this number" },
  alert_channels: { ar: "كيف يصلك التنبيه", en: "How the alert reaches you" },
  alert_whatsapp_on: { ar: "واتساب جاهز", en: "WhatsApp ready" },
  alert_whatsapp_off: { ar: "واتساب غير مربوط في هذا التشغيل", en: "WhatsApp is not connected on this deployment" },
  alert_email_on: { ar: "البريد جاهز", en: "Email ready" },
  alert_email_off: { ar: "البريد غير مربوط في هذا التشغيل", en: "Email is not connected on this deployment" },
  alert_dashboard_only: {
    ar: "لا رقم ولا بريد: التنبيه هنا في اللوحة، ولا تُرسل رسالة.",
    en: "No number and no mail: the alert lives here in the dashboard, and no message is sent.",
  },
  low_stock_title: { ar: "مخزون منخفض", en: "Low stock" },
  low_stock_line: { ar: "الحد", en: "Line" },
  low_stock_none: { ar: "لا شيء تحت الحد", en: "Nothing under the line" },
  low_stock_left: { ar: "باقٍ", en: "left" },
  notice_whatsapp: { ar: "أُبلغت على واتساب", en: "Told on WhatsApp" },
  notice_email: { ar: "أُبلغت بالبريد", en: "Told by email" },
  notice_dashboard: { ar: "التنبيه هنا فقط", en: "Alert here only" },
  notice_line: { ar: "تنبيه الطلب", en: "Order alert" },

  /* Export */
  export_title: { ar: "تصدير البيانات", en: "Export" },
  export_orders: { ar: "تصدير الطلبات", en: "Export orders" },
  export_products: { ar: "تصدير المنتجات", en: "Export products" },
  export_hint: {
    ar: "ملف CSV يفتح في أي جدول. الأعمدة وأسماء المنتجات بلغة الواجهة، وكل سطر طلب يحمل اسم المنتج كما رآه المشتري.",
    en: "A CSV that opens in any spreadsheet. Columns and product names follow the interface language, and each order line keeps the name the buyer saw.",
  },
  export_ready: { ar: "تم تنزيل الملف", en: "File downloaded" },

  /* Bilingual product fields */
  name_en: { ar: "الاسم بالإنجليزية", en: "English name" },
  description_en: { ar: "الوصف بالإنجليزية", en: "English description" },
  category_en: { ar: "الفئة بالإنجليزية", en: "English category" },
  bilingual_hint: {
    ar: "المتجر يعرض اللغة المطابقة للصفحة، ويرجع إلى الأخرى إن كانت فارغة.",
    en: "The shop shows the language of the page, and falls back to the other when one is empty.",
  },
};

/** Demo catalogue categories, translated for display. */
export const categories: Dict = {
  Serum: { ar: "سيروم", en: "Serum" },
  "Sun care": { ar: "الحماية من الشمس", en: "Sun care" },
  "Lip care": { ar: "العناية بالشفاه", en: "Lip care" },
  Cleanser: { ar: "منظف", en: "Cleanser" },
  Moisturiser: { ar: "مرطب", en: "Moisturiser" },
  Mask: { ar: "قناع", en: "Mask" },
  Soothing: { ar: "مهدئ", en: "Soothing" },
  "Eye care": { ar: "العناية بالعين", en: "Eye care" },
  Toner: { ar: "تونر", en: "Toner" },
  "Body care": { ar: "العناية بالجسم", en: "Body care" },
  Treatment: { ar: "علاج", en: "Treatment" },
};

const CURRENCIES: Record<string, { ar: string; en: string }> = {
  EGP: { ar: "ج.م", en: "EGP" },
  SAR: { ar: "ر.س", en: "SAR" },
  AED: { ar: "د.إ", en: "AED" },
  USD: { ar: "دولار", en: "USD" },
  EUR: { ar: "يورو", en: "EUR" },
};

/** The currency as the buyer reads it: ج.م on an Arabic page, EGP on an English one. */
export function currencyLabel(code: string, lang: Lang): string {
  const entry = CURRENCIES[code];
  return entry ? entry[lang] : code;
}

export function categoryLabel(value: string, lang: Lang): string {
  const entry = categories[value];
  return entry ? entry[lang] : value;
}

const COOKIE = "dokkan_lang";

function readLangCookie(): Lang | null {
  const hit = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE + "="));
  if (!hit) return null;
  const value = hit.slice(COOKIE.length + 1);
  return value === "ar" || value === "en" ? value : null;
}

/** Cookie first: it is the visitor's choice, and it survives a new browser tab. */
export function storedLang(): Lang | null {
  const cookie = readLangCookie();
  if (cookie) return cookie;
  const value = localStorage.getItem(KEY);
  return value === "ar" || value === "en" ? value : null;
}

/** Brand and description that the browser tab shows, per language. */
const DOC_TITLES: Record<Lang, string> = {
  ar: "دكان — صفحة متجرك ومساعد ذكي",
  en: "Dokkan — your shop page and an AI assistant",
};

const DOC_DESCRIPTIONS: Record<Lang, string> = {
  ar: "حوّل قائمة منتجاتك إلى صفحة متجر حقيقية، واستقبل الطلبات، ودع مساعدًا ذكيًا يجيب المشترين عنها.",
  en: "Turn a product list into a real shop page, take the orders, and let an assistant answer buyers.",
};

export function applyLang(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = DOC_TITLES[lang];
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", DOC_DESCRIPTIONS[lang]);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", DOC_TITLES[lang]);
  const ogDescription = document.querySelector('meta[property="og:description"]');
  if (ogDescription) ogDescription.setAttribute("content", DOC_DESCRIPTIONS[lang]);
}

export function storeLang(lang: Lang) {
  localStorage.setItem(KEY, lang);
  // One year, whole site: a visitor who picks English keeps English.
  document.cookie = `${COOKIE}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  applyLang(lang);
}

/** "1 selected" needs the right word for the count, not just the number. */
export function selectionLabel(count: number, lang: Lang): string {
  if (lang === "en") return `${count} selected`;
  if (count === 1) return "عنصر واحد محدد";
  if (count === 2) return "عنصران محددان";
  if (count <= 10) return `${count} عناصر محددة`;
  return `${count} عنصرًا محددًا`;
}

export function translator(lang: Lang) {
  return (key: keyof typeof dict | string) => {
    const entry = dict[key as string];
    return entry ? entry[lang] : String(key);
  };
}

/** Fill {n} in a counted phrase. */
export function counted(template: string, n: number): string {
  return template.replace("{n}", String(n));
}

/** How long ago, in the words a person uses. Arabic counts one, two, a few and
 *  many differently, so "قبل 4 ساعة" (what a template does) never ships. */
const AGO_FORMS: Record<"minute" | "hour" | "day", { ar: [string, string, string, string]; en: string }> = {
  minute: { ar: ["دقيقة", "دقيقتين", "دقائق", "دقيقةً"], en: "m" },
  hour: { ar: ["ساعة", "ساعتين", "ساعات", "ساعةً"], en: "h" },
  day: { ar: ["يوم", "يومين", "أيام", "يومًا"], en: "d" },
};

export function timeAgoLabel(count: number, unit: "minute" | "hour" | "day", lang: Lang): string {
  const forms = AGO_FORMS[unit];
  if (lang === "en") return `${count}${forms.en} ago`;
  const [one, two, few, many] = forms.ar;
  if (count <= 1) return `قبل ${one}`;
  if (count === 2) return `قبل ${two}`;
  if (count <= 10) return `قبل ${count} ${few}`;
  return `قبل ${count} ${many}`;
}

/** The API answers in English; these are the ones a person actually sees. */
const API_MESSAGES: Record<string, { ar: string; en: string }> = {
  "That email already has an account. Sign in instead.": {
    ar: "هذا البريد له حساب بالفعل. سجّل الدخول بدلًا من ذلك.",
    en: "That email already has an account. Sign in instead.",
  },
  "Wrong email or password": {
    ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    en: "Wrong email or password",
  },
  "No account with that email": { ar: "لا يوجد حساب بهذا البريد.", en: "No account with that email" },
  "No code was sent to that address": {
    ar: "لم يُرسل رمز إلى هذا البريد.",
    en: "No code was sent to that address",
  },
  "That code has expired. Ask for a new one.": {
    ar: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا.",
    en: "That code has expired. Ask for a new one.",
  },
  "That code is not right": { ar: "الرمز غير صحيح.", en: "That code is not right" },
  "Too many tries on that code. Ask for a new one.": {
    ar: "محاولات كثيرة على هذا الرمز. اطلب رمزًا جديدًا.",
    en: "Too many tries on that code. Ask for a new one.",
  },
  "Verify your email first. We can send a new code.": {
    ar: "أكّد بريدك أولًا، ويمكننا إرسال رمز جديد.",
    en: "Verify your email first. We can send a new code.",
  },
  "This account is switched off. Talk to the admin.": {
    ar: "هذا الحساب موقوف. تواصل مع الإدارة.",
    en: "This account is switched off. Talk to the admin.",
  },
  "Email delivery is not configured on this site yet, so password reset is unavailable. Ask the site owner.": {
    ar: "إرسال البريد غير مُهيّأ على هذا الموقع بعد، لذا استعادة كلمة المرور غير متاحة. تواصل مع مالك الموقع.",
    en: "Email delivery is not configured on this site yet, so password reset is unavailable. Ask the site owner.",
  },
};

/** A message a person can read, in the language they picked. */
const API_MESSAGES_EXTRA: Record<string, { ar: string; en: string }> = {
  product_out_of_stock: { ar: "هذا المنتج غير متوفر حاليًا.", en: "That product is out of stock right now." },
  item_gone: { ar: "أحد المنتجات لم يعد متوفرًا في المتجر.", en: "One of those products is no longer in the shop." },
  slug_invalid: {
    ar: "الرابط يقبل حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط، من 3 إلى 60 حرفًا.",
    en: "Use lowercase letters, numbers and dashes, 3 to 60 characters.",
  },
  slug_reserved: { ar: "هذا الرابط محجوز للتطبيق. اختر رابطًا آخر.", en: "That address is reserved. Pick another." },
  slug_taken: { ar: "هذا الرابط مستخدم بالفعل. اختر رابطًا آخر.", en: "That address is already in use. Pick another." },
  logo_bad_type: {
    ar: "هذا الملف ليس صورة مدعومة. ارفع صورة بأحد الصيغ الشائعة.",
    en: "That file is not a supported image. Upload a common image format.",
  },
  logo_too_large: { ar: "حجم الصورة أكبر من 2 ميجابايت.", en: "That image is larger than 2 MB." },
  too_many_requests: {
    ar: "محاولات كتير في وقت قصير. استنى شوية وجرب تاني.",
    en: "Too many tries in a short time. Wait a little and try again.",
  },
};

export function apiMessage(message: string, lang: Lang): string {
  const key = message.trim();
  const hit = API_MESSAGES[key] ?? API_MESSAGES_EXTRA[key];
  return hit ? hit[lang] : message;
}

/** Any thrown error, said in the reader's language. */
export function errorText(err: unknown, lang: Lang): string {
  const raw = err instanceof Error ? err.message : "";
  const known = raw ? API_MESSAGES[raw.trim()] ?? API_MESSAGES_EXTRA[raw.trim()] : undefined;
  if (known) return known[lang];
  const generic = lang === "ar" ? "تعذّر إتمام العملية. حاول مرة أخرى." : "Something went wrong. Try again.";
  if (!raw) return generic;
  // Technical strings (parse errors, fetch failures, browser exceptions) are never
  // shown to people in either language; they only confuse.
  if (/<|Unexpected token|JSON|TypeError|NetworkError|Failed to fetch|not valid|undefined is not|Cannot read/i.test(raw)) return generic;
  if (lang === "ar" && /[A-Za-z]{3,}/.test(raw)) return generic;
  return raw;
}
