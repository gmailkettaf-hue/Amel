export type AppEntry = {
  id: "customer" | "artisan" | "organization" | "reels" | "community" | "advertising" | "admin";
  title: string;
  description: string;
  href: string | null;
  mark: string;
  tone: "green" | "gold" | "violet" | "blue" | "rose";
};

function appUrl(path: string): string {
  return path;
}

/** Legacy Pages destinations mapped by Core into internal SPA routes. */
export const appEntries: AppEntry[] = [
  {
    id: "customer",
    title: "العميل",
    description: "اكتشف الخدمات والحرفيين وتابع طلباتك.",
    href: appUrl("/customer/"),
    mark: "ع",
    tone: "green",
  },
  {
    id: "artisan",
    title: "الحرفي",
    description: "أدر نشاطك وخدماتك واستقبل طلبات العملاء.",
    href: appUrl("/artisan/"),
    mark: "ح",
    tone: "gold",
  },
  {
    id: "organization",
    title: "المؤسسات",
    description: "أدر فرق العمل والمهام والفواتير ضمن مساحة مؤسستك.",
    href: appUrl("/organization/"),
    mark: "▦",
    tone: "rose",
  },
  {
    id: "reels",
    title: "Reels",
    description: "شاهد الأعمال بالفيديو واكتشف مهارات جديدة.",
    href: appUrl("/reels/"),
    mark: "▶",
    tone: "violet",
  },
  {
    id: "community",
    title: "المنشورات",
    description: "شارك الأسئلة والأعمال والخبرات مع مجتمع أمال.",
    href: appUrl("/community/"),
    mark: "▤",
    tone: "violet",
  },
  {
    id: "advertising",
    title: "الإعلانات",
    description: "مساحة مستقلة لإدارة الحملات الإعلانية.",
    href: appUrl("/advertising/"),
    mark: "إ",
    tone: "blue",
  },
  {
    id: "admin",
    title: "الإدارة",
    description: "مساحة الإدارة والتحكم بالمنصة.",
    href: appUrl("/admin/"),
    mark: "م",
    tone: "rose",
  },
];
