import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const result = await getAuthenticatedSessionUser(request);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: { code: result.code, message: result.message } },
      { status: result.status }
    );
  }
  return NextResponse.json({
    ok: true,
    user: result.user,
  });
}
