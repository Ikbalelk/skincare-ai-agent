/** Anonymous user id stored in an httpOnly cookie: the profile persists without sign-up. */
import { cookies } from "next/headers";

const COOKIE = "glow_uid";
const UUID = /^[0-9a-f-]{36}$/i;

export async function getUserId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(COOKIE)?.value;
  if (existing && UUID.test(existing)) return existing;
  const id = crypto.randomUUID();
  store.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return id;
}
