export const TOO_MANY = "Too many tries. Wait a minute and try again.";

/** Per-address rate limit for public forms. */
export async function withinFormLimit(env: Env, request: Request): Promise<boolean> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await env.FORM_LIMITER.limit({ key: ip });
  return success;
}
