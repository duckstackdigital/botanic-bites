import { sendCampaignBatches } from "./email/campaigns.server";
import { flushOutbox } from "./email/outbox.server";
import { createServiceClient } from "./supabase.server";

/** Runs every minute from the cron trigger. Each job is independent and safe to repeat. */
export async function runScheduledJobs(env: Env): Promise<void> {
  const db = createServiceClient(env);
  const rpc = async (name: "expire_unpaid_orders" | "queue_abandoned_carts" | "start_due_campaigns") => {
    const { error } = await db.rpc(name);
    if (error) throw new Error(`${name}: ${error.message}`);
  };
  await runAll([
    () => rpc("expire_unpaid_orders"),
    () => rpc("queue_abandoned_carts"),
    () => rpc("start_due_campaigns"),
  ]);
  // After the jobs above, so anything they queued goes out in the same run.
  // Order emails go first, and campaigns hold back while those are waiting for more Resend quota.
  let quotaReached = false;
  await runAll([
    async () => {
      ({ quotaReached } = await flushOutbox(env));
    },
  ]);
  if (!quotaReached) await runAll([() => sendCampaignBatches(env)]);
}

async function runAll(jobs: (() => Promise<unknown>)[]): Promise<void> {
  for (const result of await Promise.allSettled(jobs.map((job) => job()))) {
    if (result.status === "rejected") console.error("Scheduled job failed", result.reason);
  }
}
