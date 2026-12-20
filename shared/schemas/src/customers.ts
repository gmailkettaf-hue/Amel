import { z } from "zod";

export const customerProfileUpdateSchema = z.object({
  preferredLanguage: z.enum(["ar", "fr"]).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
}).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");

export const customerAddressCreateSchema = z.object({
  label: z.string().trim().min(2).max(40),
  commune: z.string().trim().min(2).max(100),
  addressLine: z.string().trim().min(5).max(250),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  isDefault: z.boolean().default(false),
}).strict().refine(value => (value.latitude === undefined) === (value.longitude === undefined), {
  message: "Latitude and longitude must be provided together",
  path: ["latitude"],
});

export const customerAddressUpdateSchema = customerAddressCreateSchema.partial()
  .strict().refine(value => Object.keys(value).length > 0, "At least one field is required")
  .refine(value => (value.latitude === undefined) === (value.longitude === undefined), {
    message: "Latitude and longitude must be provided together",
    path: ["latitude"],
  });

export type CustomerProfileUpdateInput = z.infer<typeof customerProfileUpdateSchema>;
export type CustomerAddressCreateInput = z.infer<typeof customerAddressCreateSchema>;
export type CustomerAddressUpdateInput = z.infer<typeof customerAddressUpdateSchema>;
