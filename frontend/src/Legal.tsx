import { BrandMark, MoonIcon, SunIcon } from "./icons";
import LangSwitch from "./LangSwitch";
import type { Lang } from "./i18n";
import { translator } from "./i18n";

type Kind = "privacy" | "terms";

type Section = { title: string; body: string[] };

const COPY: Record<Kind, Record<Lang, { title: string; lede: string; updated: string; sections: Section[]; contact: string }>> = {
  privacy: {
    ar: {
      title: "الخصوصية",
      lede: "«دكان» يعطي المتجر صفحة وكتالوجًا، ويستقبل طلباته، ويرد على أسئلة المشترين. هذه الصفحة تقول ما نحفظه، وما لا نفعله به.",
      updated: "آخر تحديث: ديسمبر ٢٠٢٦",
      sections: [
        {
          title: "ما نحفظه",
          body: [
            "بيانات المتجر: الاسم، ووسيلة التواصل، والمدينة، والشعار، والكتالوج والأسعار، ومناطق التوصيل.",
            "بيانات الطلب: اسم المشتري، ورقم هاتفه، وبريده إن كتبه، ومنطقة التوصيل، والأصناف، والإجمالي.",
            "ما يكتبه المشتري للمتجر: الأسئلة والملاحظات.",
            "سجلات تقنية: وقت الزيارة، وما يلزم لتشغيل الخدمة وحمايتها.",
          ],
        },
        {
          title: "ما لا نفعله",
          body: [
            "لا نبيع البيانات، ولا نشاركها مع جهات إعلانية.",
            "لا نحتفظ بأرقام البطاقات. الدفع الآن عند الاستلام، والمشتري لا يكتب بطاقته عندنا.",
          ],
        },
        {
          title: "من يرى الطلب",
          body: [
            "صاحب المتجر الذي طلبت منه، لأنه هو من ينفّذ الطلب.",
            "فريق المنصة، بالقدر اللازم لتشغيل الخدمة.",
          ],
        },
        {
          title: "مدة الحفظ وحقوقك",
          body: [
            "تبقى البيانات ما دام المتجر يستخدم الخدمة، أو حتى تطلب حذفها.",
            "يمكنك أن تطلب نسخة من بياناتك أو حذفها، ويُتم ذلك بالتواصل مع المتجر الذي طلبت منه.",
          ],
        },
      ],
      contact: "رقم المتجر الظاهر في صفحته هو أسرع طريق لأي أمر يخص طلبك أو بياناتك.",
    },
    en: {
      title: "Privacy",
      lede: "Dokkan gives a shop its page and catalogue, takes its orders and answers buyers' questions. This page says what we keep and what we never do with it.",
      updated: "Last updated: December 2026",
      sections: [
        {
          title: "What we keep",
          body: [
            "The shop: its name, contact, city, logo, catalogue and prices, and its delivery areas.",
            "The order: the buyer's name, phone, email if given, delivery area, items and total.",
            "What a buyer writes to a shop: questions and notes.",
            "Technical logs: the time of a visit and what is needed to run and protect the service.",
          ],
        },
        {
          title: "What we never do",
          body: [
            "We do not sell data and we do not share it with advertisers.",
            "We do not keep card numbers. Payment is on delivery, and the buyer does not type a card here.",
          ],
        },
        {
          title: "Who sees an order",
          body: [
            "The shop the order was placed with, because the shop fulfils it.",
            "The platform team, as far as needed to run the service.",
          ],
        },
        {
          title: "How long, and your rights",
          body: [
            "Data stays as long as the shop uses the service, or until you ask for it to be deleted.",
            "You can ask for a copy of your data or for it to be deleted, through the shop you ordered from.",
          ],
        },
      ],
      contact: "The shop's number on its page is the fastest route for anything about your order or your data.",
    },
  },
  terms: {
    ar: {
      title: "الشروط",
      lede: "هذه هي الشروط التي يعمل بها «دكان» بين المنصة والمتجر والمشتري، مكتوبة بلا حشو.",
      updated: "آخر تحديث: ديسمبر ٢٠٢٦",
      sections: [
        {
          title: "الخدمة",
          body: ["«دكان» يعطي المتجر صفحة وكتالوجًا، ويستقبل طلباته، ويرد على أسئلة المشترين."],
        },
        {
          title: "الطلب",
          body: ["الطلب يتم بين المشتري والمتجر. المتجر مسؤول عن المنتج، وسعره، ومخزونه، وموعد توصيله."],
        },
        {
          title: "الدفع",
          body: ["الدفع عند الاستلام. لا تُقبل البطاقات على الموقع الآن."],
        },
        {
          title: "المحتوى والاستخدام",
          body: [
            "المتجر مسؤول عن صحة ما ينشره من أسعار ووصف ومخزون.",
            "لا يجوز استخدام الخدمة في بيع ما يخالف القانون.",
            "يمكن إيقاف حساب يخالف هذه الشروط.",
          ],
        },
        {
          title: "التغييرات",
          body: ["قد تتغير هذه الشروط، وتُحدَّث هذه الصفحة عندها."],
        },
      ],
      contact: "لأي سؤال عن هذه الشروط، تواصل مع المتجر الذي تتعامل معه.",
    },
    en: {
      title: "Terms",
      lede: "These are the terms Dokkan works by, between the platform, the shop and the buyer. Written without padding.",
      updated: "Last updated: December 2026",
      sections: [
        {
          title: "The service",
          body: ["Dokkan gives a shop a page and a catalogue, takes its orders and answers buyers' questions."],
        },
        {
          title: "The order",
          body: ["An order is between the buyer and the shop. The shop is responsible for the product, its price, its stock and when it arrives."],
        },
        {
          title: "Payment",
          body: ["Payment is on delivery. Cards are not accepted on the site today."],
        },
        {
          title: "Content and use",
          body: [
            "The shop is responsible for the accuracy of the prices, descriptions and stock it publishes.",
            "The service may not be used to sell anything unlawful.",
            "An account that breaks these terms can be switched off.",
          ],
        },
        {
          title: "Changes",
          body: ["These terms may change, and this page is updated when they do."],
        },
      ],
      contact: "For any question about these terms, talk to the shop you are dealing with.",
    },
  },
};

