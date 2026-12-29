import { ArtisansRepository } from "./repositories/artisans.repository";
export { registerArtisanRoutes } from "./artisans.routes";
export { ArtisansService } from "./services/artisans.service";
export async function getArtisanProfile(db:D1Database,userId:string){return new ArtisansRepository(db).getProfile(userId);}
export async function listArtisanOfferings(db:D1Database,userId:string){return new ArtisansRepository(db).listOfferings(userId);}
export async function getArtisanPublicIdentity(db:D1Database,userId:string){const p=await new ArtisansRepository(db).getProfile(userId);return p&&p.approval_status==="approved"&&!p.is_showcase?{displayName:p.display_name,commune:p.commune}:null;}
export async function getArtisanPublicIdentities(db:D1Database,userIds:string[]){return new ArtisansRepository(db).listPublicIdentities(userIds);}
