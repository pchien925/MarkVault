import { NextResponse } from "next/server";
import { revokeFolderAccess } from "@/lib/auth";

/** Forgets this visitor's unlock of the folder. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await revokeFolderAccess((await params).id);
  return NextResponse.json({ data: { ok: true } });
}
