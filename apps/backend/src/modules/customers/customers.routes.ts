import { Hono, type Context } from "hono";
import { NotFoundError } from "@amal/errors";

import { emptyInputSchema } from "@amal/schemas";
import {
  customerAddressCreateSchema, customerAddressUpdateSchema, customerProfileUpdateSchema,
  type CustomerAddressCreateInput, type CustomerAddressUpdateInput, type CustomerProfileUpdateInput,
} from "./schema";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { CustomersService } from "./services/customers.service";

function service(context: Context<AppEnv>) { return new CustomersService(context.env.DB); }
function addressId(context: Context<AppEnv>): string {
  return requireUlidParam(context, "addressId");
}

export function registerCustomerRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/customers/me";
  const auth = accountsAuth.requireAuth();
  const role = accountsAuth.requireRole(["customer"]);
  const permission = accountsAuth.requirePermission("customers:profile:manage");


  app.get(base + "/favorites", auth, role, permission, validateInput(emptyInputSchema, "none"), async context => {
    const rows = await context.env.DB.prepare(
      "SELECT p.user_id AS artisan_id,p.display_name,p.commune,p.bio,p.years_experience,f.created_at AS favorited_at FROM customer_favorites f JOIN artisan_profiles p ON p.user_id=f.artisan_id JOIN users u ON u.id=p.user_id AND u.status='active' JOIN user_roles r ON r.user_id=p.user_id AND r.role='artisan' WHERE f.customer_id=? ORDER BY f.created_at DESC LIMIT 100",
    ).bind(context.get("auth").userId).all();
    return context.json({ favorites: rows.results }, 200);
  });

  app.post(base + "/favorites/:artisanId", auth, role, permission, validateInput(emptyInputSchema, "none"), async context => {
    const artisanId = requireUlidParam(context, "artisanId");
    const customerId = context.get("auth").userId;
    if (artisanId === customerId) throw new NotFoundError("Artisan not found");
    const result = await context.env.DB.prepare(
      "INSERT OR IGNORE INTO customer_favorites(customer_id,artisan_id,created_at) SELECT ?,p.user_id,? FROM artisan_profiles p JOIN users u ON u.id=p.user_id AND u.status='active' JOIN user_roles r ON r.user_id=p.user_id AND r.role='artisan' WHERE p.user_id=?",
    ).bind(customerId, Date.now(), artisanId).run();
    if (result.meta.changes === 0) {
      const exists = await context.env.DB.prepare("SELECT 1 AS found FROM artisan_profiles p JOIN users u ON u.id=p.user_id AND u.status='active' JOIN user_roles r ON r.user_id=p.user_id AND r.role='artisan' WHERE p.user_id=?")
        .bind(artisanId).first<{ found: number }>();
      if (!exists) throw new NotFoundError("Artisan not found");
    }
    return context.json({ favorite: true, changed: result.meta.changes === 1 }, 200);
  });

  app.delete(base + "/favorites/:artisanId", auth, role, permission, validateInput(emptyInputSchema, "none"), async context => {
    const artisanId = requireUlidParam(context, "artisanId");
    const result = await context.env.DB.prepare("DELETE FROM customer_favorites WHERE customer_id=? AND artisan_id=?")
      .bind(context.get("auth").userId, artisanId).run();
    return context.json({ favorite: false, changed: result.meta.changes === 1 }, 200);
  });

  app.get(base, auth, role, permission, validateInput(emptyInputSchema, "none"), async context =>
    context.json(await service(context).getProfile(context.get("auth").userId), 200));

  app.patch(base, auth, role, permission, validateInput(customerProfileUpdateSchema), async context =>
    context.json(await service(context).updateProfile(
      context.get("auth").userId,
      context.get("validatedInput") as CustomerProfileUpdateInput,
    ), 200));

  app.get(base + "/addresses", auth, role, permission, validateInput(emptyInputSchema, "none"), async context =>
    context.json({ addresses: await service(context).listAddresses(context.get("auth").userId) }, 200));

  app.post(base + "/addresses", auth, role, permission, validateInput(customerAddressCreateSchema), async context =>
    context.json(await service(context).createAddress(
      context.get("auth").userId,
      context.get("validatedInput") as CustomerAddressCreateInput,
    ), 201));

  app.patch(base + "/addresses/:addressId", auth, role, permission, validateInput(customerAddressUpdateSchema), async context => {
    await service(context).updateAddress(
      context.get("auth").userId, addressId(context),
      context.get("validatedInput") as CustomerAddressUpdateInput,
    );
    return context.body(null, 204);
  });

  app.delete(base + "/addresses/:addressId", auth, role, permission, validateInput(emptyInputSchema, "none"), async context => {
    await service(context).deleteAddress(context.get("auth").userId, addressId(context));
    return context.body(null, 204);
  });
}
