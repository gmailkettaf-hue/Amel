import { Hono, type Context } from "hono";
import { NotFoundError } from "@amal/errors";

import { emptyInputSchema } from "@amal/schemas";
import {
  customerAddressCreateSchema, customerAddressUpdateSchema, customerProfileUpdateSchema,
  type CustomerAddressCreateInput, type CustomerAddressUpdateInput, type CustomerProfileUpdateInput,
} from "./schema";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";
import { getArtisanProfile } from "../artisans";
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
      "SELECT artisan_id,created_at AS favorited_at FROM customer_favorites WHERE customer_id=? ORDER BY created_at DESC LIMIT 100",
    ).bind(context.get("auth").userId).all();
    return context.json({ favorites: rows.results }, 200);
  });

  app.post(base + "/favorites/:artisanId", auth, role, permission, validateInput(emptyInputSchema, "none"), async context => {
    const artisanId = requireUlidParam(context, "artisanId");
    const customerId = context.get("auth").userId;
    if (artisanId === customerId) throw new NotFoundError("Artisan not found");
    const [account, profile] = await Promise.all([
      getAccountById(context.env.DB, artisanId),
      getArtisanProfile(context.env.DB, artisanId),
    ]);
    if (!account || account.user.status !== "active" || !account.roles.includes("artisan") || !profile || profile.is_showcase) {
      throw new NotFoundError("Artisan not found");
    }
    const result = await context.env.DB.prepare(
      "INSERT OR IGNORE INTO customer_favorites(customer_id,artisan_id,created_at) VALUES(?,?,?)",
    ).bind(customerId, artisanId, Date.now()).run();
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
