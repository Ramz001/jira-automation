import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/env";
import { clearSession } from "@/lib/session";

async function logout() {
  await clearSession();
  // 303 makes the browser repeat the request as GET after a form post.
  return NextResponse.redirect(`${appOrigin()}/`, 303);
}

export const GET = logout;
export const POST = logout;
