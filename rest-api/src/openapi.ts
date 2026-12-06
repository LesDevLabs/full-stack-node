import {
  extendZodWithOpenApi,
  OpenApiGeneratorV3,
  OpenAPIRegistry,
} from "@asteasolutions/zod-to-openapi";
import { z, type ZodType } from "zod";

import {
  loginSchema,
  refreshSchema,
  registerSchema,
} from "./validators/auth.validator.ts";
import {
  createAnnouncementSchema,
  idParamsSchema,
  listQuerySchema,
  updateAnnouncementSchema,
} from "./validators/announcements.validator.ts";

extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

const json = (schema: ZodType) => ({
  content: { "application/json": { schema } },
});
const jsonOrMultipart = (schema: z.ZodObject) => ({
  content: {
    "application/json": { schema },
    "multipart/form-data": {
      schema: schema.extend({
        image: z.string().openapi({ type: "string", format: "binary" }).optional(),
      }),
    },
  },
});
const security = [{ bearerAuth: [] }];

const userSchema = z.object({
  id: z.number(),
  username: z.string(),
  email: z.string(),
  name: z.string(),
  bio: z.string().nullable(),
});
const tokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});
const announcementSchema = createAnnouncementSchema.extend({
  id: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  imageUrl: z.string().nullable(),
  user: userSchema,
});

registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Auth"],
  request: { body: json(registerSchema) },
  responses: {
    201: { description: "Created", ...json(tokensSchema.extend({ user: userSchema })) },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/login",
  tags: ["Auth"],
  request: { body: json(loginSchema) },
  responses: {
    200: { description: "OK", ...json(tokensSchema.extend({ user: userSchema })) },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/refresh",
  tags: ["Auth"],
  request: { body: json(refreshSchema) },
  responses: {
    200: { description: "OK", ...json(tokensSchema) },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Auth"],
  security,
  responses: {
    204: { description: "No Content" },
  },
});

registry.registerPath({
  method: "get",
  path: "/auth/me",
  tags: ["Auth"],
  security,
  responses: {
    200: { description: "OK", ...json(userSchema.extend({ createdAt: z.string() })) },
  },
});

registry.registerPath({
  method: "get",
  path: "/announcements",
  tags: ["Announcements"],
  request: { query: listQuerySchema },
  responses: {
    200: {
      description: "OK",
      ...json(
        z.object({
          data: z.array(announcementSchema),
          pagination: z.object({
            total: z.number(),
            page: z.number(),
            totalPages: z.number(),
            perPage: z.number(),
          }),
        }),
      ),
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  request: { params: idParamsSchema },
  responses: {
    200: { description: "OK", ...json(announcementSchema) },
  },
});

registry.registerPath({
  method: "post",
  path: "/announcements",
  tags: ["Announcements"],
  security,
  request: { body: jsonOrMultipart(createAnnouncementSchema) },
  responses: {
    201: { description: "Created", ...json(announcementSchema) },
  },
});

registry.registerPath({
  method: "patch",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  security,
  request: { params: idParamsSchema, body: jsonOrMultipart(updateAnnouncementSchema) },
  responses: {
    200: { description: "OK", ...json(announcementSchema) },
  },
});

registry.registerPath({
  method: "delete",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  security,
  request: { params: idParamsSchema },
  responses: {
    204: { description: "No Content" },
  },
});

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: "3.0.0",
    info: {
      title: "Your API",
      version: "1.0.0",
      description: "REST API for your project",
    },
    servers: [{ url: "/" }],
  });
}
