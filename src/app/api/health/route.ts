import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/health — verifies the database connection.
// Cache Components is enabled, so `dynamic`/`runtime` segment config is not
// allowed; `connection()` opts this handler into request-time execution.
export async function GET() {
  await connection();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ db: "ok" });
  } catch (error) {
    // Only expose an error code/name, never the raw message
    // (it could contain connection details).
    const code =
      typeof error === "object" && error !== null && "code" in error &&
      typeof error.code === "string"
        ? error.code
        : error instanceof Error
          ? error.name
          : "UNKNOWN";
    console.error(`[health] database check failed: ${code}`);
    return NextResponse.json({ db: "error", code }, { status: 500 });
  }
}
