import { useState, type FormEvent } from "react";
import type { LibraryReel } from "../types";

type Props = {
  isAuthenticated: boolean;
  sessionLoading: boolean;
  canPublish: boolean;
  isAdmin: boolean;
  library: LibraryReel[];
  uploadBusy: boolean;
  uploadProgress: number;
  selectedVideo: File | null;
  uploadCaption: string;
  uploadStatus: string;
  onLogin: () => void;
  onUpload: (event: FormEvent) => void;
  onVideoChange: (file: File | null) => void;
  onCaptionChange: (caption: string) => void;
  onSubmitReel: (id: string) => void;
  onDeleteReel: (id: string) => void;
};

export default function ReelLibrary({
  isAuthenticated, sessionLoading, canPublish, isAdmin, library, uploadBusy, uploadProgress, selectedVideo, uploadCaption,
  uploadStatus, onLogin, onUpload, onVideoChange, onCaptionChange, onSubmitReel, onDeleteReel,
}: Props) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  return (
    <section className="library">
      {isAuthenticated && canPublish && <form className="upload-panel" onSubmit={onUpload}>
        <h3>رفع فيديو جديد إلى Reels</h3>
        <label>ملف الفيديو<input type="file" accept="video/mp4" required disabled={uploadBusy} onChange={event => onVideoChange(event.target.files?.[0] ?? null)} /></label>
        <label>وصف المقطع<input value={uploadCaption} maxLength={2200} disabled={uploadBusy} onChange={event => onCaptionChange(event.target.value)} placeholder="اكتب وصفاً للمقطع (اختياري)" /></label>
        <button type="submit" disabled={uploadBusy || !selectedVideo}>{uploadBusy ? "جارٍ الرفع إلى التخزين…" : isAdmin ? "رفع الفيديو ونشره مباشرة" : "رفع الفيديو وحفظه كمسودة"}</button>
        {uploadBusy && uploadStatus.startsWith("جارٍ رفع الفيديو") && <div className="upload-progress" role="status" aria-live="polite"><div className="upload-progress-track" role="progressbar" aria-label="نسبة رفع الفيديو" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress}><span style={{ width: `${uploadProgress}%` }} /></div><strong>{uploadProgress}٪</strong><small>لا تغلق الصفحة حتى يكتمل الرفع والحفظ.</small></div>}
        {uploadStatus && <p role="status">{uploadStatus}</p>}
      </form>}
      {!isAuthenticated && sessionLoading ? (
        <div className="empty-state" role="status" aria-live="polite"><h3>جارٍ استعادة الجلسة</h3><p>ننتظر التحقق من حسابك قبل عرض المكتبة.</p></div>
      ) : !isAuthenticated ? (
        <div className="empty-state"><h3>مكتبتك في أمال</h3><p>سجّل الدخول للوصول إلى مقاطعك ومسوداتك.</p><button type="button" onClick={onLogin} aria-haspopup="dialog">تسجيل الدخول</button></div>
      ) : canPublish ? library.length ? library.map((item, index) => (
        <article className="library-item" key={item.id ?? index}>
          <div><strong>{item.caption || "مقطع دون وصف"}</strong><small>الحالة: {item.publication_state} · التوزيع: {item.distribution_state}</small></div>
          <span>{item.is_free ? "مجاني" : "مدفوع"}</span>
          {isAdmin && item.publication_state === "published" && <small>نُشر مباشرة بواسطة الإدارة</small>}
          {!isAdmin && (item.publication_state === "draft" || item.publication_state === "processing") && <button type="button" disabled={uploadBusy} onClick={() => onSubmitReel(item.id)}>إرسال للمراجعة الإدارية</button>}
          {pendingDeleteId === item.id ? (
            <div className="library-delete-confirm" role="group" aria-label={`تأكيد حذف ${item.caption || "المقطع"}`}>
              <span>حذف هذا المقطع نهائياً؟</span>
              <button type="button" disabled={uploadBusy} onClick={() => { setPendingDeleteId(null); onDeleteReel(item.id); }}>تأكيد الحذف</button>
              <button type="button" disabled={uploadBusy} onClick={() => setPendingDeleteId(null)}>إلغاء</button>
            </div>
          ) : (
            <button type="button" className="library-delete-button" disabled={uploadBusy} onClick={() => setPendingDeleteId(item.id)}>حذف المقطع</button>
          )}
        </article>
      )) : <div className="empty-state"><h3>مكتبتك جاهزة لاستقبال أعمالك</h3><p>لا توجد مقاطع في المكتبة بعد. يمكنك رفع أول فيديو من النموذج أعلاه.</p></div> :
        <div className="empty-state"><h3>مساحة النشر والإدارة</h3><p>يمكن لحساب المالك والإدارة إدارة مقاطع الحساب نفسه، دون الحاجة إلى حساب حرفي.</p></div>}
    </section>
  );
}
