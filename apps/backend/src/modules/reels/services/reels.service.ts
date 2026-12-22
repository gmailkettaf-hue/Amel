import { ConflictError, NotFoundError } from "@amal/errors";
import {
  canTransitionPublicationState,
  DEFAULT_REELS_PUBLISHING_POLICY,
  type ReelPublicationState,
  type ReelsPublishingPolicy,
} from "./reels-policy.service";
import { ReelsRepository, type CreateReelRecord, type ReelPublisherType } from "../repositories/reels.repository";

export class ReelsService {
  private readonly repository: ReelsRepository;

  constructor(db: D1Database, private readonly policy: Readonly<ReelsPublishingPolicy> = DEFAULT_REELS_PUBLISHING_POLICY) {
    this.repository = new ReelsRepository(db);
  }

  async createDraft(input: CreateReelRecord): Promise<{ id: string }> {
    if (input.publisherType === "artisan" && input.isFree && this.policy.freeActiveReelsPerArtisan === 0) {
      throw new ConflictError("The current Reels publishing policy does not allow free publishing");
    }
    try {
      return { id: await this.repository.createDraft(input) };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/idx_reels_one_active_free_per_artisan|UNIQUE constraint failed: reels.publisher_id/i.test(message)) {
        throw new ConflictError("The artisan already has an active free Reel");
      }
      throw error;
    }
  }

  listOwnerLibrary(publisherType: ReelPublisherType, publisherId: string) {
    return this.repository.listOwnerLibrary(publisherType, publisherId);
  }

  async transitionPublication(id: string, current: ReelPublicationState, next: ReelPublicationState): Promise<void> {
    if (!canTransitionPublicationState(current, next)) {
      throw new ConflictError(`Invalid Reel publication transition: ${current} -> ${next}`);
    }
    if (!await this.repository.transitionPublication(id, current, next)) {
      throw new NotFoundError("Reel not found or publication state has changed");
    }
  }
}
