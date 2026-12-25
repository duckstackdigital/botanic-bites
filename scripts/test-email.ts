import { readFileSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";
import { sendEmail } from "../app/lib/email/resend.server";
import { run } from "./lib/env";

// Sends one email, to check the Resend key and domain: npm run email:test -- you@example.com
run(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { env: { type: "string", default: ".env.production" } },
  });
  const to = positionals[0];
  if (!to) throw new Error("Say where to send it: npm run email:test -- you@example.com");
  const key = parseEnv(readFileSync(values.env, "utf8")).RESEND_API_KEY;
  if (!key || key === "log") throw new Error(`Put your Resend API key in ${values.env} as RESEND_API_KEY.`);
  const from = /EMAIL_FROM: bindings\.text\("([^"]+)"\)/.exec(readFileSync("cloudflare.config.ts", "utf8"))?.[1];
  if (!from) throw new Error("Cannot find EMAIL_FROM in cloudflare.config.ts.");

  const text = "Resend is connected to Botanic Bites.";
  const env = { RESEND_API_KEY: key, EMAIL_FROM: from } as Env;
  await sendEmail(env, { to, subject: "Botanic Bites test email", text, html: `<p>${text}</p>` }, crypto.randomUUID());
  console.log(`Sent from ${from} to ${to}.`);
});
