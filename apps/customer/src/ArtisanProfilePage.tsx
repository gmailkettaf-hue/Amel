import { useEffect,useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, isStaleSessionRequest, restoreSession } from "@amal/ui";

type Artisan = { user_id:string; display_name:string; bio:string|null; commune:string; years_experience:number; is_available:number; is_showcase:number };
type Offering = { offering_id:string; title:string; description:string|null; price_min:number|null; price_max:number|null; price_type:string };

const portfolioImages = [
  "/artisans/artisan-001/63a4706d54bda.jpg",
  "/artisans/artisan-001/930baa9d31d81a530e96edc9edf87422.jpg",
  "/artisans/artisan-001/images%20(1).jpeg",
  "/artisans/artisan-001/images%20(2).jpeg",
  "/artisans/artisan-001/images%20(3).jpeg",
  "/artisans/artisan-001/images%20(4).jpeg",
  "/artisans/artisan-001/images%20(5).jpeg",
  "/artisans/artisan-001/images%20(6).jpeg",
  "/artisans/artisan-001/images%20(7).jpeg",
  "/artisans/artisan-001/images%20(8).jpeg",
  "/artisans/artisan-001/images%20(9).jpeg",
  "/artisans/artisan-001/images%20(10).jpeg",
  "/artisans/artisan-001/images%20(11).jpeg",
  "/artisans/artisan-001/images.jpeg",
  "/artisans/artisan-001/%D8%AF%D9%87%D8%A7%D9%86%D8%A7%D8%AA-%D8%A8%D9%84%D8%A7%D8%B3%D8%AA%D9%8A%D9%83.webp"
];
const portfolioVideo = "/artisans/artisan-001/videos/AQPLAlfMlLVlj46TjSg6Jl6IpGN79gRMNTDXhS5dPrQWpD0ccafo3mW_9GqcNFjc6dmaL5AGZ5np3IMTh2OOExE1BDEkcZD6skEIGdTNYlaLdw.mp4";

export default function ArtisanProfilePage(){
 const {artisanId=""}=useParams();
 const [artisan,setArtisan]=useState<Artisan|null>(null);
 const [offerings,setOfferings]=useState<Offering[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 useEffect(()=>{
  let active=true;
  setLoading(true);setError("");
  api<{artisan:Artisan;offerings:Offering[]}>(`/api/v1/artisans/${encodeURIComponent(artisanId)}/profile`)
   .then(result=>{if(active){setArtisan(result.artisan);setOfferings(result.offerings??[]);}})
   .catch(e=>{if(active&&!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر تحميل ملف الحرفي");})
   .finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[artisanId]);

 async function contact(){
  setBusy(true);setError("");setNotice("");
  try{
   const session=await restoreSession();
   if(!session){setNotice("سجّل الدخول أولاً للتواصل مع الحرفي.");return;}
   if(!session.user.roles.includes("customer")){setNotice("يجب استخدام حساب زبون لبدء المحادثة.");return;}
   await api<{id:string}>("/api/v1/conversations/direct",{method:"POST",body:JSON.stringify({artisanId})});
   setNotice("تم إنشاء المحادثة. افتح الرسائل من الصفحة الرئيسية لمتابعة التواصل.");
  }catch(e){if(!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر بدء المحادثة");}
  finally{setBusy(false);}
 }

 return <main className="amal artisan-public-page" dir="rtl">
  <header className="topbar"><Link className="brand" to="/">أمال<span>.</span></Link><nav><Link to="/">اكتشف الحرفيين</Link><a href="/#request">اطلب خدمة</a></nav><span className="location">سطيف، الجزائر</span></header>
  <div className="artisan-profile-shell">
   <Link className="ghost back-link" to="/">← العودة إلى الحرفيين</Link>
   {loading?<div className="empty" role="status">جارٍ تحميل ملف الحرفي…</div>:error?<div className="error" role="alert">{error}</div>:!artisan?<div className="empty">لم يتم العثور على ملف الحرفي.</div>:<>
    <section className="artisan-profile-hero">
     <div className="artisan-profile-avatar" aria-hidden="true">{artisan.display_name.trim().charAt(0)||"ح"}</div>
     <div className="artisan-profile-heading"><span className="eyebrow">ملف حرفي معتمد</span><h1>{artisan.display_name}</h1><p>{artisan.commune} · {artisan.years_experience} سنوات خبرة</p><div className="artisan-profile-status">{artisan.is_available?"متاح لاستقبال الطلبات":"غير متاح حالياً"}</div></div>
     <button className="primary" type="button" disabled={busy} onClick={()=>void contact()}>تواصل مع الحرفي مباشرة</button>
    </section>
    {notice&&<p className="notice" role="status">{notice}{notice.includes("سجّل الدخول")&&<> <Link to="/#account">الانتقال لتسجيل الدخول</Link></>}</p>}
    <section className="artisan-profile-section"><span className="eyebrow">نبذة تعريفية</span><h2>عن الحرفي</h2><p className="artisan-bio">{artisan.bio||"لم يضف الحرفي نبذة تعريفية بعد."}</p></section>
    <section className="artisan-profile-section"><span className="eyebrow">الخدمات</span><h2>الخدمات والأسعار</h2>{offerings.length?<div className="artisan-offerings">{offerings.map(item=><article className="artisan-offering" key={item.offering_id}><div><h3>{item.title}</h3>{item.description&&<p>{item.description}</p>}</div><strong>{item.price_min!=null?(item.price_max!=null&&item.price_max!==item.price_min?`${item.price_min} – ${item.price_max} دج`:`ابتداءً من ${item.price_min} دج`):"السعر بالاتفاق"}</strong></article>)}</div>:<p className="muted">لا توجد خدمات منشورة حالياً.</p>}</section>
    {artisan.user_id === "directory-310-001" && <section className="artisan-profile-section artisan-portfolio"><span className="eyebrow">معرض الأعمال</span><h2>أعمال الحرفي</h2><p className="portfolio-count">{portfolioImages.length} صورة · فيديو واحد</p><div className="artisan-portfolio-grid">{portfolioImages.map((src,index)=><a className="artisan-portfolio-item" href={src} target="_blank" rel="noreferrer" key={src}><img src={src} alt={`عمل للحرفي ${index+1}`} loading="lazy" decoding="async"/></a>)}</div><div className="artisan-video-section"><h3>فيديو من أعمال الحرفي</h3><video controls preload="metadata" playsInline src={portfolioVideo}>متصفحك لا يدعم تشغيل الفيديو.</video></div></section>}
   </>}
  </div>
  <footer>أمال © 2026 <span>من سطيف، لكل الجزائر.</span></footer>
 </main>;
}
