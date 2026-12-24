/** Verifies the Svix signature Resend puts on its webhooks, using Web Crypto. */

const TOLERANCE_SECONDS = 5 * 60;

const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a[index] ^ b[index];
  return difference === 0;
}

export async function verifySvix(
  secret: string,
  headers: Headers,
  body: string,
  now: number = Date.now(),
): Promise<boolean> {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature");
  if (!secret?.startsWith("whsec_") || !id || !timestamp || !signatures) return false;
  if (!(Math.abs(now / 1000 - Number(timestamp)) <= TOLERANCE_SECONDS)) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      fromBase64(secret.slice("whsec_".length)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
    const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, signed));
    // Several signatures are listed while a secret is being rotated.
    return signatures.split(" ").some((entry) => {
      const [version, signature] = entry.split(",");
      return version === "v1" && Boolean(signature) && equal(fromBase64(signature), expected);
    });
  } catch {
    return false;
  }
}
