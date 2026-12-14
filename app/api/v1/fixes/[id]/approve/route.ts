import { NextResponse } from "next/server";
import { reviewCodePatch } from "@/lib/auth/patch-access";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;
  return reviewCodePatch(id, "APPROVED");
}
