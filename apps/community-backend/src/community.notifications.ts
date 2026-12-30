import { ulid } from "ulid";
export async function notify(db: D1Database, recipient: string, actor: string, type: string, postId: string, commentId: string | null, message: string) {
 if (recipient === actor) return;
 await db.prepare("INSERT INTO community_notifications(id,user_id,actor_id,type,post_id,comment_id,message,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(ulid(), recipient, actor, type, postId, commentId, message, Date.now()).run();
}
