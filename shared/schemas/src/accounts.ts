import { z } from "zod";

export const algerianPhoneSchema = z.string().trim().regex(
  /^(?:\+213|0)(?:5|6|7)\d{8}$/,
  "Invalid Algerian phone number",
);

export const passwordSchema = z.string().min(10).max(128);
export const displayNameSchema = z.string().trim().min(2).max(80);
export const publicAccountRoleSchema = z.enum(["customer", "artisan"]);

export const registerSchema = z.object({
  phone: algerianPhoneSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
  roles: z.array(publicAccountRoleSchema).min(1).max(2).default(["customer"])
    .refine(values => new Set(values).size === values.length, "Duplicate roles are not allowed"),
}).strict();

export const requestOtpSchema = z.object({
  phone: algerianPhoneSchema,
}).strict();

export const verifyOtpSchema = z.object({
  challengeId: z.string().min(10).max(40),
  code: z.string().regex(/^\d{6}$/),
}).strict();

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export const loginSchema = z.union([
  z.object({ phone: algerianPhoneSchema, password: passwordSchema }).strict(),
  z.object({ email: emailSchema, password: passwordSchema }).strict(),
]);

export const refreshSchema = z.object({
  refreshToken: z.string().min(32).max(128).optional(),
}).strict();

export const logoutSchema = refreshSchema;
export const emptyInputSchema = z.object({}).strict();

export const blockUserSchema = z.object({
  reason: z.string().trim().max(300).optional(),
}).strict();

export const socialNonceSchema = z.object({
  provider: z.enum(["google", "facebook"]),
}).strict();

export const socialAuthSchema = z.object({
  provider: z.enum(["google", "facebook"]),
  credential: z.string().min(20).max(8192),
  nonce: z.string().min(16).max(256).regex(/^[A-Za-z0-9_-]+$/),
  roles: z.array(publicAccountRoleSchema).min(1).max(2)
    .refine(values => new Set(values).size === values.length, "Duplicate roles are not allowed"),
}).strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type RequestOtpInput = z.infer<typeof requestOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type SocialAuthInput = z.infer<typeof socialAuthSchema>;
export type SocialNonceInput = z.infer<typeof socialNonceSchema>;
export type BlockUserInput = z.infer<typeof blockUserSchema>;
