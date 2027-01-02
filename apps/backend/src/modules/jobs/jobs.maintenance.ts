const BATCH_LIMIT=500;
export async function runJobsMaintenance(db:D1Database,now=Date.now()):Promise<void>{
 await db.prepare("DELETE FROM job_listings WHERE id IN (SELECT id FROM job_listings WHERE expires_at<=? ORDER BY expires_at ASC,id ASC LIMIT "+BATCH_LIMIT+")").bind(now).run();
}
