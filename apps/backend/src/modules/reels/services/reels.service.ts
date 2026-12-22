import { ConflictError, NotFoundError } from "@amal/errors";
import {
  canPublishFreeReel,
  canTransitionPublicationState,
  DEFAULT_REELS_PUBLISHING_POLICY,
  type ReelPublicationState,
  type ReelsPublishingPolicy,
} from "./reels-policy.service";
import { ReelsRepository, type CreateReelRecord, type ReelPublisherType } from "../repositories/reels.repository";

export class ReelsService {
  private readonly repository: ReelsRepository;

  constructor(db: D1Database, private readonly policy: Readonly<ReelsPublishingPolicy> = DEFAULT_REELS_PUBLISHING_POLICY) {
    canPublishFreeReel(0, policy);
    this.repository = new ReelsRepository(db);
  }

  async createDraft(input: CreateReelRecord): Promise<{ id: string }> {
    const id = await this.repository.createDraft(input, this.policy.freeActiveReelsPerArtisan);
    if (!id) throw new ConflictError("The artisan has reached the active free-Reel limit");
    return { id };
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
