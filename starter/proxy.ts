/** Locks the owner page with OWNER_PASSWORD. Guest links and /api carry their own keys. */
import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "./lib/signature.ts";

export function proxy(req: NextRequest) {
  const password = process.env.OWNER_PASSWORD;
  if (!password) return NextResponse.next(); // app/page.tsx shows only the demo without one.
  const given = req.headers.get("authorization")?.match(/^Basic (.+)$/i)?.[1];
  const typed = given ? Buffer.from(given, "base64").toString("utf8").replace(/^[^:]*:/, "") : "";
  if (given && safeEqual(typed, password)) return NextResponse.next();
  return new NextResponse("Type any user name and your OWNER_PASSWORD.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Guest Pass owner page", charset="UTF-8"' } });
}

export const config = { matcher: ["/"] };
