export interface Env { DB: D1Database; APP_ENV: string; AMAL_AUTH_ORIGIN: string; CORS_ALLOWED_ORIGINS?: string }
export type User = { id: string; displayName: string; roles: string[] };
export type Variables = { user: User; requestId: string };
export type CommunityEnv = { Bindings: Env; Variables: Variables };
export type CommunityPostRow = { id: string; author_id: string; author_name: string; author_roles: string; kind: string; body: string; media_urls: string; status: string; created_at: number; updated_at: number; like_count: number; comment_count: number; liked: number };
export type CommentRow = { id: string; reply_to_id: string | null; author_id: string; author_name: string; body: string; created_at: number; status: string };
