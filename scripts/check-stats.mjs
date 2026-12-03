// Self-check for src/lib/stats.ts. Run: npm run check:stats (Node 22.18+ runs .ts directly).
import assert from "node:assert/strict";
import { computeStats } from "../src/lib/stats.ts";

const row = (o) => ({
  tracking_id: "ECO-2026-0001", complaint_type: "noise", location_text: "Kuvempunagar",
  latitude: null, longitude: null, complaint_date: "2026-09-10", status: "submitted",
  created_at: "2026-09-10T05:00:00Z", resolved_at: null, ...o,
});

const empty = computeStats([]);
assert.equal(empty.total, 0);
assert.equal(empty.avgResolutionDays, null);
assert.deepEqual(empty.monthly, []);

const s = computeStats([
  row({ status: "resolved", created_at: "2026-09-10T00:00:00Z", resolved_at: "2026-09-12T12:00:00Z" }), // 2.5 days
  row({ status: "resolved", created_at: "2026-09-10T00:00:00Z", resolved_at: "2026-09-11T12:00:00Z", complaint_type: "air_pollution" }), // 1.5 days
  row({ status: "rejected", complaint_date: "2026-12-02", location_text: " kuvempunagar " }),
  row({ status: "under_review", location_text: "Hebbal" }),
]);

assert.equal(s.total, 4);
assert.equal(s.resolved, 2);
assert.equal(s.pending, 1); // under_review only: resolved and rejected don't count
assert.equal(s.avgResolutionDays, 2);
assert.deepEqual(s.byType, { noise: 3, air_pollution: 1 });
assert.deepEqual(s.monthly, [ // Oct and Nov are filled with 0
  { month: "2026-09", count: 3 }, { month: "2026-10", count: 0 },
  { month: "2026-11", count: 0 }, { month: "2026-12", count: 1 },
]);
assert.deepEqual(s.topLocations[0], { name: "Kuvempunagar", count: 3 }); // case/space-insensitive grouping

// The headline figures must add up to the total, and their percentages to exactly 100.
const addsUp = (st) => {
  assert.equal(st.resolved + st.inProgress + st.rejected, st.total, "resolved + in progress + rejected != total");
  const sum = st.share.resolved + st.share.inProgress + st.share.rejected;
  assert.equal(sum, st.total ? 100 : 0, `percentages add up to ${sum}`);
};
const many = (counts) => computeStats(Object.entries(counts).flatMap(([status, n]) => Array.from({ length: n }, () => row({ status }))));

addsUp(empty);
addsUp(s);
assert.equal(s.inProgress, 1);
assert.equal(s.rejected, 1);
// Every mix of up to 12 complaints per group, so awkward rounding (thirds, sevenths) is covered.
for (let r = 0; r <= 12; r++)
  for (let p = 0; p <= 12; p++)
    for (let x = 0; x <= 12; x++) addsUp(many({ resolved: r, submitted: p, rejected: x }));
// All three open statuses count as in progress.
assert.equal(many({ submitted: 1, under_review: 2, action_taken: 3 }).inProgress, 6);
// Largest remainder: the spare point goes to the biggest fraction, ties to the first.
assert.deepEqual(many({ resolved: 1, submitted: 1, rejected: 1 }).share, { resolved: 34, inProgress: 33, rejected: 33 });
assert.deepEqual(many({ resolved: 1, submitted: 1, rejected: 4 }).share, { resolved: 17, inProgress: 16, rejected: 67 });
assert.deepEqual(many({ resolved: 7, submitted: 11, rejected: 2 }).share, { resolved: 35, inProgress: 55, rejected: 10 });

console.log("stats ok");
