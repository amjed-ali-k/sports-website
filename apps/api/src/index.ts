import { cors } from "hono/cors";
import { authMiddleware, requireRole } from "./middleware/auth";
import participantsRouter from "./routes/participants";
import itemsRouter from "./routes/items";
import registrationsRouter from "./routes/registrations";
import resultsRouter from "./routes/results";
import eventsRouter from "./routes/events";
import settingsRouter from "./routes/settings";
import authRouter from "./routes/auth";
import sectionsRouter from "./routes/sections";
import adminsRouter from "./routes/admins";
import { hono } from "./lib/api";
import { onError } from "./lib/errors";
import { createDb } from "./db/index";
import { logger } from "hono/logger";
import profileRouter from "./routes/profile";
import { groupsRouter } from "./routes/groups";
import { statsRouter } from "./routes/stats";
import { timing } from "hono/timing";
import { filerouter } from "./routes/files";
import { eventPublicrouter } from "./publicRoutes/events";
import { sectionPublicRouter } from "./publicRoutes/sections";
import { publicItemsRouter } from "./publicRoutes/items";
import { participantPublicRouter } from "./publicRoutes/participants";
import { certificatePublicRouter } from "./publicRoutes/certificates";
import { pushPublicRouter } from "./publicRoutes/push";
import { recordsPublicRouter } from "./publicRoutes/records";
import { queueReminders, sendQueuedAlerts } from "./lib/alerts";
import type { AppEnv } from "./lib/api";
import { eventScope } from "./middleware/event-scope";
import { chestNumbersRouter } from "./routes/chest-numbers";
import { certificateRouter } from "./routes/certificates";
import { scoresRouter } from "./routes/scores";
import { activityRouter } from "./routes/activity";
import { activityMiddleware } from "./lib/activity";

export * from "./types";

const api = hono()
  .use("*", authMiddleware)
  .use("*", eventScope)
  .use("*", activityMiddleware)
  .use("/admins/*", requireRole("controller"))
  .route("/profile", profileRouter)
  .route("/participants", participantsRouter)
  .route("/items", itemsRouter)
  .route("/registrations", registrationsRouter)
  .route("/results", resultsRouter)
  .route("/scores", scoresRouter)
  .route("/activity", activityRouter)
  .route("/events", eventsRouter)
  .route("/sections", sectionsRouter)
  .route("/admins", adminsRouter)
  .route("/settings", settingsRouter)
  .route("/groups", groupsRouter)
  .route("/stats", statsRouter)
  .route("/file", filerouter)
  .route("/certificates", certificateRouter)
  .route("/chest-numbers", chestNumbersRouter)

const publicRouter = hono()
  .route("/envts", eventPublicrouter)
  .route("/sections", sectionPublicRouter)
  .route("/items", publicItemsRouter)
  .route("/participants", participantPublicRouter)
  .route("/records", recordsPublicRouter)
  .route("/certificates", certificatePublicRouter)
  .route("/push", pushPublicRouter);

const app = hono()
  .use("*", cors())
  .use(logger())
  .use(timing())
  .use("*", async (c, next) => {
    c.set("db", createDb(c.env.DB));
    await next();
  })
  // Public routes
  .get("/", (c) => c.text("Sports Management API"))
  .route("/public", publicRouter)
  .route("/auth", authRouter)
  // Protected routes
  .route("/api", api);

app.onError(onError);
app.notFound((c) => c.json({ error: "Not found", message: "Not found" }, 404));

export type AppType = typeof app;

/** Runs every minute, see `triggers` in wrangler.toml. */
const scheduled = async (_: unknown, env: AppEnv["Bindings"]) => {
  const db = createDb(env.DB);
  await queueReminders(db);
  await sendQueuedAlerts(db, env);
};

export default Object.assign(app, { scheduled });
