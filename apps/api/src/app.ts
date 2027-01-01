import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { isDatabaseConnected } from "./config/database.js";
import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { catalogRoutes } from "./modules/catalog/catalog.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { gamificationRoutes } from "./modules/gamification/gamification.routes.js";
import { pantryRoutes } from "./modules/pantry/pantry.routes.js";
import { recipesRoutes } from "./modules/recipes/recipes.routes.js";

export interface BuildAppOptions {
  logger?: boolean;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== "test",
  });

  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  app.setErrorHandler(errorHandler);

  app.setNotFoundHandler((_request, reply) => {
    return reply.status(404).send({
      error: {
        code: "NOT_FOUND",
        message: "Rota não encontrada.",
      },
    });
  });

  app.get("/api/health", async () => {
    return {
      status: "ok",
      database: isDatabaseConnected() ? "connected" : "disconnected",
    };
  });

  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(pantryRoutes, { prefix: "/api/pantry" });
  await app.register(catalogRoutes, { prefix: "/api/catalog" });
  await app.register(recipesRoutes, { prefix: "/api/recipes" });
  await app.register(gamificationRoutes, { prefix: "/api/gamification" });
  await app.register(dashboardRoutes, { prefix: "/api/dashboard" });

  return app;
}
