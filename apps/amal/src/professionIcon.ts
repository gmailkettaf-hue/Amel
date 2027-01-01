export function professionIcon(title: string): string {
  const value = title.toLocaleLowerCase("ar");
  if (/كهرب|إلكتر|الكتر/.test(value)) return "ϟ";
  if (/سباك|مياه|تسرب/.test(value)) return "⌁";
  if (/نجار|خشب/.test(value)) return "⌑";
  if (/دهان|طلاء|صباغ/.test(value)) return "◒";
  if (/خياط|خياطة|ملابس/.test(value)) return "✂";
  if (/حداد|لحام|حديد/.test(value)) return "⚒";
  if (/بناء|بلاط|ترميم/.test(value)) return "▦";
  if (/تنظيف/.test(value)) return "✧";
  if (/تكييف|تبريد/.test(value)) return "❄";
  if (/ميكانيك|سيارات/.test(value)) return "⚙";
  if (/حلاقة|تجميل/.test(value)) return "✂";
  if (/طبخ|حلويات|مخبوز/.test(value)) return "✿";
  return "أ";
}
