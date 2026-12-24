import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, NotFoundError } from "@amal/errors";
import { ReelsService } from "../services/reels.service";

const repository = vi.hoisted(() => ({
  createDraft: vi.fn(),
  listOwnerLibrary: vi.fn(),
  getById: vi.fn(),
  getFeed: vi.fn(),
  getPublic: vi.fn(),
  like: vi.fn(),
  unlike: vi.fn(),
  recordView: vi.fn(),
  addComment: vi.fn(),
  listComments: vi.fn(),
  report: vi.fn(),
  listPendingReview: vi.fn(),
  listOpenReports: vi.fn(),
  reviewReport: vi.fn(),
  listModerationAudit: vi.fn(),
  follow: vi.fn(),
  unfollow: vi.fn(),
  transitionPublication: vi.fn(),
}));

vi.mock("../repositories/reels.repository", () => ({
  ReelsRepository: class {
    constructor() { Object.assign(this, repository); }
  },
}));

describe("ReelsService", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    repository.createDraft.mockResolvedValue("reel-id");
    repository.listOwnerLibrary.mockResolvedValue([{ id: "reel-id" }]);
    repository.getById.mockResolvedValue({ id: "reel-id" });
    repository.getFeed.mockResolvedValue([{ id: "reel-id" }]);
    repository.getPublic.mockResolvedValue({ id: "reel-id" });
    repository.like.mockResolvedValue(true);
    repository.unlike.mockResolvedValue(true);
    repository.recordView.mockResolvedValue(true);
    repository.addComment.mockResolvedValue("comment-id");
    repository.listComments.mockResolvedValue([{ id: "comment-id" }]);
    repository.report.mockResolvedValue("report-id");
    repository.listPendingReview.mockResolvedValue([{ id: "pending-id" }]);
    repository.listOpenReports.mockResolvedValue([{ id: "report-id" }]);
    repository.reviewReport.mockResolvedValue(true);
    repository.listModerationAudit.mockResolvedValue([{ id: "audit-id" }]);
    repository.follow.mockResolvedValue(true);
    repository.unfollow.mockResolvedValue(true);
    repository.transitionPublication.mockResolvedValue(true);
  });

  it("validates the publishing policy before creating the repository", () => {
    expect(() => new ReelsService({} as D1Database, { freeActiveReelsPerArtisan: -1 }))
      .toThrow(RangeError);
  });

  it("delegates draft, library, feed and public reads", async () => {
    const service = new ReelsService({} as D1Database);
    const draft = { publisherType: "admin" as const, publisherId: "owner", createdBy: "owner", mediaAssetId: "asset", isFree: true };
    await expect(service.createDraft(draft)).resolves.toEqual({ id: "reel-id" });
    await expect(service.listOwnerLibrary("admin", "owner")).resolves.toEqual([{ id: "reel-id" }]);
    await expect(service.getById("reel-id")).resolves.toEqual({ id: "reel-id" });
    await expect(service.getFeed(undefined, 8)).resolves.toEqual([{ id: "reel-id" }]);
    await expect(service.getPublic("reel-id")).resolves.toEqual({ id: "reel-id" });
    expect(repository.createDraft).toHaveBeenCalledWith(draft);
    expect(repository.getFeed).toHaveBeenCalledWith(undefined, 8);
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

  it("validates publication transitions and reports failed state changes", async () => {
    const service = new ReelsService({} as D1Database);
    await expect(service.transitionPublication("reel", "draft", "published"))
      .rejects.toBeInstanceOf(ConflictError);

    repository.transitionPublication.mockResolvedValueOnce(false);
    await expect(service.transitionPublication("reel", "draft", "processing"))
      .rejects.toBeInstanceOf(NotFoundError);

    repository.transitionPublication.mockResolvedValueOnce(false);
    await expect(service.transitionPublication("reel", "pending_review", "published"))
      .rejects.toBeInstanceOf(ConflictError);

    repository.transitionPublication.mockResolvedValueOnce(true);
    await expect(service.transitionPublication("reel", "pending_review", "published"))
      .resolves.toBeUndefined();
    expect(repository.transitionPublication).toHaveBeenLastCalledWith("reel", "pending_review", "published", 1);
  });
});
