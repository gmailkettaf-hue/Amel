import { Hono, type Context } from "hono";
import { ValidationError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { ArtisansService } from "./services/artisans.service";
import { artisanOfferingCreateSchema, artisanProfileUpdateSchema, type ArtisanOfferingCreateInput, type ArtisanProfileUpdateInput } from "./schema";
function svc(c:Context<AppEnv>){return new ArtisansService(c.env.DB);}
function idParam(c:Context<AppEnv>){const id=c.req.param("id")??"";if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))throw new ValidationError([{field:"id",code:"invalid_format"}]);return id;}
export function registerArtisanRoutes(app:Hono<AppEnv>){
 const base="/api/v1/artisans/me", auth=accountsAuth.requireAuth(), role=accountsAuth.requireRole(["artisan"]), permission=accountsAuth.requirePermission("artisans:profile:manage");
 app.get(base,auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>c.json(await svc(c).getProfile(c.get("auth").userId)));
 app.patch(base,auth,role,permission,validateInput(artisanProfileUpdateSchema),async c=>c.json(await svc(c).updateProfile(c.get("auth").userId,c.get("validatedInput") as ArtisanProfileUpdateInput)));
 app.get(base+"/offerings",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>c.json({offerings:await svc(c).listOfferings(c.get("auth").userId)}));
 app.post(base+"/offerings",auth,role,permission,validateInput(artisanOfferingCreateSchema),async c=>c.json(await svc(c).createOffering(c.get("auth").userId,c.get("validatedInput") as ArtisanOfferingCreateInput),201));
 app.delete(base+"/offerings/:id",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{await svc(c).deactivateOffering(c.get("auth").userId,idParam(c));return c.body(null,204);});
}