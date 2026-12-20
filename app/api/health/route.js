import { NextResponse } from "next/server";
import { ATTRIBUTION, PARTICIPANT_NO, SERVICE_NAME } from "@/lib/config.js";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: SERVICE_NAME,
      participant: PARTICIPANT_NO,
      attribution: ATTRIBUTION,
      apiKeyConfigured: Boolean((process.env.GENRANK_API_KEY || "").trim()),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
