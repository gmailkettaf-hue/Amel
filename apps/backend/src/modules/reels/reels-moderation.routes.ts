import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../types";
import { validateInput } from "../../http";
import { ConflictError, NotFoundError } from "@amal/errors";
import { emptyInputSchema, reelReviewSchema, reelReportReviewSchema, type ReelReviewInput, type ReelReportReviewInput } from "@amal/schemas";
import { accountsAuth } from "../accounts";
import { service, reelId, activeAccount } from "./reels.route-helpers";
import { REEL_DISTRIBUTION_STATES } from "./services/reels-policy.service";
const reelDistributionSchema=z.object({
 state:z.enum(REEL_DISTRIBUTION_STATES),
 endsAt:z.number().int().nullable(),
}).strict();
const reelPrioritySchema=z.object({priority:z.number().int().min(0).max(100)}).strict();
export function registerReelModerationRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),admin=accountsAuth.requireRole(["admin","super_admin"]),moderate=accountsAuth.requirePermission("admin:moderation:manage");
 app.get("/api/v1/admin/reels/manage",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");
  const result=await c.env.DB.prepare(`SELECT id,publisher_type,publisher_id,caption,distribution_state,distribution_ends_at,admin_priority,created_at,published_at
   FROM reels WHERE publication_state='published' AND is_active=1
   ORDER BY published_at DESC,id DESC LIMIT 100`).all();
  return c.json({items:result.results});
 });
 app.patch("/api/v1/admin/reels/:id/priority",auth,admin,moderate,validateInput(reelPrioritySchema),async c=>{
  await activeAccount(c,"admin");
  const id=reelId(c),input=c.get("validatedInput") as z.infer<typeof reelPrioritySchema>;
  const reel=await service(c).getById(id);
  if(!reel||reel.publication_state!=="published")throw new NotFoundError("Published Reel not found");
  if(!await service(c).updatePriority(id,input.priority))throw new ConflictError("Reel priority changed concurrently");
  return c.json({id,priority:input.priority});
 });
 app.patch("/api/v1/admin/reels/:id/distribution",auth,admin,moderate,validateInput(reelDistributionSchema),async c=>{
  await activeAccount(c,"admin");
  const id=reelId(c),input=c.get("validatedInput") as z.infer<typeof reelDistributionSchema>,now=Date.now();
  const reel=await service(c).getById(id);
  if(!reel||reel.publication_state!=="published")throw new NotFoundError("Published Reel not found");
  if(input.state==="active"&&input.endsAt!==null&&input.endsAt<=now)throw new ConflictError("Active distribution must end in the future");
  const startsAt=input.state==="active"?now:null;
  if(!await service(c).updateDistribution(id,input.state,startsAt,input.endsAt))throw new ConflictError("Reel distribution changed concurrently");
  return c.json({id,state:input.state,endsAt:input.endsAt});
 });
 app.get("/api/v1/admin/reels/pending",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listPendingReview()});
 });
 app.patch("/api/v1/admin/reels/:id/review",auth,admin,moderate,validateInput(reelReviewSchema),async c=>{
  const a=await activeAccount(c,"admin"),id=reelId(c),r=await service(c).getById(id);if(!r||r.publication_state!=="pending_review")throw new NotFoundError("Pending Reel not found");
  const v=c.get("validatedInput") as ReelReviewInput;await service(c).transitionPublication(id,"pending_review",v.decision==="approve"?"published":"rejected",a.user.id);
  return c.json({id,state:v.decision==="approve"?"published":"rejected"});
 });
 app.get("/api/v1/admin/reels/reports",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listOpenReports()});
 });
 app.patch("/api/v1/admin/reels/reports/:id/review",auth,admin,moderate,validateInput(reelReportReviewSchema),async c=>{
  const a=await activeAccount(c,"admin"),id=reelId(c),v=c.get("validatedInput") as ReelReportReviewInput;
  if(!await service(c).reviewReport(id,a.user.id,v.status,v.note))throw new ConflictError("Report is missing, already closed, or was updated concurrently");
  return c.json({id,status:v.status});
 });
 app.get("/api/v1/admin/reels/moderation-audit",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listModerationAudit()});
 });
 app.get("/api/v1/admin/reels/publication-audit",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listPublicationAudit()});
 });
}
