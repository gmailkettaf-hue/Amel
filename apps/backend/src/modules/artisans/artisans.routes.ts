import { Hono, type Context } from "hono";
import { z } from "zod";
import { ConflictError, NotFoundError } from "@amal/errors";

import { emptyInputSchema, passwordSchema, emailSchema } from "@amal/schemas";
import { hashPassword } from "../accounts";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, createAdminManagedArtisan } from "../accounts";
import { ulid } from "ulid";
import { ArtisansService } from "./services/artisans.service";
import { registerArtisanPortfolioRoutes } from "./portfolio.routes";
import { registerSubscribedArtisansRoutes } from "./subscribed-artisans.routes";
import { artisanOfferingCreateSchema, artisanProfileUpdateSchema, artisanSearchSchema, type ArtisanOfferingCreateInput, type ArtisanProfileUpdateInput, type ArtisanSearchInput } from "./schema";
function svc(c:Context<AppEnv>){return new ArtisansService(c.env.DB);}
function idParam(c:Context<AppEnv>){return requireUlidParam(c, "id");}
const adminArtisanCreateSchema=z.object({
 displayName:z.string().trim().min(2).max(80),
 bio:z.string().trim().max(1000).nullable().optional(),
 commune:z.string().trim().min(2).max(100),
 addressText:z.string().trim().max(250).nullable().optional(),
 yearsExperience:z.number().int().min(0).max(60).default(0),
 email:emailSchema.optional(),
 password:passwordSchema.optional(),
 initialOffering:artisanOfferingCreateSchema.optional(),
}).strict().refine(value => Boolean(value.email) === Boolean(value.password), { message: "Email and password must be provided together", path: ["email"] });
const artisanReviewSchema=z.object({decision:z.enum(["approve","reject"]),reason:z.string().trim().min(5).max(500).optional()}).strict().superRefine((value,context)=>{if(value.decision==="reject"&&!value.reason)context.addIssue({code:z.ZodIssueCode.custom,path:["reason"],message:"A rejection reason is required"});});
const artisanLoginEmailSchema=z.object({email:emailSchema}).strict();
function artisanAccountIdParam(c:Context<AppEnv>){
 const id=c.req.param("id")??"";
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id))throw new NotFoundError("Artisan account not found");
 return id;
}
export function registerArtisanRoutes(app:Hono<AppEnv>){
  app.get("/api/v1/artisans", validateInput(artisanSearchSchema, "query"), async c => {
    const input = c.get("validatedInput") as ArtisanSearchInput;
    const conditions = ["(p.is_available = 1 OR p.is_showcase = 1)", "p.approval_status = 'approved'", "o.is_active = 1"];
    const values: (string | number)[] = [];
    if (input.commune) { conditions.push("p.commune = ?"); values.push(input.commune); }
    if (input.categoryId) { conditions.push("o.category_id = ?"); values.push(input.categoryId); }
    if (input.q) { conditions.push("(p.display_name LIKE ? OR p.bio LIKE ? OR o.title LIKE ? OR o.description LIKE ?)"); const term = "%" + input.q + "%"; values.push(term, term, term, term); }
    const rows = await c.env.DB.prepare("SELECT p.user_id,p.display_name,p.bio,p.commune,p.years_experience,p.is_available,p.is_showcase,o.id AS offering_id,o.category_id,o.item_id,o.title,o.description,o.price_min,o.price_max,o.price_type FROM artisan_profiles p JOIN artisan_service_offerings o ON o.artisan_id=p.user_id WHERE " + conditions.join(" AND ") + " ORDER BY p.created_at DESC,p.user_id DESC,o.id DESC LIMIT ? OFFSET ?")
      .bind(...values, input.limit + 1, input.offset).all();
    const artisans = rows.results.slice(0, input.limit);
    return c.json({ artisans, hasMore: rows.results.length > input.limit, nextOffset: input.offset + artisans.length });
  });


 app.get("/api/v1/artisans/:id/profile", async c => {
  // Directory-backed artisan IDs (for example directory-310-001) are stable public IDs, not ULIDs.
  const artisanId = c.req.param("id");
  if (!artisanId || artisanId.length > 80) return c.json({ status: 404, title: "Artisan not found" }, 404);
  const artisan = await c.env.DB.prepare(
    "SELECT p.user_id,p.display_name,p.bio,p.commune,p.years_experience,p.is_available,p.is_showcase FROM artisan_profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=? AND u.status='active' AND p.approval_status='approved' AND (p.is_available=1 OR p.is_showcase=1)",
  ).bind(artisanId).first();
  if (!artisan) return c.json({ status: 404, title: "Artisan not found" }, 404);
  const offerings = await c.env.DB.prepare(
    "SELECT id AS offering_id,category_id,item_id,title,description,price_min,price_max,price_type FROM artisan_service_offerings WHERE artisan_id=? AND is_active=1 ORDER BY created_at DESC LIMIT 50",
  ).bind(artisanId).all();
  return c.json({ artisan, offerings: offerings.results });
 });

 const adminAuth=accountsAuth.requireAuth(),adminRole=accountsAuth.requireRole(["admin","super_admin"]),adminPermission=accountsAuth.requirePermission("admin:moderation:manage");
 app.get("/api/v1/admin/artisans",adminAuth,adminRole,adminPermission,validateInput(emptyInputSchema,"none"),async c=>c.json({items:await svc(c).listAllProfiles()}));
 app.patch("/api/v1/admin/artisans/:id/login-email",adminAuth,adminRole,adminPermission,validateInput(artisanLoginEmailSchema),async c=>{
  const id=artisanAccountIdParam(c),input=c.get("validatedInput") as z.infer<typeof artisanLoginEmailSchema>;
  const email=input.email.trim().toLowerCase();
  const existing=await c.env.DB.prepare("SELECT id FROM users WHERE LOWER(email)=? AND id<>? LIMIT 1").bind(email,id).first<{id:string}>();
  if(existing)throw new ConflictError("This email is already attached to another Amal account");
  try{
   const updated=await c.env.DB.prepare(`UPDATE users SET email=?,updated_at=?
    WHERE id=? AND status='active' AND firebase_uid IS NULL
      AND EXISTS(SELECT 1 FROM artisan_profiles WHERE user_id=?)`).bind(email,Date.now(),id,id).run();
   if(updated.meta.changes!==1)throw new ConflictError("Only an active, unlinked artisan directory account can receive a login email");
  }catch(error){
   if(error instanceof ConflictError)throw error;
   const message=error instanceof Error?error.message:String(error);
   if(/UNIQUE constraint failed/i.test(message))throw new ConflictError("This email is already attached to another Amal account");
   throw error;
  }
  return c.json({userId:id,email,requiresFirebaseVerification:true});
 });
 app.post("/api/v1/admin/artisans",adminAuth,adminRole,adminPermission,validateInput(adminArtisanCreateSchema),async c=>{
  const input=c.get("validatedInput") as z.infer<typeof adminArtisanCreateSchema>;
  const userId=ulid(),now=Date.now();
  await createAdminManagedArtisan(c.env.DB,{id:userId,displayName:input.displayName,commune:input.commune,addressText:input.addressText??null,bio:input.bio??null,yearsExperience:input.yearsExperience,email:input.email??null,passwordHash:input.password?await hashPassword(input.password,c.env.AUTH_PEPPER):null,now});
  if(input.initialOffering)await svc(c).createOffering(userId,input.initialOffering);
  return c.json({userId,approvalStatus:"pending"},201);
 });
 app.delete("/api/v1/admin/artisans/:id",adminAuth,adminRole,adminPermission,validateInput(emptyInputSchema,"none"),async c=>{
  const id=idParam(c);
  await svc(c).archiveProfile(id);
  return c.body(null,204);
 });
 app.get("/api/v1/admin/artisans/review-queue",adminAuth,adminRole,adminPermission,validateInput(emptyInputSchema,"none"),async c=>c.json({items:await svc(c).listPendingReviews()}));
 app.patch("/api/v1/admin/artisans/:id/review",adminAuth,adminRole,adminPermission,validateInput(artisanReviewSchema),async c=>{
  const input=c.get("validatedInput") as z.infer<typeof artisanReviewSchema>;
  return c.json(await svc(c).reviewProfile(idParam(c),c.get("auth").userId,input.decision,input.reason??null));
 });
 app.get("/api/v1/admin/artisans/:id/review-history",adminAuth,adminRole,adminPermission,validateInput(emptyInputSchema,"none"),async c=>c.json({history:await svc(c).listReviewHistory(idParam(c))}));
 const base="/api/v1/artisans/me", auth=accountsAuth.requireAuth(), role=accountsAuth.requireRole(["artisan"]), permission=accountsAuth.requirePermission("artisans:profile:manage");
 app.get(base,auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>c.json(await svc(c).getProfile(c.get("auth").userId)));
 app.patch(base,auth,role,permission,validateInput(artisanProfileUpdateSchema),async c=>c.json(await svc(c).updateProfile(c.get("auth").userId,c.get("validatedInput") as ArtisanProfileUpdateInput)));
 app.post(base+"/submit",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>c.json(await svc(c).submitForReview(c.get("auth").userId)));
 app.get(base+"/offerings",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>c.json({offerings:await svc(c).listOfferings(c.get("auth").userId)}));
 app.post(base+"/offerings",auth,role,permission,validateInput(artisanOfferingCreateSchema),async c=>c.json(await svc(c).createOffering(c.get("auth").userId,c.get("validatedInput") as ArtisanOfferingCreateInput),201));
 app.delete(base+"/offerings/:id",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{await svc(c).deactivateOffering(c.get("auth").userId,idParam(c));return c.body(null,204);});
 registerArtisanPortfolioRoutes(app);
 registerSubscribedArtisansRoutes(app);
}