import { z } from "zod";

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/),
}).strict();


export const addMemberSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  role: z.enum(["admin","manager","member","auditor"]),
}).strict();



export const createOidcProviderSchema = z.object({
  issuer: z.string().url().max(500).refine(value => value.startsWith("https://"), "Issuer must use HTTPS"),
  clientId: z.string().trim().min(1).max(500),
  clientSecret: z.string().min(1).max(4000),
}).strict();

export const enableOidcProviderSchema = z.object({ enabled:z.boolean() }).strict();

export const transferOwnershipSchema = z.object({
  targetUserId: z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
}).strict();

export const auditExportSchema = z.object({
  afterSequence:z.coerce.number().int().min(0).default(0),
  limit:z.coerce.number().int().min(1).max(500).default(200),
}).strict();

export const updateMemberSchema = z.object({
  role: z.enum(["admin","manager","member","auditor"]).optional(),
  status: z.enum(["active","suspended"]).optional(),
}).strict().refine(value => value.role !== undefined || value.status !== undefined, {
  message: "At least one membership field must be supplied",
});
