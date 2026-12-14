import { NextResponse } from "next/server";
import { deleteCurrentSession } from "@/lib/auth/session";

export async function POST(): Promise<NextResponse> {
  try {
    await deleteCurrentSession();
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    console.error("Logout error:", error);
    return NextResponse.json(
      { error: "Unable to sign out." },
      { status: 500 },
    );
  }
}
