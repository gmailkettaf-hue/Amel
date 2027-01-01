import { describe, expect, it } from "vitest";
import { reelDraftSchema, reelReportReviewSchema } from "@amal/schemas";
import {
  canPublishArtisanReel,
  canTransitionPublicationState,
  DEFAULT_REELS_PUBLISHING_POLICY,
  getAlgeriaDayStart,
  isPubliclyDistributable,
  remainsInOwnerLibrary,
  REEL_PUBLICATION_STATES,
} from "../services/reels-policy.service";

describe("Reels publication lifecycle policy", () => {
  it("does not let the client choose whether a Reel is free", () => {
    expect(reelDraftSchema.safeParse({ mediaAssetId: "asset-1", isFree: false }).success).toBe(false);
    expect(reelDraftSchema.safeParse({ mediaAssetId: "asset-1" }).success).toBe(true);
  });
  it("validates report moderation decisions and rejects arbitrary states", () => {
    expect(reelReportReviewSchema.safeParse({ status: "reviewing" }).success).toBe(true);
    expect(reelReportReviewSchema.safeParse({ status: "resolved", note: "Reviewed" }).success).toBe(true);
    expect(reelReportReviewSchema.safeParse({ status: "pending" }).success).toBe(false);
    expect(reelReportReviewSchema.safeParse({ status: "deleted" }).success).toBe(false);
  });

  it("allows only the declared publication transitions", () => {
    const allowed: Array<[typeof REEL_PUBLICATION_STATES[number], typeof REEL_PUBLICATION_STATES[number]]> = [
      ["draft", "processing"],
      ["draft", "published"],
      ["processing", "pending_review"],
      ["processing", "rejected"],
      ["pending_review", "published"],
      ["pending_review", "rejected"],
      ["rejected", "draft"],
      ["draft", "deleted"],
      ["processing", "deleted"],
      ["pending_review", "deleted"],
      ["published", "deleted"],
      ["rejected", "deleted"],
    ];

    for (const [current, next] of allowed) {
      expect(canTransitionPublicationState(current, next)).toBe(true);
    }

    for (const current of REEL_PUBLICATION_STATES) {
      for (const next of REEL_PUBLICATION_STATES) {
        if (!allowed.some(([from, to]) => from === current && to === next)) {
          expect(canTransitionPublicationState(current, next)).toBe(false);
        }
      }
    }
  });

  it("allows one artisan Reel publication per Algeria calendar day", () => {
    expect(DEFAULT_REELS_PUBLISHING_POLICY.artisanReelsPerDay).toBe(1);
    expect(canPublishArtisanReel(0)).toBe(true);
    expect(canPublishArtisanReel(1)).toBe(false);
    expect(canPublishArtisanReel(1, { artisanReelsPerDay: 2 })).toBe(true);
    expect(canPublishArtisanReel(2, { artisanReelsPerDay: 2 })).toBe(false);
    expect(canPublishArtisanReel(0, { artisanReelsPerDay: 0 })).toBe(false);
  });

  it("calculates the Algeria calendar day boundary in UTC+1", () => {
    const justAfterMidnightAlgeria = Date.UTC(2027, 0, 1, 0, 30);
    expect(getAlgeriaDayStart(justAfterMidnightAlgeria)).toBe(Date.UTC(2026, 11, 31, 23));
    expect(getAlgeriaDayStart(Date.UTC(2027, 0, 1, 22))).toBe(Date.UTC(2026, 11, 31, 23));
    expect(() => getAlgeriaDayStart(-1)).toThrow(RangeError);
  });

  it("rejects invalid daily counts and policy values", () => {
    expect(() => canPublishArtisanReel(-1)).toThrow(RangeError);
    expect(() => canPublishArtisanReel(0.5)).toThrow(RangeError);
    expect(() => canPublishArtisanReel(0, { artisanReelsPerDay: -1 })).toThrow(RangeError);
    expect(() => canPublishArtisanReel(0, { artisanReelsPerDay: 1.5 })).toThrow(RangeError);
  });

  it("distributes only published Reels whose distribution is active", () => {
    expect(isPubliclyDistributable("published", "active")).toBe(true);
    expect(isPubliclyDistributable("published", "paused")).toBe(false);
    expect(isPubliclyDistributable("published", "expired")).toBe(false);
    expect(isPubliclyDistributable("pending_review", "active")).toBe(false);
  });

  it("keeps every non-deleted Reel in the owner library regardless of distribution", () => {
    expect(remainsInOwnerLibrary("published")).toBe(true);
    expect(remainsInOwnerLibrary("draft")).toBe(true);
    expect(remainsInOwnerLibrary("rejected")).toBe(true);
    expect(remainsInOwnerLibrary("deleted")).toBe(false);
  });
});
