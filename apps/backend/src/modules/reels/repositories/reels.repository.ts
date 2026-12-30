import { ReelsFollowsRepository } from "./reels.repository.follows";
export type { ReelPublisherType, ReelPublicationState, ReelDistributionState, ReelRow, CreateReelRecord } from "./reels.repository.types";

/** Stable repository facade split by Reel domain responsibility. */
export class ReelsRepository extends ReelsFollowsRepository {}
