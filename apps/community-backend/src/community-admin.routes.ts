import { Hono } from "hono";
import { z } from "zod";
import type { CommunityEnv } from "./community.types";
import { isAdmin } from "./community.auth";
export function registerCommunityAdminRoutes(app: Hono<CommunityEnv>) {
app.get("/api/v1/community/admin/reports",async c=>{if(!isAdmin(c.get("user").roles))return c.json({message:"هذه المساحة للإدارة فقط."},403);
  const r=await c.env.DB.prepare("SELECT r.id,r.post_id,r.reporter_id,r.reason,r.status,r.created_at,p.body AS post_body,p.author_name FROM community_reports r JOIN community_posts p ON p.id=r.post_id WHERE r.status='open' ORDER BY r.created_at LIMIT 100").all();
  return c.json({items:r.results});
  });
app.patch("/api/v1/community/admin/reports/:id",async c=>{if(!isAdmin(c.get("user").roles))return c.json({message:"هذه المساحة للإدارة فقط."},403);
  const input=z.object({status:z.enum(["resolved","dismissed"])}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({message:"الحالة غير صالحة."},400);
  await c.env.DB.prepare("UPDATE community_reports SET status=? WHERE id=? AND status='open'").bind(input.data.status,c.req.param("id")).run();
  return c.body(null,204);
  });
app.patch("/api/v1/community/admin/posts/:id",async c=>{if(!isAdmin(c.get("user").roles))return c.json({message:"هذه المساحة للإدارة فقط."},403);
  const input=z.object({status:z.enum(["published","hidden","deleted"])}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({message:"الحالة غير صالحة."},400);
  await c.env.DB.prepare("UPDATE community_posts SET status=?,updated_at=? WHERE id=?").bind(input.data.status,Date.now(),c.req.param("id")).run();
  return c.body(null,204);
  });
app.patch("/api/v1/community/admin/comments/:id",async c=>{if(!isAdmin(c.get("user").roles))return c.json({message:"هذه المساحة للإدارة فقط."},403);
  const input=z.object({status:z.enum(["published","hidden","deleted"])}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({message:"الحالة غير صالحة."},400);
  await c.env.DB.prepare("UPDATE community_comments SET status=? WHERE id=?").bind(input.data.status,c.req.param("id")).run();
  return c.body(null,204);
  });


}
