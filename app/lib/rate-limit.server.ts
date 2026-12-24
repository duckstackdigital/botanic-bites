/** True when this visitor has submitted `scope` too often in the last minute. */
export async function isRateLimited(request: Request, env: Env, scope: string): Promise<boolean> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const { success } = await env.FORM_LIMITER.limit({ key: `${scope}:${ip}` });
  return !success;
}

export const RATE_LIMIT_MESSAGE = "Too many attempts. Wait a minute, then try again.";
