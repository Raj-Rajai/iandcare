import "server-only";
import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionOptions, type SessionData } from "@/lib/session-config";

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}

/**
 * Data-access guard. Call at the top of every protected page, layout, route handler and
 * server action: server actions are public HTTP endpoints, so the proxy alone is not enough.
 */
export async function requireAuth(): Promise<void> {
  const session = await getSession();
  if (!session.loggedIn) redirect("/login");
}
