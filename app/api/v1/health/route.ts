import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(): Promise<NextResponse> {
  await connection();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", database: "connected" },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "disconnected" },
      { status: 503 },
    );
  }
}
