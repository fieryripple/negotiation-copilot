import { ok, toErrorResponse } from "@/lib/api/response";
import { clearSessionCookie } from "@/lib/auth/session";

export async function POST() {
  try {
    await clearSessionCookie();
    return ok({ loggedOut: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
