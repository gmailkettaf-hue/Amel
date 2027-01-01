import { z } from "zod";

const idSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/);
export const reelDraftSchema = z.object({
  mediaAssetId: z.string().trim().min(1).max(256),
  caption: z.string().trim().max(2200).nullable().optional(),
}).strict();
export const reelsFeedQuerySchema = z.object({
  cursor: z.string()
    .regex(/^(?:[0-9]{1,3}:)?[0-9]{1,16}:[0-9A-HJKMNP-TV-Z]{26}$/)
    .refine(value => {
      const parts = value.split(":");
      const timestamp = parts.length === 3 ? parts[1] : parts[0];
      const priority = parts.length === 3 ? Number(parts[0]) : 0;
      return Number.isSafeInteger(Number(timestamp)) && Number.isSafeInteger(priority) && priority >= 0 && priority <= 100;
    }, "invalid_reel_feed_cursor")
    .optional(),
  limit: z.coerce.number().int().min(1).max(30).default(12),
});
export const reelIdSchema = z.object({ id: idSchema });
export const reelCommentSchema = z.object({ body: z.string().trim().min(1).max(1000) }).strict();
export const reelReportSchema = z.object({
  reason: z.enum(["spam","harassment","misleading","copyright","unsafe","other"]),
  details: z.string().trim().max(1000).optional(),
}).strict();
export const reelReviewSchema = z.object({
  decision: z.enum(["approve","reject"]),
  reason: z.string().trim().max(1000).optional(),
}).strict();
export const reelReportReviewSchema = z.object({
  status: z.enum(["reviewing","resolved","dismissed"]),
  note: z.string().trim().max(1000).optional(),
}).strict();
export type ReelDraftInput = z.infer<typeof reelDraftSchema>;
export type ReelsFeedQuery = z.infer<typeof reelsFeedQuerySchema>;
export type ReelCommentInput = z.infer<typeof reelCommentSchema>;
export type ReelReportInput = z.infer<typeof reelReportSchema>;
export type ReelReviewInput = z.infer<typeof reelReviewSchema>;
export type ReelReportReviewInput = z.infer<typeof reelReportReviewSchema>;