export function Legal({
  kind,
  lang,
  onLang,
  theme,
  onToggleTheme,
}: {
  kind: Kind;
  lang: Lang;
  onLang: (lang: Lang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  const t = translator(lang);
  const copy = COPY[kind][lang];
  const other: Kind = kind === "privacy" ? "terms" : "privacy";

  return (
    <div className="legal-page" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="legal-head">
        <a className="legal-brand" href="/" aria-label={t("brand")}>
          <BrandMark size={20} />
        </a>
        <div className="legal-tools">
          <LangSwitch lang={lang} onChange={onLang} />
          <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
            {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
          </button>
        </div>
      </header>

      <main className="legal-body">
        <h1 className="legal-title">{copy.title}</h1>
        <p className="legal-lede">{copy.lede}</p>
        <p className="legal-updated">{copy.updated}</p>

        {copy.sections.map((section) => (
          <section className="legal-section" key={section.title}>
            <h2>{section.title}</h2>
            <ul>
              {section.body.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}

        <p className="legal-contact">{copy.contact}</p>

        <nav className="legal-foot">
          <a href={kind === "privacy" ? "/privacy" : "/terms"} aria-current="page">
            {t(kind === "privacy" ? "legal_privacy" : "legal_terms")}
          </a>
          <a href={other === "privacy" ? "/privacy" : "/terms"}>
            {t(other === "privacy" ? "legal_privacy" : "legal_terms")}
          </a>
          <a href="/">{t("legal_back")}</a>
        </nav>
      </main>
    </div>
  );
}
