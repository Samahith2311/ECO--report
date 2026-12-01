"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { SESSION_COOKIE, SESSION_HOURS, signSession } from "@/lib/session";

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;
// shortcut: kept in memory, so it resets when the server restarts and is not shared between
// instances; move it to the database or Redis if the app runs on more than one instance.
const fails = new Map<string, { count: number; resetAt: number }>();

// Compared against when the email is unknown, so a wrong email takes as long as a wrong
// password and the timing does not reveal which admin emails exist.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomUUID(), 12);

export type LoginState = { error: string; email: string } | null;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  // Render's proxy puts the visitor's IP first in X-Forwarded-For.
  // shortcut: a client can send its own X-Forwarded-For; use a header your host guarantees if that matters.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  for (const [k, v] of fails) if (v.resetAt <= now) fails.delete(k); // drop finished windows
  const entry = fails.get(ip);
  if (entry && entry.count >= MAX_FAILS) {
    return { error: "Too many failed attempts. Please wait 15 minutes and try again.", email };
  }

  type Admin = { id: string; password_hash: string };
  let admin: Admin | undefined;
  try {
    ({ rows: [admin] } = await pool.query<Admin>("select id, password_hash from admins where email = $1", [email]));
  } catch (e) {
    console.error("Login lookup failed:", e);
    return { error: "We couldn't sign you in right now. Please try again.", email };
  }
  const ok = await bcrypt.compare(password, admin?.password_hash ?? DUMMY_HASH);
  if (!admin || !ok) {
    fails.set(ip, { count: (entry?.count ?? 0) + 1, resetAt: entry?.resetAt ?? now + WINDOW_MS });
    return { error: "Invalid email or password.", email };
  }

  fails.delete(ip);
  (await cookies()).set(SESSION_COOKIE, await signSession(admin.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
  redirect("/admin");
}
