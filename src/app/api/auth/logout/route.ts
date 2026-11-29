import { NextResponse } from "next/server";
import { clearSession } from "@/lib/session";

async function logout(request: Request) {
  await clearSession();
  // 303 makes the browser repeat the request as GET after a form post.
  return NextResponse.redirect(new URL("/", request.url), 303);
}

export const GET = logout;
export const POST = logout;
