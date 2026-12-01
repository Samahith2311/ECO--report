import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "./session";

// Server-side admin check for every admin page and server action. proxy.ts alone is not
// enough: a server action is a plain POST request, so each one checks the cookie again.
// shortcut: a signed cookie stays valid until it expires (8 hours), even if the admin row is
// deleted; check the admins table here if accounts must be revoked at once.
export async function requireAdmin() {
  const adminId = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!adminId) redirect("/admin/login");
  return adminId;
}
