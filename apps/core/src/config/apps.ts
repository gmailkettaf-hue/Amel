export type AppEntry = {
  id: "customer" | "artisan" | "organization" | "reels" | "community" | "advertising" | "admin";
  title: string;
  description: string;
  href: string | null;
  mark: string;
  tone: "green" | "gold" | "violet" | "blue" | "rose";
};

/** Internal workspace routes; all capabilities share the AMAL origin and session. */
export const appEntries: AppEntry[] = [
  {
    id: "customer",
    title: "العميل",
    description: "اكتشف الخدمات والحرفيين وتابع طلباتك.",
    href: "/customer/",
    mark: "ع",
    tone: "green",
  },
  {
    id: "artisan",
    title: "الحرفي",
    description: "أدر نشاطك وخدماتك واستقبل طلبات العملاء.",
    href: "/artisan/",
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
    href: "/reels/",
    mark: "▶",
    tone: "violet",
  },
  {
    id: "community",
    title: "المنشورات",
    description: "شارك الأسئلة والأعمال والخبرات مع مجتمع أمال.",
    href: "/community/",
    mark: "▤",
    tone: "violet",
  },
  {
    id: "advertising",
    title: "الإعلانات",
    description: "مساحة مستقلة لإدارة الحملات الإعلانية.",
    href: "/advertising/",
    mark: "إ",
    tone: "blue",
  },
  {
    id: "admin",
    title: "الإدارة",
    description: "مساحة الإدارة والتحكم بالمنصة.",
    href: "/admin/",
    mark: "م",
    tone: "rose",
  },
];
