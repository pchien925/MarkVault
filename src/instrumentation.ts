/** Runs once per server start, before the first request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("@/config/env");
  if (!env.DEMO_MODE) return;
  const { resetDemoData } = await import("@/services/demo/seed");
  await resetDemoData();
  console.info("[demo] sample data restored");
}
