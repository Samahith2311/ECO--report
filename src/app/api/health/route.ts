// Keep-awake ping target. Never touches the database, so pings do not wake Neon's compute.
export function GET() {
  return new Response("ok", { headers: { "Cache-Control": "no-store" } });
}
