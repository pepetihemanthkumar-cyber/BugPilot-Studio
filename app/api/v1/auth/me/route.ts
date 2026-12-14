import { NextResponse, connection } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";

export async function GET(): Promise<NextResponse> {
  await connection();
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    return NextResponse.json(
      {
        user: session.user,
        organizations: session.organizations,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error("Session lookup error:", error);
    return NextResponse.json(
      { error: "Unable to verify session." },
      { status: 500 },
    );
  }
}
