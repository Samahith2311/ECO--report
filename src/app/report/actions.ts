"use server";

import { pool } from "@/lib/db";

export type SubmitInput = {
  type: string;
  description: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  date: string | null; // YYYY-MM-DD, or null for today
  name: string;
  contact: string;
};

// The tracking ID, or the Postgres error code so the form can show a friendly message.
export type SubmitResult = { trackingId: string } | { errorCode: string };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Public endpoint: anyone can call it, so every value is untrusted. submit_complaint() and the
// table CHECKs validate the type, lengths, coordinates and the no-future-date rule (22023).
export async function submitComplaint(input: SubmitInput): Promise<SubmitResult> {
  try {
    const { rows } = await pool.query<{ tracking_id: string }>(
      "select submit_complaint($1, $2, $3, $4, $5, $6, $7, $8) as tracking_id",
      [
        str(input?.type),
        str(input?.description),
        str(input?.location),
        num(input?.latitude),
        num(input?.longitude),
        str(input?.date) || null,
        str(input?.name),
        str(input?.contact),
      ],
    );
    return { trackingId: rows[0].tracking_id };
  } catch (e) {
    const code = (e as { code?: string }).code ?? "unknown";
    if (code !== "23514" && code !== "22023") console.error("submitComplaint failed:", e);
    return { errorCode: code };
  }
}
