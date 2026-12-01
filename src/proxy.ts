import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// First gate for /admin and /admin/*: without a valid signed session cookie, go to the login
// page. The signature and expiry are checked, so a hand-made cookie does not get in.
// Admin pages and server actions check again with requireAdmin() (src/lib/auth.ts).
export async function proxy(request: NextRequest) {
  const signedIn = (await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) !== null;
  const onLoginPage = request.nextUrl.pathname === "/admin/login";

  if (!signedIn && !onLoginPage) return NextResponse.redirect(new URL("/admin/login", request.url));
  if (signedIn && onLoginPage) return NextResponse.redirect(new URL("/admin", request.url));
  return NextResponse.next();
}

export const config = { matcher: "/admin/:path*" };
