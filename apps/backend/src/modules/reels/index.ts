export {
  REEL_DISTRIBUTION_STATES,
  REEL_PUBLICATION_STATES,
  DEFAULT_REELS_PUBLISHING_POLICY,
  canPublishArtisanReel,
  getAlgeriaDayStart,
  canTransitionPublicationState,
  isPubliclyDistributable,
  remainsInOwnerLibrary,
} from "./services/reels-policy.service";

export type {
  ReelDistributionState,
  ReelPublicationState,
  ReelsPublishingPolicy,
} from "./services/reels-policy.service";

export { ReelsService } from "./services/reels.service";
export { ReelsRepository } from "./repositories/reels.repository";
export type { ReelRow, ReelPublisherType, CreateReelRecord } from "./repositories/reels.repository";

export { registerReelsRoutes } from "./reels.routes";
export { registerR2ReelsRoutes } from "./r2.routes";


export async function getReelsMetrics(db: D1Database) {
  return db.prepare(`
    SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN publication_state='published' AND is_active=1 THEN 1 ELSE 0 END),0) AS published,
      COALESCE(SUM(CASE WHEN publication_state='pending_review' THEN 1 ELSE 0 END),0) AS pending,
      (SELECT COALESCE(SUM(watched_seconds),0) FROM reel_watch_sessions) AS watched_seconds,
      (SELECT COALESCE(SUM(completed),0) FROM reel_watch_sessions) AS completed_views,
      (SELECT COALESCE(SUM(replay_count),0) FROM reel_watch_sessions) AS replays
    FROM reels
  `).first<{total:number;published:number;pending:number;watched_seconds:number;completed_views:number;replays:number}>();
}

export { registerR2ReelManagementRoutes } from "./r2.management.routes";
