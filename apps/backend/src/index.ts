import { Hono } from "hono";

type Bindings = { DB: D1Database; APP_ENV: string };
const app = new Hono<{ Bindings: Bindings }>();

app.get("/health", (c) => c.json({ ok: true, service: "amal-backend" }));
app.get("/api/v1", (c) => c.json({ name: "AMAL API", version: "v1" }));

export default app;