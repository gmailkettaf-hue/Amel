import { safeMediaUrl } from "@amal/ui";
import type { PortfolioItem } from "../types";

type Props = {
  className: string;
  portfolio: PortfolioItem[];
  busy: boolean;
  onRefresh: () => void;
  onUpdate: (item: PortfolioItem, patch: { position?: number; status?: "active" | "hidden" }) => void;
  onDelete: (item: PortfolioItem) => void;
};

export default function ArtisanPortfolioScreen({ className, portfolio, busy, onRefresh, onUpdate, onDelete }: Props) {
  return <section id="portfolio" className={className}><div className="section-head"><div><h2>منشوراتي ومعرض أعمالي ({portfolio.filter(item=>item.status==="active").length})</h2><p className="muted">أدر الصور والفيديوهات الظاهرة في ملفك، وتابع تفاعل الجمهور معها.</p></div><button type="button" className="ghost" disabled={busy} onClick={onRefresh}>تحديث</button></div><p className="notice">إضافة الوسائط قيد التجهيز فقط. لم يتم اختيار مزود التخزين أو ربطه، لذلك الرفع غير متاح حالياً ولن تُرسل ملفاتك إلى أي جهة خارجية.</p><div className="artisan-media-preparation"><section className="media-prep-card"><div className="section-head"><div><h3>ريلز حسابك</h3><p className="muted">المسموح: ريلز واحد نشط في حسابك.</p></div><span className="media-limit">1 ريلز</span></div><label>اختيار فيديو ريلز<input type="file" accept="video/mp4,video/webm,video/quicktime" disabled aria-describedby="reel-upload-status"/></label><p id="reel-upload-status" className="muted">سيُفتح الرفع بعد ربط مزود التخزين وتجهيز المعالجة والمراجعة. لا يوجد رفع فعلي الآن.</p></section><section className="media-prep-card"><div className="section-head"><div><h3>صور معرض الأعمال</h3><p className="muted">يمكنك إضافة حتى 15 صورة إلى ملفك المهني.</p></div><span className="media-limit">{portfolio.filter(item=>item.media_type==="image").length}/15</span></div><label>اختيار صور المعرض<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled aria-describedby="image-upload-status"/></label><p id="image-upload-status" className="muted">الحد الأقصى النهائي 15 صورة. اختيار الملفات والرفع سيتاحان بعد ربط مزود التخزين؛ لا يتم إرسال أي ملف الآن.</p></section></div><div className="artisan-portfolio-manager">{portfolio.map(item=>{
    const mediaUrl = safeMediaUrl(item.media_url);
    return <article className="portfolio-manager-item" key={item.id}><div className="portfolio-manager-preview">{mediaUrl ? (item.media_type==="video"?<video controls preload="metadata" src={mediaUrl}/>:<img src={mediaUrl} alt={`عنصر معرض ${item.position}`} loading="lazy"/>) : <div className="media-unavailable" role="img" aria-label="الوسيط غير متاح">الوسيط غير متاح</div>}</div><div className="portfolio-manager-meta"><b>{item.media_type==="video"?"فيديو":"صورة"} · الترتيب {item.position}</b><small>{item.status==="active"?"ظاهر في الملف العام":"مخفي"}</small><small>{item.like_count} إعجاب · {item.comment_count} تعليق</small><div className="portfolio-manager-actions"><button type="button" className="ghost" disabled={busy||item.position<=1} onClick={()=>onUpdate(item,{position:item.position-1})}>↑ تقديم</button><button type="button" className="ghost" disabled={busy} onClick={()=>onUpdate(item,{position:item.position+1})}>↓ تأخير</button><button type="button" className="ghost" disabled={busy} onClick={()=>onUpdate(item,{status:item.status==="active"?"hidden":"active"})}>{item.status==="active"?"إخفاء":"إظهار"}</button><button type="button" className="danger" disabled={busy} onClick={()=>onDelete(item)}>حذف</button></div></div></article>;
  })}{!portfolio.length&&<p className="muted">لا توجد وسائط في معرضك حالياً.</p>}</div></section>;
}
