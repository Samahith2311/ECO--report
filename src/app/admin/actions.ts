"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/session";
import { STATUSES } from "@/lib/complaints";

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}

// What an admin form gets back: ok, or a friendly message to show (never the raw database error).
export type ActionResult = { ok: true } | { ok: false; error: string };

// The DB trigger writes the status_history row.
export async function updateStatus(trackingId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const status = String(formData.get("status"));
  if (!Object.hasOwn(STATUSES, status)) return { ok: false, error: "Please choose a valid status." };
  // Rejecting always needs a reason, so it goes through rejectComplaint below.
  if (status === "rejected") return { ok: false, error: "Rejecting needs a reason. Please fill in the reason." };
  try {
    await pool.query("update complaints set status = $1 where tracking_id = $2", [status, trackingId]);
  } catch (e) {
    console.error("updateStatus failed:", e);
    return { ok: false, error: "Couldn't change the status. Please try again." };
  }
  revalidatePath(`/admin/${trackingId}`);
  return { ok: true };
}

// Reject a complaint with a reason. The reason is saved as an intervention (action), so the
// reporter can read it on the track page. One statement: both happen, or neither does.
export async function rejectComplaint(
  complaintId: string,
  trackingId: string,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  const reason = String(formData.get("reason") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim();
  if (reason.length < 3) return { ok: false, error: "Please give a short reason for rejecting." };
  if (reason.length > 900) return { ok: false, error: "Please keep the reason under 900 characters." };
  if (department.length < 2 || department.length > 200) return { ok: false, error: "Please enter the department." };

  try {
    const { rowCount } = await pool.query(
      `with c as (update complaints set status = 'rejected' where id = $1 returning id)
       insert into interventions (complaint_id, action_taken, department)
       select id, $2, $3 from c`,
      [complaintId, `Complaint rejected. Reason: ${reason}`, department],
    );
    if (rowCount !== 1) return { ok: false, error: "Couldn't find this complaint. Please reload the page." };
  } catch (e) {
    console.error("rejectComplaint failed:", e);
    return { ok: false, error: "Couldn't reject the complaint. Please try again." };
  }
  revalidatePath(`/admin/${trackingId}`);
  return { ok: true };
}

// Today's date as YYYY-MM-DD in Indian time (the app serves Mysuru), whatever the server's time zone.
function todayInIndia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export async function addIntervention(
  complaintId: string,
  trackingId: string,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  const date = String(formData.get("date") ?? "");
  // The date picker already blocks future dates; this check also covers a form sent without it.
  if (date && date > todayInIndia()) {
    return { ok: false, error: "The action date can't be in the future. Pick today or an earlier date." };
  }
  try {
    // Table CHECKs enforce the action (3-1000) and department (2-200) lengths.
    await pool.query(
      `insert into interventions (complaint_id, action_taken, department, remarks, intervention_date)
       values ($1, $2, $3, $4, coalesce($5::date, current_date))`, // empty date -> today
      [
        complaintId,
        String(formData.get("action")).trim(),
        String(formData.get("department")).trim(),
        String(formData.get("remarks") ?? "").trim() || null,
        date || null,
      ],
    );
  } catch (e) {
    console.error("addIntervention failed:", e);
    return { ok: false, error: "Couldn't save the action. Check the fields and try again." };
  }
  revalidatePath(`/admin/${trackingId}`);
  return { ok: true };
}
