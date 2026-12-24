import { z } from "zod";

/**
 * Browser-safe environment. Each variable is read with a literal
 * `process.env.NEXT_PUBLIC_*` expression so Next.js can inline it at build time.
 * Never add server secrets here.
 */
const schema = z.object({
  NEXT_PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }),
});

export type PublicEnv = z.infer<typeof schema>;

let cached: PublicEnv | undefined;

export function getPublicEnv(): PublicEnv {
  cached ??= schema.parse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
  return cached;
}
