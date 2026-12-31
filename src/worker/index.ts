import { createApp } from "./app";
import { neonQuery, resetToSeed } from "./store";

type Env = {
  DATABASE_URL: string;
  RESET_SECRET: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
  BOOKING_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!new URL(request.url).pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const app = createApp({
      query: neonQuery(env.DATABASE_URL),
      resetSecret: env.RESET_SECRET,
      allow: async (key) => (await env.BOOKING_LIMIT.limit({ key })).success,
    });
    return app.fetch(request);
  },

  async scheduled(_event: unknown, env: Env): Promise<void> {
    await resetToSeed(neonQuery(env.DATABASE_URL));
  },
};
