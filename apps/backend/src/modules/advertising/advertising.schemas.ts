import { z } from "zod";

export const advertisingCampaignInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  objective: z.enum(["awareness", "traffic", "leads"]),
  budgetMinor: z.number().int().min(0).max(2_000_000_000),
  startsAt: z.number().int().positive(),
  endsAt: z.number().int().positive(),
}).strict().refine(v => v.endsAt > v.startsAt, { path: ["endsAt"], message: "invalid_range" });
export const advertisingCreativeInputSchema = z.object({
  title: z.string().trim().min(2).max(120),
  assetId: z.string().trim().min(1).max(160),
  destinationUrl: z.string().url().max(2048).refine(value => value.startsWith("https://"), "https_required"),
}).strict();
export const advertisingReviewInputSchema = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(1000).optional() }).strict();
export const advertisingAdminCreateInputSchema = z.object({ name: z.string().trim().min(3).max(120), objective: z.enum(["awareness", "traffic", "leads"]), budgetMinor: z.number().int().min(0).max(2_000_000_000), startsAt: z.number().int().positive(), endsAt: z.number().int().positive(), title: z.string().trim().min(2).max(120), assetId: z.string().trim().min(1).max(160), destinationUrl: z.string().url().max(2048).refine(value => value.startsWith("https://"), "https_required") }).strict().refine(v => v.endsAt > v.startsAt, { path: ["endsAt"], message: "invalid_range" });
export const advertisingScheduleInputSchema = z.object({ startsAt: z.number().int().positive(), endsAt: z.number().int().positive() }).strict().refine(v => v.endsAt > v.startsAt, { path: ["endsAt"], message: "invalid_range" });
export const advertisingEventInputSchema = z.object({ trackingToken: z.string().min(40).max(2048) }).strict();
export const advertisingInventoryQuerySchema = z.object({ surface: z.enum(["core", "reels"]).default("core") }).strict();
export type CampaignInput = z.infer<typeof advertisingCampaignInputSchema>;
export type CreativeInput = z.infer<typeof advertisingCreativeInputSchema>;
