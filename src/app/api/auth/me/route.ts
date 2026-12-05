import { withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";

export const GET = withAuth(async (_req, { user }) => ok({ user }));
