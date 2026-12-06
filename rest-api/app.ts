import fs from "node:fs/promises"
import express from "express";
import type { NextFunction, Request, Response } from "express";
import swaggerUi from "swagger-ui-express";
import cookieParser from "cookie-parser";
import helmet from "helmet"
import cors from "cors"
import createError from "http-errors";
import { pinoHttp } from "pino-http";
import multer from "multer";

import { generateOpenApiDocument } from "./src/openapi.ts";
import authRoutes from "./src/routes/auth.routes.ts";
import announcementsRoutes from "./src/routes/announcements.routes.ts";
import logger from "./src/logger.ts";

const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") ?? [];

const app = express();

app.use(pinoHttp({ logger }));

app.use(helmet())
app.use(cors({
  credentials: true,
  origin: (origin, cb) => {
    if(!origin || allowedOrigins.includes(origin)) {
      return cb(null, true)
    }
      
    cb(createError(403, "Not allowed by CORS"));
  }
}))

app.use(express.json());
app.use(cookieParser());

app.use((req, res, next) => {
  res.on('close', () => {
    if (req.file) fs.unlink(req.file.path).catch(() => {})
  })
  next()
})

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(generateOpenApiDocument()));
app.use("/auth", authRoutes);
app.use("/announcements", announcementsRoutes);

// 404 Not Found handler - must be after all routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Error handling middleware
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  req.log.error(err)

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Validation failed",
      details: {
        body: ["Invalid JSON format in request body"],
      },
    });
  }

  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }

  if (err.status && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }

  if (err.code === "P2025") {
    return res.status(404).json({ error: "Resource not found" });
  }

  if (err.code === "P2002") {
    return res.status(409).json({ error: "Unique constraint violation" });
  }

  if (err.code === "P2003") {
    return res.status(400).json({ error: "Foreign key constraint failed" });
  }

  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    logger.info(
      `Server is running on port ${PORT}: http://localhost:${PORT}/api-docs`,
    );
  });
}

export default app;
