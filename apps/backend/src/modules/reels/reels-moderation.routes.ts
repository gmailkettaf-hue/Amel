import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { validateInput } from "../../http";
import { ConflictError, NotFoundError } from "@amal/errors";
import { emptyInputSchema, reelReviewSchema, reelReportReviewSchema, type ReelReviewInput, type ReelReportReviewInput } from "@amal/schemas";
import { accountsAuth } from "../accounts";
import { service, reelId, activeAccount } from "./reels.route-helpers";
export function registerReelModerationRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),admin=accountsAuth.requireRole(["admin","super_admin"]),moderate=accountsAuth.requirePermission("admin:moderation:manage");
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
