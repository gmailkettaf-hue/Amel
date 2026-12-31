import { getAmalAppUrl } from "@amal/ui";

export type AppEntry = {
  id: "customer" | "artisan" | "organization" | "reels" | "community" | "advertising" | "admin";
  title: string;
  description: string;
  href: string | null;
  mark: string;
  tone: "green" | "gold" | "violet" | "blue" | "rose";
};

/** Independent Pages destinations; Core transfers the authenticated session through one-time handoff. */
export const appEntries: AppEntry[] = [
  {
    id: "customer",
    title: "العميل",
    description: "اكتشف الخدمات والحرفيين وتابع طلباتك.",
    href: getAmalAppUrl("customer"),
    mark: "ع",
    tone: "green",
  },
  {
    id: "artisan",
    title: "الحرفي",
    description: "أدر نشاطك وخدماتك واستقبل طلبات العملاء.",
    href: getAmalAppUrl("artisan"),
    mark: "ح",
    tone: "gold",
  },
  {
    id: "organization",
    title: "المؤسسات",
    description: "أدر فرق العمل والمهام والفواتير ضمن مساحة مؤسستك.",
    href: "/organization/",
    mark: "▦",
    tone: "rose",
  },
  {
    id: "reels",
    title: "Reels",
    description: "شاهد الأعمال بالفيديو واكتشف مهارات جديدة.",
    href: getAmalAppUrl("reels"),
    mark: "▶",
    tone: "violet",
  },
  {
    id: "community",
    title: "المنشورات",
    description: "شارك الأسئلة والأعمال والخبرات مع مجتمع أمال.",
    href: getAmalAppUrl("community"),
    mark: "▤",
    tone: "violet",
  },
  {
    id: "advertising",
    title: "الإعلانات",
    description: "مساحة مستقلة لإدارة الحملات الإعلانية.",
    href: getAmalAppUrl("advertising"),
    mark: "إ",
    tone: "blue",
  },
  {
    id: "admin",
    title: "الإدارة",
    description: "مساحة الإدارة والتحكم بالمنصة.",
    href: getAmalAppUrl("admin"),
    mark: "م",
    tone: "rose",
  },
];
