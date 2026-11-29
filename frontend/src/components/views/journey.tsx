"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { ButtonLink } from "@/components/ui/button";
import { usePipeline } from "@/lib/api/pipeline";
import { useQuotes } from "@/lib/api/quotes";
import { useShipments } from "@/lib/api/shipments";
import { useWatches } from "@/lib/api/watch";
import { useT } from "@/lib/i18n";
import { useSteps } from "@/lib/steps";

type StepKey = "market" | "rules" | "buyers" | "check" | "quote" | "ship";
type Step = { key: StepKey; href: string; done: boolean };

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The path from "where do I sell?" to "it's shipped", as six steps on the dark frame.
 * Each step's state comes from what the user has actually done (pipeline, checks, quotes,
 * shipments); the first step not done is the next move, named with the real buyer when
 * there is one, and gets the page's one orange button.
 */
export function Journey({ market, marketName }: { market?: string; marketName?: string }) {
  const t = useT();
  const steps = useSteps();
  const watches = useWatches();
  const pipeline = usePipeline();
  const quotes = useQuotes();
  const shipments = useShipments();
  if (pipeline.isPending || quotes.isPending || shipments.isPending) return null;

  const contacts = pipeline.data ?? [];
  const checked = contacts.filter((c) => c.check_verdict).length;
  // The buyer to check next: one who replied first, else the oldest unchecked contact.
  const unchecked = contacts.filter((c) => !c.check_verdict);
  const toCheck = unchecked.find((c) => c.reply_waiting) ?? unchecked[0];
  const nQuotes = quotes.data?.length ?? 0;
  const nShipments = shipments.data?.length ?? 0;
  const base = market ?? "/app/markets";
  // Doing a later step means the earlier ones were done some other way.
  const reached = nShipments ? 6 : nQuotes ? 5 : checked ? 4 : contacts.length ? 3 : 0;
  const list: Step[] = [
    {
      key: "market",
      href: base,
      done: reached > 0 || steps.includes("market") || Boolean(watches.data?.length),
    },
    { key: "rules", href: `${base}?tab=needs`, done: reached > 1 || steps.includes("rules") },
    {
      key: "buyers",
      href: contacts.length ? "/app/pipeline" : `${base}?tab=buyers`,
      done: contacts.length > 0,
    },
    {
      key: "check",
      href: toCheck ? `/app/pipeline?contact=${toCheck.id}` : "/app/check",
      done: reached > 3,
    },
    {
      key: "quote",
      href: nQuotes ? "/app/quotes" : "/app/quotes/new",
      done: reached > 4,
    },
    { key: "ship", href: "/app/shipments", done: reached > 5 },
  ];
  const current = list.findIndex((s) => !s.done);
  if (current === -1) return null; // the whole path is walked: nothing to guide
  const now = list[current];
  const title =
    now.key === "check" && toCheck
      ? t("journey.steps.check.nextNamed", { company: toCheck.name })
      : t(`journey.steps.${now.key}.next`, { market: marketName ?? "" });
  const cta =
    now.key === "check" && toCheck
      ? t("journey.steps.check.ctaNamed", { company: toCheck.name })
      : t(`journey.steps.${now.key}.cta`);

  return (
    <section
      aria-label={t("journey.title")}
      className="rise-in flex min-w-0 flex-col gap-5 rounded-2xl bg-side p-6 text-side-fg sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label-mono text-accent">
          {t("journey.nextMove")} · {pad(current + 1)} / {pad(list.length)}
        </p>
        {now.key === "check" && toCheck?.reply_waiting && (
          <p className="label-mono text-side-muted">{t("journey.theyReplied")}</p>
        )}
      </div>
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{title}</h2>
        <p className="mt-2 max-w-xl text-sm text-side-muted sm:text-[15px]">
          {t(`journey.steps.${now.key}.why`)}
        </p>
      </div>
      <ButtonLink href={now.href} size="lg" className="self-start">
        {cta} <ArrowRight />
      </ButtonLink>
      <ol className="grid grid-cols-6 gap-1">
        {list.map((step, i) => {
          const state = step.done ? "done" : i === current ? "now" : "later";
          return (
            <li key={step.key} className="min-w-0">
              <Link
                href={step.href}
                aria-current={state === "now" ? "step" : undefined}
                className="group block"
              >
                <span
                  aria-hidden
                  className={`block h-[3px] ${
                    state === "done" ? "bg-side-fg" : state === "now" ? "bg-accent" : "bg-side-line"
                  }`}
                />
                <span
                  className={`label-mono mt-2 truncate ${state === "now" ? "block text-side-fg" : "hidden text-side-muted group-hover:text-side-fg sm:block"}`}
                >
                  {t(`journey.steps.${step.key}.short`)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
