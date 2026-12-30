export export const statusLabels: Record<string, string> = {
  draft: "مسودة", pending_review: "بانتظار المراجعة", approved: "مقبولة بانتظار التفعيل",
  rejected: "مرفوضة", paused: "متوقفة", completed: "مكتملة",
};
export const money = (minor: number) => new Intl.NumberFormat("ar-DZ", { maximumFractionDigits: 2 }).format(minor / 100) + " دج";
export const date = (value: number) => new Intl.DateTimeFormat("ar-DZ", { dateStyle: "medium" }).format(new Date(value));
