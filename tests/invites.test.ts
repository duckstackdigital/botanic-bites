import { describe, expect, it } from "vitest";
import { inviteKey, inviteUrl, openInvite } from "../app/lib/invites.server";

const env = { SUPABASE_SECRET_KEY: "sb_secret_test", SITE_URL: "https://shop.example" } as unknown as Env;

describe("invite links", () => {
  it("carry a key that only the server secret can make", async () => {
    const key = await inviteKey(env, "one");
    expect(await inviteUrl(env, "one")).toBe(`https://shop.example/admin-invite?id=one&key=${key}`);
    expect(await inviteKey(env, "two")).not.toBe(key);
    expect(await inviteKey({ ...env, SUPABASE_SECRET_KEY: "sb_secret_other" } as unknown as Env, "one")).not.toBe(key);
  });

  it("are refused with the wrong key, before anything is looked up", async () => {
    expect(await openInvite(env, "one", await inviteKey(env, "two"))).toBeNull();
    expect(await openInvite(env, "", "")).toBeNull();
  });
});
