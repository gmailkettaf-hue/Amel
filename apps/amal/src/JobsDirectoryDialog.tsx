import { useEffect, useState } from "react";
import { api } from "@amal/ui";
import { JobCard, type JobListing } from "./JobsOpportunitiesStrip";

type Response = { items?: JobListing[]; limit?: number; offset?: number };
const PAGE_SIZE = 50;

export default function JobsDirectoryDialog(props: { onClose: () => void }) {
  const [items, setItems] = useState<JobListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let active = true;
    void api<Response>(`/api/v1/jobs?limit=${PAGE_SIZE}&offset=0`)
      .then(result => {
        if (!active) return;
        const batch = Array.isArray(result.items) ? result.items : [];
        setItems(batch);
        setHasMore(batch.length === PAGE_SIZE);
      })
      .catch(error => {
        if (!active) return;
        setFailed(true);
        console.warn("AMAL full jobs directory unavailable:", error instanceof Error ? error.name : "UnknownError");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [props.onClose]);

  async function loadMore(): Promise<void> {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const result = await api<Response>(`/api/v1/jobs?limit=${PAGE_SIZE}&offset=${items.length}`);
      const batch = Array.isArray(result.items) ? result.items : [];
      setItems(current => [...current, ...batch.filter(job => !current.some(existing => existing.id === job.id))]);
      setHasMore(batch.length === PAGE_SIZE);
    } catch (error) {
      console.warn("AMAL more jobs unavailable:", error instanceof Error ? error.name : "UnknownError");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="core-jobs-directory-backdrop" role="dialog" aria-modal="true" aria-labelledby="core-jobs-directory-title" dir="rtl" onClick={event => { if (event.target === event.currentTarget) props.onClose(); }}>
      <section className="core-jobs-directory-panel">
        <header className="core-jobs-directory-header">
          <div><span>مجتمع أمال</span><h2 id="core-jobs-directory-title">جميع فرص العمل</h2></div>
          <button type="button" onClick={props.onClose} aria-label="إغلاق قائمة فرص العمل">×</button>
        </header>
        {loading ? <p className="core-jobs-state" role="status">جارٍ تحميل فرص العمل…</p>
          : failed ? <p className="core-jobs-state" role="alert">تعذر تحميل فرص العمل حالياً.</p>
          : items.length === 0 ? <p className="core-jobs-state">لا توجد فرص عمل منشورة حالياً.</p>
          : <div className="core-jobs-list core-jobs-directory-list">{items.map(job => <JobCard key={job.id} job={job} />)}</div>}
        {!loading && !failed && hasMore ? (
          <button className="core-jobs-load-more" type="button" onClick={() => { void loadMore(); }} disabled={loadingMore}>
            {loadingMore ? "جارٍ تحميل المزيد…" : "تحميل المزيد"}
          </button>
        ) : null}
      </section>
    </div>
  );
}
