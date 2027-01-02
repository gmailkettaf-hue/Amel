import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, runAction } from "@amal/ui";

type JobListing = {
  id: string; title: string; description: string; occupation: string;
  requirements: string; wilaya: string; commune?: string | null;
  work_arrangement: "full_time" | "part_time" | "temporary" | "project";
  published_at: number; expires_at: number; status: string;
};
type JobDraft = Omit<JobListing, "id" | "published_at" | "expires_at" | "status">;
type JobDraftRow = JobDraft & { id: string; created_at: number; updated_at: number };
const emptyDraft: JobDraft = { title: "", description: "", occupation: "", requirements: "", wilaya: "سطيف", commune: "", work_arrangement: "full_time" };
const arrangementLabels: Record<JobDraft["work_arrangement"], string> = { full_time: "دوام كامل", part_time: "دوام جزئي", temporary: "مؤقت", project: "حسب المشروع" };

export default function ArtisanJobsWorkspace() {
  const [items, setItems] = useState<JobListing[]>([]);
  const [drafts, setDrafts] = useState<JobDraftRow[]>([]);
  const [draft, setDraft] = useState<JobDraft>(emptyDraft);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ items: JobListing[]; drafts: JobDraftRow[] }>("/api/v1/jobs/me");
      setItems(result.items ?? []);
      setDrafts(result.drafts ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل عروضك.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function update<K extends keyof JobDraft>(key: K, value: JobDraft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    await runAction(() => api("/api/v1/jobs/drafts", { method: "POST", body: JSON.stringify({
      ...draft, commune: draft.commune?.trim() || undefined,
    }) }), {
      fallbackError: "تعذر نشر عرض العمل.",
      setBusy,
      setError,
      onSuccess: async () => {
        setDraft(emptyDraft);
        await load();
        setNotice("تم حفظ العرض كمسودة خاصة بك. لن يظهر للآخرين حتى تنشره.");
      },
    });
  }

  async function publishDraft(draftId: string) {
    setNotice("");
    await runAction(() => api(`/api/v1/jobs/drafts/${draftId}/publish`, { method: "POST" }), {
      fallbackError: "تعذر نشر المسودة.", setBusy, setError,
      onSuccess: async () => { await load(); setNotice("تم نشر عرض العمل وأصبح ظاهراً للجميع لمدة 7 أيام."); },
    });
  }

  async function deleteDraft(draftId: string) {
    if (!window.confirm("هل تريد حذف المسودة؟")) return;
    await runAction(() => api(`/api/v1/jobs/drafts/${draftId}`, { method: "DELETE" }), {
      fallbackError: "تعذر حذف المسودة.", setBusy, setError,
      onSuccess: async () => { setDrafts(current => current.filter(item => item.id !== draftId)); },
    });
  }

  async function remove(jobId: string) {
    if (!window.confirm("هل تريد حذف عرض العمل نهائياً؟")) return;
    setNotice("");
    await runAction(() => api(`/api/v1/jobs/${jobId}`, { method: "DELETE" }), {
      fallbackError: "تعذر حذف عرض العمل.",
      setBusy,
      setError,
      onSuccess: async () => {
        setItems(current => current.filter(item => item.id !== jobId));
        setNotice("تم حذف عرض العمل.");
      },
    });
  }

  return <section id="my-job-listings" className="panel artisan-jobs-workspace">
    <div className="section-head"><div><h2>عروض العمل الخاصة بي</h2><p className="muted">أضف فرصة عمل؛ تبقى في مساحتك حتى تنشرها، وبعد النشر تظهر للجميع لمدة 7 أيام.</p></div><button type="button" className="ghost" onClick={() => void load()} disabled={loading || busy}>تحديث</button></div>
    <form className="artisan-job-form" onSubmit={publish}>
      <h3>إضافة عرض عمل</h3>
      <div className="artisan-job-fields">
        <label>عنوان العرض<input required minLength={3} maxLength={120} value={draft.title} onChange={e => update("title", e.target.value)} placeholder="مثال: مطلوب كهربائي" /></label>
        <label>المهنة المطلوبة<input required minLength={2} maxLength={100} value={draft.occupation} onChange={e => update("occupation", e.target.value)} /></label>
        <label>الولاية<input required minLength={2} maxLength={100} value={draft.wilaya} onChange={e => update("wilaya", e.target.value)} /></label>
        <label>البلدية (اختياري)<input value={draft.commune ?? ""} onChange={e => update("commune", e.target.value)} /></label>
        <label>نوع العمل<select value={draft.work_arrangement} onChange={e => update("work_arrangement", e.target.value as JobDraft["work_arrangement"])}>{Object.entries(arrangementLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <label>وصف العمل<textarea required minLength={10} maxLength={5000} rows={3} value={draft.description} onChange={e => update("description", e.target.value)} /></label>
      <label>متطلبات الوظيفة<textarea required minLength={2} maxLength={2000} rows={3} value={draft.requirements} onChange={e => update("requirements", e.target.value)} placeholder="الخبرة والمهارات المطلوبة..." /></label>
      <p className="muted">لا يتضمن العرض الأجر. يُحذف تلقائياً بعد 7 أيام من النشر.</p>
      <button type="submit" className="primary" disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ كمسودة خاصة"}</button>
    </form>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="artisan-own-jobs"><h3>مسوداتي الخاصة ({drafts.length})</h3>{drafts.map(draft => <article className="artisan-own-job" key={draft.id}><div><b>{draft.title}</b><p>{draft.description}</p><small>{draft.occupation} · {draft.wilaya}{draft.commune ? " · " + draft.commune : ""}</small><small>مسودة خاصة — لا تظهر للعامة</small></div><div className="artisan-job-actions"><button type="button" className="primary" disabled={busy} onClick={() => void publishDraft(draft.id)}>نشر للجميع</button><button type="button" className="ghost danger" disabled={busy} onClick={() => void deleteDraft(draft.id)}>حذف المسودة</button></div></article>)}{!loading && drafts.length === 0 && <p className="muted">لا توجد مسودات خاصة.</p>}<h3>إعلاناتي المنشورة ({items.length})</h3>
      {loading && <p className="muted">جارٍ تحميل عروضك...</p>}
      {!loading && items.map(job => <article className="artisan-own-job" key={job.id}>
        <div><b>{job.title}</b><p>{job.description}</p><small>{job.occupation} · {job.wilaya}{job.commune ? " · " + job.commune : ""} · {arrangementLabels[job.work_arrangement]}</small><small>نُشر: {new Date(job.published_at).toLocaleDateString("ar-DZ")} · ينتهي: {new Date(job.expires_at).toLocaleDateString("ar-DZ")}</small></div>
        <button type="button" className="ghost danger" disabled={busy} onClick={() => void remove(job.id)}>حذف العرض</button>
      </article>)}
      {!loading && items.length === 0 && <p className="muted">لم تنشر أي عروض عمل بعد.</p>}
    </div>
  </section>;
}
