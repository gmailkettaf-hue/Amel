import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, NotFoundError } from "@amal/errors";
import { ReelsRepository } from "../repositories/reels.repository";
import { ReelsService } from "../services/reels.service";
import { getAlgeriaDayStart } from "../services/reels-policy.service";

describe("ReelsService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(ReelsRepository.prototype, "createDraft").mockResolvedValue("reel-id");
    vi.spyOn(ReelsRepository.prototype, "listOwnerLibrary").mockResolvedValue([{ reel_id: "reel-id", published_at: 1 }] as never);
    vi.spyOn(ReelsRepository.prototype, "getById").mockResolvedValue({ id: "reel-id" } as never);
    vi.spyOn(ReelsRepository.prototype, "getFeed").mockResolvedValue([{ id: "reel-id" }] as never);
    vi.spyOn(ReelsRepository.prototype, "getPublic").mockResolvedValue({ id: "reel-id" } as never);
    vi.spyOn(ReelsRepository.prototype, "like").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "unlike").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "recordView").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "addComment").mockResolvedValue("comment-id");
    vi.spyOn(ReelsRepository.prototype, "listComments").mockResolvedValue([{ id: "comment-id" }]);
    vi.spyOn(ReelsRepository.prototype, "report").mockResolvedValue("report-id");
    vi.spyOn(ReelsRepository.prototype, "listPendingReview").mockResolvedValue([{ id: "pending-id" }]);
    vi.spyOn(ReelsRepository.prototype, "listOpenReports").mockResolvedValue([{ id: "report-id" }]);
    vi.spyOn(ReelsRepository.prototype, "reviewReport").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "listModerationAudit").mockResolvedValue([{ id: "audit-id" }]);
    vi.spyOn(ReelsRepository.prototype, "follow").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "unfollow").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "transitionPublication").mockResolvedValue(true);
    vi.spyOn(ReelsRepository.prototype, "submitDraftForReview").mockResolvedValue(true);
  });

  it("validates the publishing policy before creating the repository", () => {
    expect(() => new ReelsService({} as D1Database, { artisanReelsPerDay: -1 }))
      .toThrow(RangeError);
  });

  it("delegates draft, library, feed and public reads", async () => {
    const service = new ReelsService({} as D1Database);
    const draft = { publisherType: "admin" as const, publisherId: "owner", createdBy: "owner", mediaAssetId: "asset", isFree: true };
    await expect(service.createDraft(draft)).resolves.toEqual({ id: "reel-id" });
    await expect(service.listOwnerLibrary("admin", "owner")).resolves.toEqual([{ reel_id: "reel-id", published_at: 1 }]);
    await expect(service.getById("reel-id")).resolves.toEqual({ id: "reel-id" });
    await expect(service.getFeed(undefined, 8)).resolves.toEqual([{ id: "reel-id" }]);
    await expect(service.getPublic("reel-id")).resolves.toEqual({ id: "reel-id" });
    expect(ReelsRepository.prototype.createDraft).toHaveBeenCalledWith(draft);
    expect(ReelsRepository.prototype.getFeed).toHaveBeenCalledWith(undefined, 8);
  });

  it("delegates engagement, comments, reports, moderation and follows", async () => {
    const service = new ReelsService({} as D1Database);
    await expect(service.like("reel", "user")).resolves.toBe(true);
    await expect(service.unlike("reel", "user")).resolves.toBe(true);
    await expect(service.recordView("reel", "user")).resolves.toBe(true);
    await expect(service.addComment("reel", "user", "hello")).resolves.toBe("comment-id");
    await expect(service.listComments("reel", 10)).resolves.toEqual([{ id: "comment-id" }]);
    await expect(service.report("reel", "user", "spam", "details")).resolves.toBe("report-id");
    await expect(service.listPendingReview(20)).resolves.toEqual([{ id: "pending-id" }]);
    await expect(service.listOpenReports(20)).resolves.toEqual([{ id: "report-id" }]);
    await expect(service.reviewReport("report", "admin", "resolved", "done")).resolves.toBe(true);
    await expect(service.listModerationAudit(20)).resolves.toEqual([{ id: "audit-id" }]);
    await expect(service.follow("user", "artisan", "publisher")).resolves.toBe(true);
    await expect(service.unfollow("user", "artisan", "publisher")).resolves.toBe(true);
  });

  it("delegates draft submission to the atomic repository operation", async () => {
    const service = new ReelsService({} as D1Database);
    await expect(service.submitDraftForReview("reel-id")).resolves.toBeUndefined();
    expect(ReelsRepository.prototype.submitDraftForReview).toHaveBeenCalledWith("reel-id");

    vi.mocked(ReelsRepository.prototype.submitDraftForReview).mockResolvedValueOnce(false);
    await expect(service.submitDraftForReview("reel-id")).rejects.toBeInstanceOf(ConflictError);
  });

  it("validates publication transitions and reports failed state changes", async () => {
    const service = new ReelsService({} as D1Database);
    await expect(service.transitionPublication("reel", "draft", "published"))
      .resolves.toBeUndefined();

    vi.mocked(ReelsRepository.prototype.transitionPublication).mockResolvedValueOnce(false);
    await expect(service.transitionPublication("reel", "draft", "processing"))
      .rejects.toBeInstanceOf(NotFoundError);

    vi.mocked(ReelsRepository.prototype.transitionPublication).mockResolvedValueOnce(false);
    await expect(service.transitionPublication("reel", "pending_review", "published"))
      .rejects.toBeInstanceOf(ConflictError);

    vi.mocked(ReelsRepository.prototype.transitionPublication).mockResolvedValueOnce(true);
    await expect(service.transitionPublication("reel", "pending_review", "published"))
      .resolves.toBeUndefined();
    expect(ReelsRepository.prototype.transitionPublication).toHaveBeenLastCalledWith(
      "reel", "pending_review", "published", 1, getAlgeriaDayStart(expect.anything as never), expect.any(Number), undefined,
    );
  });
});
