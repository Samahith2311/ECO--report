import Link from "next/link";
import { pool } from "@/lib/db";
import { connection } from "next/server";
import { computeStats, REJECTED_NOTE, type Stats } from "@/lib/stats";
import { STATUS_STYLE, type PublicComplaint } from "@/lib/complaints";
import { Icon, type IconName } from "@/components/ui/icons";
import RetryButton from "@/components/ui/retry-button";

const steps: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "clipboard",
    title: "Report the problem",
    text: "Pick the type, describe what you see and say where it is.",
  },
  {
    icon: "send",
    title: "Get a tracking ID",
    text: "You get an ID like ECO-2026-0001 straight away. No account or sign-up needed.",
  },
  {
    icon: "search",
    title: "Follow the progress",
    text: "See every status change and each action the authorities record, until the case is closed.",
  },
];

// Landing page: hero with the two main actions, live counters, and "how it works".
export default async function Home() {
  await connection(); // live numbers: render per request, not once at build time
  // If the lookup fails we show an error with a retry button, never fake "0" counters.
  let stats: Stats | null = null;
  try {
    stats = computeStats((await pool.query<PublicComplaint>("select * from get_public_complaints()")).rows);
  } catch (e) {
    console.error("Landing stats query failed:", e);
  }

  return (
    <div className="mx-auto max-w-6xl px-4">
      {/* Hero */}
      <section className="grid items-center gap-10 py-10 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-20">
        <div className="animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-brand-800">
            <Icon name="pin" className="h-4 w-4" />
            Environmental complaints in Mysuru
          </p>
          <h1 className="mt-5 text-4xl leading-[1.1] font-semibold text-brand-900 sm:text-5xl lg:text-6xl">
            See a problem in your environment? Report it. Follow what happens next.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Tell the authorities about air or water pollution, illegal dumping, noise or tree cutting, then track
            every step they take until the case is closed.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/report" className="btn btn-primary btn-lg">
              <Icon name="clipboard" className="h-5 w-5" />
              Report a problem
            </Link>
            <Link href="/track" className="btn btn-secondary btn-lg">
              <Icon name="search" className="h-5 w-5" />
              Track a complaint
            </Link>
          </div>

          <p className="mt-6 flex items-center gap-2 text-sm text-muted">
            <Icon name="shield" className="h-4 w-4 text-brand-600" />
            No sign-up. Your name and contact are never shown publicly.
          </p>
        </div>

        <div className="animate-fade-up [animation-delay:120ms]">
          <LiveNumbers stats={stats} />
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-heading" className="border-t border-line py-12 sm:py-16">
        <h2 id="how-heading" className="text-2xl font-semibold text-brand-900 sm:text-3xl">
          How it works
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3 sm:gap-6">
          {steps.map((s, i) => (
            <li key={s.title} className="card">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-700">
                  <Icon name={s.icon} className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-muted">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-base leading-relaxed text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8">
          <Link href="/dashboard" className="link inline-flex min-h-11 items-center gap-1.5">
            See all complaints on the public dashboard
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </p>
      </section>
    </div>
  );
}

// The three parts of the total, in bar order. Icons and labels back up the colours.
const parts = [
  { key: "resolved", label: "Resolved", status: "resolved" },
  { key: "inProgress", label: "In progress", status: "under_review" },
  { key: "rejected", label: "Rejected", status: "rejected" },
] as const;

// Live counters panel. Three states: numbers, "no complaints yet", or an error with retry.
function LiveNumbers({ stats }: { stats: Stats | null }) {
  if (!stats) {
    return (
      <div role="alert" className="card flex flex-col items-start gap-3 border-danger/20 bg-danger-tint">
        <span className="flex items-center gap-2 font-semibold text-ink">
          <Icon name="alert" className="h-5 w-5 text-danger" />
          Live numbers are unavailable right now
        </span>
        <p className="text-sm text-ink">You can still report or track a complaint.</p>
        <RetryButton />
      </div>
    );
  }

  return (
    <section aria-labelledby="live-heading" className="card p-6 sm:p-8">
      <h2 id="live-heading" className="flex items-center gap-2 font-sans text-sm font-semibold text-muted">
        <span className="h-2 w-2 rounded-full bg-brand-500" aria-hidden="true" />
        Live numbers
      </h2>

      {stats.total === 0 ? (
        <p className="mt-4 text-lg text-ink">No complaints yet. Be the first to report a problem.</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5">
            <div className="col-span-3">
              <dt className="text-base text-muted">Complaints reported</dt>
              <dd className="font-display text-5xl font-semibold text-brand-900 sm:text-6xl">{stats.total}</dd>
            </div>
            {parts.map(({ key, label, status }) => (
              <div key={key} className="flex flex-col justify-between">
                <dt className="flex flex-col items-start gap-1 text-sm text-muted">
                  <Icon
                    name={key === "inProgress" ? "clock" : STATUS_STYLE[status].icon}
                    className="h-4 w-4"
                    style={{ color: STATUS_STYLE[status].color }}
                  />
                  {label}
                </dt>
                <dd className="mt-1 text-3xl font-semibold text-ink">{stats[key]}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6">
            <div className="flex justify-between text-sm">
              <span className="text-muted">Resolved so far</span>
              <span className="font-semibold text-ink">{stats.share.resolved}%</span>
            </div>
            <div
              className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={parts.map((p) => `${p.label}: ${stats[p.key]} (${stats.share[p.key]}%)`).join(", ")}
            >
              {parts
                .filter((p) => stats[p.key] > 0)
                .map((p) => (
                  <div
                    key={p.key}
                    className="min-w-1 basis-0"
                    style={{ flexGrow: stats[p.key], backgroundColor: STATUS_STYLE[p.status].color }}
                  />
                ))}
            </div>
            {/* Legend in the same order as the bar, so no segment relies on colour alone */}
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              {parts.map((p) => (
                <li key={p.key} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: STATUS_STYLE[p.status].color }}
                    aria-hidden="true"
                  />
                  {p.label} {stats.share[p.key]}%
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">{REJECTED_NOTE}</p>
          </div>
        </>
      )}

      <Link href="/dashboard" className="btn btn-ghost mt-5 -ml-3">
        <Icon name="chart" className="h-4 w-4" />
        Open the dashboard
      </Link>
    </section>
  );
}
