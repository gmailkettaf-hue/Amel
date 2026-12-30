import { Hono, type Context, type Next } from "hono";

import { cors } from "hono/cors";

import { z } from "zod";

import { ulid } from "ulid";

import { normalizeRequestId } from "./request-id";

interface Env { DB:D1Database;
   APP_ENV:string;
   AMAL_AUTH_ORIGIN:string;
   CORS_ALLOWED_ORIGINS?:string }
type User={id:string;
  displayName:string;
  roles:string[]};

type Variables={user:User;
  requestId:string};

type CommunityEnv={Bindings:Env;
  Variables:Variables};

type AccountView={id:string;
  displayName:string;
  status:string;
  roles:string[]};

type CommunityPostRow={id:string;
  author_id:string;
  author_name:string;
  author_roles:string;
  kind:string;
  body:string;
  media_urls:string;
  status:string;
  created_at:number;
  updated_at:number;
  like_count:number;
  comment_count:number;
  liked:number};

type CommentRow={id:string;
  reply_to_id:string|null;
  author_id:string;
  author_name:string;
  body:string;
  created_at:number;
  status:string};

const isAdmin=(roles:string[])=>roles.some(r=>["admin","super_admin"].includes(r));

async function notify(db:D1Database,recipient:string,actor:string,type:string,postId:string,commentId:string|null,message:string){if(recipient===actor)return;
  await db.prepare("INSERT INTO community_notifications(id,user_id,actor_id,type,post_id,comment_id,message,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(ulid(),recipient,actor,type,postId,commentId,message,Date.now()).run();
  }
const app=new Hono<CommunityEnv>();

app.use("*",async(c,next)=>{const requestId=normalizeRequestId(c.req.header("X-Request-Id"));
  c.set("requestId",requestId);
  c.header("X-Request-Id",requestId);
  await next();
  });

app.use("*",cors({origin:(origin: string,c:Context<CommunityEnv>)=>{const allowed=(c.env.CORS_ALLOWED_ORIGINS||"https://amal-core.pages.dev,https://amal-community.pages.dev").split(",").map((x: string)=>x.trim());
  return allowed.includes(origin)?origin:undefined;
  },allowMethods:["GET","POST","PATCH","DELETE","OPTIONS"],allowHeaders:["Content-Type","Authorization","X-Request-Id"],exposeHeaders:["X-Request-Id"],maxAge:86400}));

app.use("*",async(c,next)=>{c.header("X-Content-Type-Options","nosniff");
  c.header("Referrer-Policy","strict-origin-when-cross-origin");
  await next();
  });

app.get("/health",c=>c.json({ok:true,service:"amal-community-backend"}));

async function auth(c:Context<CommunityEnv>,next:Next){const token=c.req.header("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!token)return c.json({message:"تسجيل الدخول مطلوب."},401);
  try{const r=await fetch(c.env.AMAL_AUTH_ORIGIN+"/api/v1/accounts/me",{headers:{Authorization:"Bearer "+token,Accept:"application/json","X-Request-Id":c.get("requestId")}});
  if(!r.ok)return c.json({message:"الجلسة غير صالحة. سجّل الدخول مجدداً."},401);
  const a=await r.json() as AccountView;
  if(a.status!=="active"||!Array.isArray(a.roles)||!a.roles.length)return c.json({message:"الحساب غير نشط أو بلا صلاحية."},403);
  c.set("user",{id:a.id,displayName:a.displayName,roles:a.roles});
  await next();
  }catch{return c.json({message:"تعذر التحقق من حساب Amal حالياً."},503);
  }}
const postSchema=z.object({body:z.string().trim().min(1).max(5000),kind:z.enum(["post","question","service","advice","showcase"]).default("post"),mediaUrls:z.array(z.string().url().max(2048).refine(value=>value.startsWith("https://"))).max(4).default([])}).strict();

const reportSchema=z.object({reason:z.string().trim().min(3).max(300)}).strict();

app.use("/api/v1/community/*",auth);

app.get("/api/v1/community/feed",async c=>{const requestedLimit=Number(c.req.query("limit")||15);
  const limit=Number.isFinite(requestedLimit)?Math.min(30,Math.max(1,requestedLimit)):15;
  const requestedKind=c.req.query("kind");
  const kind=requestedKind&&["post","question","service","advice","showcase"].includes(requestedKind)?requestedKind:null;
  const cursor=c.req.query("cursor");
  let rows:CommunityPostRow[];
  if(cursor){let decoded="";
  try{decoded=atob(cursor);
  }catch{return c.json({message:"مؤشر التصفح غير صالح."},400);
  }const [time,id]=decoded.split("|");
  if(!/^\d+$/.test(time||"")||!id)return c.json({message:"مؤشر التصفح غير صالح."},400);
  rows=(await c.env.DB.prepare("SELECT p.*, (SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id) like_count,(SELECT COUNT(*) FROM community_comments cm WHERE cm.post_id=p.id AND cm.status='published') comment_count,EXISTS(SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.user_id=?) liked FROM community_posts p WHERE p.status='published' AND (p.created_at < ? OR (p.created_at=? AND p.id<?)) "+(kind?"AND p.kind=? ":"")+"ORDER BY p.created_at DESC,p.id DESC LIMIT ?").bind(c.get("user").id,Number(time),Number(time),id,...(kind?[kind]:[]),limit+1).all<CommunityPostRow>()).results;
  }else{rows=(await c.env.DB.prepare("SELECT p.*, (SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id) like_count,(SELECT COUNT(*) FROM community_comments cm WHERE cm.post_id=p.id AND cm.status='published') comment_count,EXISTS(SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.user_id=?) liked FROM community_posts p WHERE p.status='published' "+(kind?"AND p.kind=? ":"")+"ORDER BY p.created_at DESC,p.id DESC LIMIT ?").bind(c.get("user").id,...(kind?[kind]:[]),limit+1).all<CommunityPostRow>()).results;
  }const more=rows.length>limit;
  if(more)rows=rows.slice(0,limit);
  const items=rows.map(p=>({...p,author_roles:JSON.parse(p.author_roles),media_urls:JSON.parse(p.media_urls),liked:Boolean(p.liked)}));
  const last=rows.at(-1);
  return c.json({items,nextCursor:more&&last?btoa(last.created_at+"|"+last.id):null});
  });

app.post("/api/v1/community/posts",async c=>{const input=postSchema.safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({message:"بيانات المنشور غير صالحة."},400);
  const u=c.get("user");
  const now=Date.now();
  const id=ulid();
  await c.env.DB.prepare("INSERT INTO community_posts(id,author_id,author_name,author_roles,kind,body,media_urls,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,u.id,u.displayName,JSON.stringify(u.roles),input.data.kind,input.data.body,JSON.stringify(input.data.mediaUrls),now,now).run();
  return c.json({id,createdAt:now},201);
  });

app.post("/api/v1/community/posts/:id/like",async c=>{const id=c.req.param("id");
  const exists=await c.env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(id).first();
  if(!exists)return c.json({message:"المنشور غير موجود."},404);
  const user=c.get("user").id;
  const current=await c.env.DB.prepare("SELECT 1 AS yes FROM community_reactions WHERE post_id=? AND user_id=?").bind(id,user).first();
  if(current)await c.env.DB.prepare("DELETE FROM community_reactions WHERE post_id=? AND user_id=?").bind(id,user).run();
  else {await c.env.DB.prepare("INSERT INTO community_reactions(post_id,user_id,created_at) VALUES(?,?,?)").bind(id,user,Date.now()).run();
  const owner=await c.env.DB.prepare("SELECT author_id FROM community_posts WHERE id=?").bind(id).first<{author_id:string}>();
  if(owner)await notify(c.env.DB,owner.author_id,user,"like",id,null,"أعجب بمنشورك.");
  }const count=await c.env.DB.prepare("SELECT COUNT(*) AS n FROM community_reactions WHERE post_id=?").bind(id).first<{n:number}>();
  return c.json({liked:!current,likeCount:count?.n??0});
  });

app.get("/api/v1/community/posts/:id/comments",async c=>{const post=await c.env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(c.req.param("id")).first();
  if(!post)return c.json({message:"المنشور غير موجود."},404);
  const r=await c.env.DB.prepare("SELECT id,reply_to_id,author_id,author_name,body,created_at FROM community_comments WHERE post_id=? AND status='published' ORDER BY created_at,id LIMIT 150").bind(c.req.param("id")).all<CommentRow>();
  return c.json({items:r.results});
  });

app.post("/api/v1/community/posts/:id/comments",async c=>{const post=await c.env.DB.prepare("SELECT id,author_id FROM community_posts WHERE id=? AND status='published'").bind(c.req.param("id")).first<{id:string;
  author_id:string}>();
  if(!post)return c.json({message:"المنشور غير موجود."},404);
  const input=z.object({body:z.string().trim().min(1).max(1500),replyToId:z.string().max(64).optional()}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({message:"التعليق غير صالح."},400);
  const u=c.get("user");
  const id=ulid();
  let recipient=post.author_id;
  if(input.data.replyToId){const parent=await c.env.DB.prepare("SELECT id,author_id FROM community_comments WHERE id=? AND post_id=? AND status='published'").bind(input.data.replyToId,post.id).first<{id:string;
  author_id:string}>();
  if(!parent)return c.json({message:"التعليق الأصلي غير موجود."},404);
  recipient=parent.author_id;
  }await c.env.DB.prepare("INSERT INTO community_comments(id,post_id,author_id,author_name,body,created_at,reply_to_id) VALUES(?,?,?,?,?,?,?)").bind(id,post.id,u.id,u.displayName,input.data.body,Date.now(),input.data.replyToId||null).run();
  await notify(c.env.DB,recipient,u.id,input.data.replyToId?"reply":"comment",post.id,id,input.data.replyToId?"ردّ على تعليقك.":"علّق على منشورك.");
  return c.json({id},201);
  });

app.post("/api/v1/community/posts/:id/reports",async c=>{const p=await c.env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(c.req.param("id")).first();
  if(!p)return c.json({message:"المنشور غير موجود."},404);
  const input=reportSchema.safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({message:"سبب البلاغ غير صالح."},400);
  try{await c.env.DB.prepare("INSERT INTO community_reports(id,post_id,reporter_id,reason,created_at) VALUES(?,?,?,?,?)").bind(ulid(),c.req.param("id"),c.get("user").id,input.data.reason,Date.now()).run();
  }catch{return c.json({message:"سبق أن أبلغت عن هذا المنشور."},409);
  }return c.body(null,204);
  });

app.delete("/api/v1/community/posts/:id",async c=>{const u=c.get("user");
  const post=await c.env.DB.prepare("SELECT author_id FROM community_posts WHERE id=?").bind(c.req.param("id")).first<{author_id:string}>();
  if(!post)return c.json({message:"المنشور غير موجود."},404);
  if(post.author_id!==u.id&&!u.roles.some(r=>["admin","super_admin"].includes(r)))return c.json({message:"لا تملك صلاحية حذف هذا المنشور."},403);
  await c.env.DB.prepare("UPDATE community_posts SET status='deleted',updated_at=? WHERE id=?").bind(Date.now(),c.req.param("id")).run();
  return c.body(null,204);
  });

app.get("/api/v1/community/notifications",async c=>{const u=c.get("user");
  const r=await c.env.DB.prepare("SELECT id,type,post_id,comment_id,message,created_at,read_at FROM community_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 40").bind(u.id).all();
  const unread=await c.env.DB.prepare("SELECT COUNT(*) AS n FROM community_notifications WHERE user_id=? AND read_at IS NULL").bind(u.id).first<{n:number}>();
  return c.json({items:r.results,unread:unread?.n??0});
  });

app.patch("/api/v1/community/notifications/:id/read",async c=>{await c.env.DB.prepare("UPDATE community_notifications SET read_at=? WHERE id=? AND user_id=?").bind(Date.now(),c.req.param("id"),c.get("user").id).run();
  return c.body(null,204);
  });

app.post("/api/v1/community/notifications/read-all",async c=>{await c.env.DB.prepare("UPDATE community_notifications SET read_at=? WHERE user_id=? AND read_at IS NULL").bind(Date.now(),c.get("user").id).run();
  return c.body(null,204);
  });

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


export default app;

