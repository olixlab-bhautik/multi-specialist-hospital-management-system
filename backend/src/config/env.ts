import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4100),
    DATABASE_URL: z.url(),
    // Signs access tokens; anyone holding it can mint tokens, so keep it long, random and out of Git.
    JWT_SECRET: z.string().min(32),
  })
  .refine(
    ({ NODE_ENV, JWT_SECRET }) =>
      NODE_ENV !== "production" || JWT_SECRET !== "replace-with-at-least-32-random-characters",
    {
      path: ["JWT_SECRET"],
      message: "Replace the example signing secret before starting in production",
    },
  );

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
