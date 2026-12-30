export const statusLabels: Record<string, string> = {
  draft: "مسودة",
  pending_review: "بانتظار المراجعة",
  approved: "مقبولة بانتظار التفعيل",
  rejected: "مرفوضة",
  paused: "متوقفة",
  completed: "مكتملة",
};

export const money = (minor: number): string =>
  new Intl.NumberFormat("ar-DZ", { maximumFractionDigits: 2 }).format(minor / 100) + " دج";

export const date = (value: number): string =>
  new Intl.DateTimeFormat("ar-DZ", { dateStyle: "medium" }).format(new Date(value));
