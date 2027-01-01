export const REEL_PUBLICATION_STATES = [
  "draft",
  "processing",
  "pending_review",
  "published",
  "rejected",
  "deleted",
] as const;

export type ReelPublicationState = (typeof REEL_PUBLICATION_STATES)[number];

export const REEL_DISTRIBUTION_STATES = [
  "active",
  "paused",
  "expired",
  "suspended",
] as const;

export type ReelDistributionState = (typeof REEL_DISTRIBUTION_STATES)[number];

export interface ReelsPublishingPolicy {
  artisanReelsPerDay: number;
}

/** Artisans may publish one Reel per Algeria calendar day. Admin publishing is exempt. */
export const DEFAULT_REELS_PUBLISHING_POLICY: Readonly<ReelsPublishingPolicy> = {
  artisanReelsPerDay: 1,
};

const PUBLICATION_TRANSITIONS: Readonly<
  Record<ReelPublicationState, readonly ReelPublicationState[]>
> = {
  draft: ["processing", "published", "deleted"],
  processing: ["pending_review", "rejected", "deleted"],
  pending_review: ["published", "rejected", "deleted"],
  published: ["deleted"],
  rejected: ["draft", "deleted"],
  deleted: [],
};

export function canTransitionPublicationState(
  current: ReelPublicationState,
  next: ReelPublicationState,
): boolean {
  return PUBLICATION_TRANSITIONS[current].includes(next);
}

export function canPublishArtisanReel(
  publishedToday: number,
  policy: Readonly<ReelsPublishingPolicy> = DEFAULT_REELS_PUBLISHING_POLICY,
): boolean {
  if (!Number.isSafeInteger(publishedToday) || publishedToday < 0) {
    throw new RangeError("publishedToday must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(policy.artisanReelsPerDay) || policy.artisanReelsPerDay < 0) {
    throw new RangeError("artisanReelsPerDay must be a non-negative safe integer");
  }
  return publishedToday < policy.artisanReelsPerDay;
}

/** Start of the current calendar day in Algeria (Africa/Algiers timezone). */
export function getAlgeriaDayStart(now = Date.now()): number {
  if (!Number.isSafeInteger(now) || now < 0) throw new RangeError("now must be a non-negative timestamp");
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const year = Number(values.year);
  const month = Number(values.month);
  const day = Number(values.day);
  if (!year || !month || !day) throw new Error("Unable to determine Algeria calendar date");
  return Date.UTC(year, month - 1, day) - 60 * 60 * 1000;
}

export function isPubliclyDistributable(
  publication: ReelPublicationState,
  distribution: ReelDistributionState,
): boolean {
  return publication === "published" && distribution === "active";
}

export function remainsInOwnerLibrary(publication: ReelPublicationState): boolean {
  return publication !== "deleted";
}
