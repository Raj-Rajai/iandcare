import type { SessionOptions } from "iron-session";

/** Shared by proxy.ts and server code. Kept free of "server-only" so the proxy can import it. */
export interface SessionData {
  loggedIn?: boolean;
  loginAt?: number;
}

export const SESSION_COOKIE = "iandcare_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // one working day

export function sessionOptions(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters (see .env.example)");
  }
  return {
    password,
    cookieName: SESSION_COOKIE,
    ttl: SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  };
}
