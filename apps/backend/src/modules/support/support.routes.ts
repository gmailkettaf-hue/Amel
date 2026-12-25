import { Hono, type Context } from "hono";
import { z } from "zod";
import { NotFoundError, ConflictError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { SupportRepository, type SupportStatus } from "./repositories/support.repository";

const createSchema = z.object({
  subject: z.string().trim().min(4).max(120),
  body: z.string().trim().min(1).max(4000),
}).strict();
const replySchema = z.object({ body: z.string().trim().min(1).max(4000) }).strict();
const statusSchema = z.object({ status: z.enum(["open", "pending_customer", "pending_support", "resolved", "closed"]) }).strict();
const repository = (c: Context<AppEnv>) => new SupportRepository(c.env.DB);

export function registerSupportRoutes(app: Hono<AppEnv>) {
  const auth = accountsAuth.requireAuth();
  const participant = accountsAuth.requireRole(["customer", "artisan"]);
  const self = accountsAuth.requirePermission("accounts:read:self");
  const admin = accountsAuth.requireRole(["admin", "super_admin"]);
  const moderate = accountsAuth.requirePermission("admin:moderation:manage");

  app.post("/api/v1/support/cases", auth, participant, self, validateInput(createSchema), async c => {
    const input = c.get("validatedInput") as z.infer<typeof createSchema>;
    return c.json(await repository(c).create(c.get("auth").userId, input.subject, input.body), 201);
  });

  app.get("/api/v1/support/cases", auth, participant, self, validateInput(emptyInputSchema, "none"), async c =>
    c.json({ cases: await repository(c).list(c.get("auth").userId) }));

  app.get("/api/v1/support/cases/:id/messages", auth, participant, self, validateInput(emptyInputSchema, "none"), async c => {
    const id = requireUlidParam(c, "id");
    if (!await repository(c).getOwnedCase(id, c.get("auth").userId)) throw new NotFoundError("Support case not found");
    return c.json({ messages: await repository(c).history(id) });
  });

  app.post("/api/v1/support/cases/:id/messages", auth, participant, self, validateInput(replySchema), async c => {
    const id = requireUlidParam(c, "id");
    if (!await repository(c).getOwnedCase(id, c.get("auth").userId)) throw new NotFoundError("Support case not found");
    const input = c.get("validatedInput") as z.infer<typeof replySchema>;
    const result = await repository(c).reply(id, c.get("auth").userId, input.body, false);
    if (!result) throw new ConflictError("This support case is resolved or closed");
    return c.json(result, 201);
  });

  app.get("/api/v1/admin/support/cases", auth, admin, moderate, validateInput(emptyInputSchema, "none"), async c =>
    c.json({ cases: await repository(c).list() }));

  app.get("/api/v1/admin/support/cases/:id/messages", auth, admin, moderate, validateInput(emptyInputSchema, "none"), async c => {
    const id = requireUlidParam(c, "id");
    const exists = await repository(c).getCase(id);
    if (!exists) throw new NotFoundError("Support case not found");
    return c.json({ messages: await repository(c).history(id) });
  });

  app.post("/api/v1/admin/support/cases/:id/messages", auth, admin, moderate, validateInput(replySchema), async c => {
    const id = requireUlidParam(c, "id");
    const input = c.get("validatedInput") as z.infer<typeof replySchema>;
    const result = await repository(c).reply(id, c.get("auth").userId, input.body, true);
    if (!result) throw new ConflictError("Support case is missing, resolved or closed");
    return c.json(result, 201);
  });

  app.get("/api/v1/admin/support/cases/:id/status-history", auth, admin, moderate, validateInput(emptyInputSchema, "none"), async c => {
    const id = requireUlidParam(c, "id");
    if (!await repository(c).getCase(id)) throw new NotFoundError("Support case not found");
    return c.json({ history: await repository(c).statusHistory(id) });
  });

  app.patch("/api/v1/admin/support/cases/:id/status", auth, admin, moderate, validateInput(statusSchema), async c => {
    const id = requireUlidParam(c, "id");
    const input = c.get("validatedInput") as z.infer<typeof statusSchema>;
    const result = await repository(c).setStatus(id, input.status as SupportStatus, c.get("auth").userId);
    if (!result.exists) throw new NotFoundError("Support case not found");
    return c.json({ id, status: input.status, changed: result.changed });
  });
}
