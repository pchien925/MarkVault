import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { demoLocked } from "@/lib/demo";
import { errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { seoSettingsSchema } from "@/services/settings/seo.schema";
import { getSeoSettings, updateSeoSettings } from "@/services/settings/seo.store";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json({ data: await getSeoSettings() });
}

export async function PUT(req: Request) {
  const denied = (await requireAdmin()) ?? demoLocked();
  if (denied) return denied;
  try {
    return NextResponse.json({ data: await updateSeoSettings(await parseJsonBody(req, seoSettingsSchema)) });
  } catch (error) {
    return errorResponse(error);
  }
}
