import { useEffect, useState } from "react";
import { api } from "@amal/ui";

type JobListing = {
  id: string;
  title: string;
  description: string;
  occupation: string;
  requirements: string;
  wilaya: string;
  commune: string | null;
  work_arrangement: "full_time" | "part_time" | "temporary" | "project";
  published_at: number;
  expires_at: number;
};
type JobsResponse = { items?: JobListing[] };
const arrangementLabels: Record<JobListing["work_arrangement"], string> = {
  full_time: "دوام كامل",
  part_time: "دوام جزئي",
  temporary: "مؤقت",
  project: "حسب المشروع",
};

function publicationDate(value: number): string {
  if (!Number.isFinite(value)) return "";
  return new Intl.DateTimeFormat("ar-DZ", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function JobsOpportunitiesStrip() {
  const [items, setItems] = useState<JobListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void api<JobsResponse>("/api/v1/jobs?limit=6")
      .then(result => {
        if (active) setItems(Array.isArray(result.items) ? result.items.slice(0, 6) : []);
      })
      .catch(error => {
        if (!active) return;
        setFailed(true);
        console.warn("AMAL jobs strip unavailable:", error instanceof Error ? error.name : "UnknownError");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="core-jobs" aria-labelledby="core-jobs-title" dir="rtl">
      <div className="core-jobs-heading">
        <div>
          <span>فرص مهنية من مجتمع أمال</span>
          <h2 id="core-jobs-title">فرص العمل</h2>
        </div>
        <span className="core-jobs-note">تُحذف الإعلانات بعد 7 أيام</span>
      </div>
      {loading ? (
        <p className="core-jobs-state" role="status">جارٍ تحميل فرص العمل…</p>
      ) : failed ? (
        <p className="core-jobs-state" role="status">تعذر تحميل فرص العمل حالياً.</p>
      ) : items.length === 0 ? (
        <p className="core-jobs-state">لا توجد فرص عمل منشورة حالياً.</p>
      ) : (
        <div className="core-jobs-list">
          {items.map(job => (
            <article className="core-job-card" key={job.id}>
              <div className="core-job-card-top">
                <span className="core-job-occupation">{job.occupation}</span>
                <time dateTime={new Date(job.published_at).toISOString()}>{publicationDate(job.published_at)}</time>
              </div>
              <h3>{job.title}</h3>
              <p className="core-job-description">{job.description}</p>
              <p className="core-job-requirements"><strong>المتطلبات:</strong> {job.requirements}</p>
              <div className="core-job-meta">
                <span>{[job.commune, job.wilaya].filter(Boolean).join("، ")}</span>
                <span>{arrangementLabels[job.work_arrangement] ?? "نوع العمل غير محدد"}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
