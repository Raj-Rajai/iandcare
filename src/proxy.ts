import { unsealData } from "iron-session";
import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionOptions,
  type SessionData,
} from "@/lib/session-config";

const PUBLIC_PATHS = ["/login", "/setup"];
const OPEN_PATHS = ["/b/"];

/** Sends anyone without a valid session to /login. Pages and actions re-check with requireAuth(). */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Bills shared with customers (/b/<link id>): open to everyone, logged in or not.
  if (OPEN_PATHS.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  let loggedIn = false;
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie) {
    try {
      const session = await unsealData<SessionData>(cookie, {
        password: sessionOptions().password,
        ttl: SESSION_TTL_SECONDS,
      });
      loggedIn = !!session.loggedIn;
    } catch {
      loggedIn = false;
    }
  }

  if (!loggedIn && !isPublic) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (loggedIn && isPublic) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:png|jpg|jpeg|svg|ico|webp|txt|webmanifest)$).*)"],
};
