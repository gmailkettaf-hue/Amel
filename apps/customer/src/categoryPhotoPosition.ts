/** Selects a stable sprite position for a service category label. */
export const categoryPhotoPosition = (name: string, index: number): string => {
  const normalizedName = name.toLowerCase();

  if (/نجار|نجارة|خشب|منجور/.test(normalizedName)) return "50% 0%";
  if (/كهرب|كهرباء/.test(normalizedName)) return "0% 0%";
  if (/لحام|حداد|حدادة|معادن/.test(normalizedName)) return "100% 0%";
  if (/سباك|سباكة|ماء|صحي/.test(normalizedName)) return "0% 100%";
  if (/تبريد|تكييف|تدفئة/.test(normalizedName)) return "50% 100%";
  if (/ميكانيك|سيارات|ميكانيكي/.test(normalizedName)) return "100% 100%";

  return ["0% 0%", "50% 0%", "100% 0%", "0% 100%", "50% 100%", "100% 100%"][index % 6];
};
