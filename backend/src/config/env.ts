import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4100),
  DATABASE_URL: z.url(),
  // Signs access tokens; anyone holding it can mint tokens, so keep it long, random and out of Git.
  JWT_SECRET: z.string().min(32),
});

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
