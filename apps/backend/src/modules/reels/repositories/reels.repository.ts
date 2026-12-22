import { ulid } from "ulid";

export type ReelPublisherType = "artisan" | "admin";
export type ReelPublicationState = "draft" | "processing" | "pending_review" | "published" | "rejected" | "deleted";
export type ReelDistributionState = "active" | "paused" | "expired" | "suspended";

export interface ReelRow {
  id: string;
  publisher_type: ReelPublisherType;
  publisher_id: string;
  created_by: string;
  media_asset_id: string;
  caption: string | null;
  publication_state: ReelPublicationState;
  distribution_state: ReelDistributionState;
  is_free: number;
  is_active: number;
  distribution_started_at: number | null;
  distribution_ends_at: number | null;
  published_at: number | null;
  deleted_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface CreateReelRecord {
  publisherType: ReelPublisherType;
  publisherId: string;
  createdBy: string;
  mediaAssetId: string;
  caption?: string | null;
  isFree: boolean;
}

export class ReelsRepository {
  constructor(private readonly db: D1Database) {}

  async createDraft(input: CreateReelRecord, freeActiveLimit: number, now = Date.now()): Promise<string | null> {
    const id = ulid();
    const base = `INSERT INTO reels (
      id, publisher_type, publisher_id, created_by, media_asset_id, caption,
      publication_state, distribution_state, is_free, is_active, created_at, updated_at
    )`;
    const values = [
      id, input.publisherType, input.publisherId, input.createdBy,
      input.mediaAssetId, input.caption ?? null, Number(input.isFree), now, now,
    ] as const;
    const statement = input.publisherType === "artisan" && input.isFree
      ? this.db.prepare(`${base}
          SELECT ?, ?, ?, ?, ?, ?, 'draft', 'paused', ?, 1, ?, ?
          WHERE (SELECT COUNT(*) FROM reels
            WHERE publisher_type = 'artisan' AND publisher_id = ?
              AND is_free = 1 AND is_active = 1) < ?`)
          .bind(...values, input.publisherId, freeActiveLimit)
      : this.db.prepare(`${base}
          VALUES (?, ?, ?, ?, ?, ?, 'draft', 'paused', ?, 1, ?, ?)`)
          .bind(...values);
    const result = await statement.run();
    return result.meta.changes === 1 ? id : null;
  }

  getById(id: string): Promise<ReelRow | null> {
    return this.db.prepare("SELECT * FROM reels WHERE id = ? LIMIT 1")
      .bind(id).first<ReelRow>();
  }

  async listOwnerLibrary(publisherType: ReelPublisherType, publisherId: string): Promise<ReelRow[]> {
    const result = await this.db.prepare(
      "SELECT * FROM reels WHERE publisher_type = ? AND publisher_id = ? ORDER BY created_at DESC LIMIT 100",
    ).bind(publisherType, publisherId).all<ReelRow>();
    return result.results;
  }

  async transitionPublication(
    id: string,
    current: ReelPublicationState,
    next: ReelPublicationState,
    now = Date.now(),
  ): Promise<boolean> {
    const deleted = next === "deleted";
    const result = await this.db.prepare(
      `UPDATE reels
       SET publication_state = ?, is_active = CASE WHEN ? = 1 THEN 0 ELSE is_active END,
           deleted_at = CASE WHEN ? = 1 THEN ? ELSE deleted_at END,
           published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END,
           distribution_state = CASE WHEN ? = 'published' THEN 'active' ELSE distribution_state END,
           updated_at = ?
       WHERE id = ? AND publication_state = ? AND is_active = 1`,
    ).bind(next, Number(deleted), Number(deleted), now, next, now, next, now, id, current).run();
    return result.meta.changes === 1;
  }

  async updateDistribution(
    id: string,
    distribution: ReelDistributionState,
    startsAt: number | null,
    endsAt: number | null,
    now = Date.now(),
  ): Promise<boolean> {
    const result = await this.db.prepare(
      `UPDATE reels SET distribution_state = ?, distribution_started_at = ?,
       distribution_ends_at = ?, updated_at = ?
       WHERE id = ? AND publication_state = 'published' AND is_active = 1`,
    ).bind(distribution, startsAt, endsAt, now, id).run();
    return result.meta.changes === 1;
  }
}
