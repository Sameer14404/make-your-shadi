/**
 * Runs once when a Next.js server instance starts. Validating the environment here
 * makes a misconfigured deployment fail at startup instead of on the first request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getServerEnv } = await import("@/config/env");
    getServerEnv();
  }
}
