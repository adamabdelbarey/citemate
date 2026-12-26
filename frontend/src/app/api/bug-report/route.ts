import { NextResponse } from "next/server";
import { appendFile, mkdir } from "fs/promises";
import path from "path";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const title = String(body?.title || "").trim().slice(0, 200);
    const description = String(body?.description || "").trim().slice(0, 4000);
    const category = String(body?.category || "other").trim().slice(0, 60);
    const pageUrl = String(body?.pageUrl || "").trim().slice(0, 500);
    const userEmail = body?.userEmail ? String(body.userEmail).slice(0, 200) : null;
    const diagnostics = body?.diagnostics && typeof body.diagnostics === "object" ? body.diagnostics : null;

    if (!title && !description) {
      return NextResponse.json(
        { ok: false, error: "Please provide a short title or description." },
        { status: 400 }
      );
    }

    const reportId = `bug_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id: reportId,
      createdAt: new Date().toISOString(),
      category,
      title,
      description,
      pageUrl,
      userEmail,
      diagnostics,
    };

    // Persist locally when running on a writable filesystem (gracefully ignored on read-only serverless hosts)
    try {
      const dataDir = path.resolve(process.cwd(), "..", "data");
      await mkdir(dataDir, { recursive: true });
      await appendFile(
        path.join(dataDir, "bug-reports.jsonl"),
        `${JSON.stringify(record)}\n`,
        "utf8"
      );
    } catch {
      // Read-only environment (e.g. Vercel serverless): still log to server logs
      console.info("[CiteMate Beta Bug Report]", JSON.stringify(record));
    }

    return NextResponse.json({ ok: true, id: reportId });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid bug report payload." },
      { status: 400 }
    );
  }
}
