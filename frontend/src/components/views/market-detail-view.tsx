"use client";

import {
  ArrowLeft,
  BarChart3,
  Columns3,
  Globe2,
  LayoutGrid,
  MapPinOff,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type CSSProperties, type ReactNode, use, useEffect } from "react";

import { LeadsPanel } from "@/components/leads/leads-panel";
import { BriefPanel } from "@/components/markets/brief-panel";
import { type Deal, DealRail, MoneySection, NextSteps, useDeal } from "@/components/markets/deal";
import { LoadError } from "@/components/markets/load-error";
import { RecentPanel } from "@/components/markets/recent-panel";
import { SupplierChart } from "@/components/markets/supplier-chart";
import { HowWeDecide, SellingBadge, SignalGrid, VerdictBadge } from "@/components/markets/verdict";
import { RequirementsPanel } from "@/components/requirements/requirements-panel";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, Page } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty";
import { Stat, StatGroup } from "@/components/ui/stat";
import { DataNote } from "@/components/views/states";
import { WatchButton } from "@/components/watch/watch-button";
import {
  ApiError,
  type LeadsContent,
  type MarketDetail,
  type Signal,
  useLeads,
  useMarketDetail,
  useRecentMovement,
} from "@/lib/api/queries";
import { money, percent, points, signedPercent } from "@/lib/format";
import { markStep } from "@/lib/steps";
import { useExporter, withExporter } from "@/lib/use-exporter";

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg text-sm text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-brand"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      {children}
    </Link>
  );
}

function DetailSkeleton() {
  return (
    <Page aria-busy className="gap-6">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-5 w-72 max-w-full" />
      </div>
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-72 rounded-2xl" />
    </Page>
  );
}

// Old links say ?tab=…; the page is one scroll now, so a tab means "jump to that section".
const TAB_SECTION: Record<string, string> = {
  needs: "needs",
  buyers: "buyers",
  competitors: "rivals",
  prices: "money",
  recent: "recent",
};

/**
 * One market in depth, and the deal for it, on one page: the verdict and next step, the
 * numbers, your money on one order, the rules, the buyers, the rivals and the latest months,
 * with the deal summary beside it.
 */
export function MarketDetailView({ params }: { params: Promise<{ hs6: string; market: string }> }) {
  const { hs6, market } = use(params);
  const search = useSearchParams();
  const override = search.get("exporter");
  const exporter = useExporter();
  const code = market.toUpperCase();
  useEffect(() => markStep("market"), []); // the journey on Home
  const openTab = search.get("tab");
  useEffect(() => {
    if (openTab === "needs") markStep("rules");
  }, [openTab]);
  const detail = useMarketDetail(exporter.code, hs6, code);
  const recent = useRecentMovement(exporter.code, hs6, code);
  const leads = useLeads(hs6, code, "buyers");
  const deal = useDeal(detail.data, exporter.code, hs6, code);
  const back = withExporter(`/app/markets/${hs6}`, override);
  const loaded = Boolean(detail.data);
  // Jump to the asked-for section (?tab= or #id). Panels above it fill in after the first
  // paint and push it down, so try again as they load, until the user scrolls themselves.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    const id = (openTab && TAB_SECTION[openTab]) || (hash && /^[a-z]+$/.test(hash) ? hash : "");
    if (!loaded || !id) return;
    let moved = false;
    const stop = () => (moved = true);
    const jump = () => {
      if (!moved) document.getElementById(id)?.scrollIntoView({ block: "start" });
    };
    const events = ["wheel", "touchmove", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    const timers = [0, 600, 1500, 3000].map((ms) => setTimeout(jump, ms));
    return () => {
      timers.forEach(clearTimeout);
      events.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [loaded, openTab]);

  if (exporter.pending || (exporter.code && detail.isPending)) return <DetailSkeleton />;
  if (!exporter.code) {
    return (
      <Page>
        <EmptyState
          icon={<Globe2 />}
          title="Pick your country first"
          action={<ButtonLink href="/onboarding">Set up your business</ButtonLink>}
        >
          Markets are ranked for exporters in a specific country.
        </EmptyState>
      </Page>
    );
  }
  if (!detail.data) {
    const missing = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <Page>
        {missing ? (
          <EmptyState
            icon={<MapPinOff />}
            title="Not a ranked market for this product"
            action={
              <ButtonLink href={back} variant="secondary">
                See the ranked markets
              </ButtonLink>
            }
          >
            {detail.error?.message}. Markets are ranked when they import enough and you have a real
            chance there.
          </EmptyState>
        ) : (
          <LoadError
            title="Couldn’t load this market"
            onRetry={() => void detail.refetch()}
            retrying={detail.isFetching}
            action={
              <ButtonLink href={back} variant="ghost">
                Back to the ranking
              </ButtonLink>
            }
          >
            Check your connection and try again.
          </LoadError>
        )}
      </Page>
    );
  }

  return (
    <Detail
      data={detail.data}
      back={back}
      deal={deal}
      hasRecent={Boolean(recent.data)}
      events={leads.data?.content?.events ?? []}
      ownCountry={!override}
    />
  );
}

function Section({ id, children }: { id: string; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-32 flex-col gap-4">
      {children}
    </section>
  );
}

function Detail({
  data,
  back,
  deal,
  hasRecent,
  events,
  ownCountry,
}: {
  data: MarketDetail;
  back: string;
  deal: Deal;
  hasRecent: boolean;
  events: LeadsContent["events"];
  ownCountry: boolean;
}) {
  const { exporter: exp, product, data: years, market: m, suppliers } = data;
  const signal = (kind: Signal["kind"]) => m.signals.find((s) => s.kind === kind);
  const tone = (s?: Signal) => s?.tone ?? "neutral";
  const own = suppliers.find((s) => s.country.code === exp.code);
  const ownChange = own ? own.share_end - own.share_start : undefined;
  const rival = m.top_rival;
  const shareLabel = ownCountry ? "Your share" : `${exp.name}’s share`;
  const ask = `Tell me about ${m.market.name} for my ${product.name}`;
  const since = `since ${years.start_year}`;
  const jumps = [
    ["market", "The market"],
    ["money", "Your money"],
    ["needs", "What you need"],
    ["buyers", "Buyers"],
    ["rivals", "Rivals"],
    ...(hasRecent ? [["recent", "Latest months"]] : []),
    ["brief", "Brief"],
  ];

  return (
    <Page className="gap-6">
      <header className="rise-in flex flex-col gap-4">
        <BackLink href={back}>All markets for {product.name}</BackLink>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="label-mono text-muted">
              {product.name} · {exp.name} → {m.market.name} · ranked #{m.rank}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-bold sm:text-[2.6rem] sm:leading-none">
                {m.market.name}
              </h1>
              <VerdictBadge verdict={m.verdict} large />
              {m.already_selling && <SellingBadge />}
            </div>
            <p
              dir="auto"
              className="mt-4 max-w-3xl text-lg leading-7 text-pretty sm:text-xl sm:leading-8"
            >
              {m.verdict.summary}
            </p>
            <p dir="auto" className="mt-2 max-w-3xl text-[15px] leading-6 text-muted">
              <span className="font-semibold text-fg">Next step: </span>
              {m.verdict.next_step}
            </p>
          </div>
          <div className="no-print flex shrink-0 flex-wrap gap-2">
            <WatchButton exporter={exp.code} hs6={product.hs6} market={m.market.code} />
            <ButtonLink
              href={`/app/markets/${product.hs6}/compare?m=${m.market.code}`}
              variant="secondary"
            >
              <Columns3 /> Compare
            </ButtonLink>
          </div>
        </div>
      </header>

      <nav
        aria-label="On this page"
        className="no-print -mx-4 flex gap-6 overflow-x-auto border-b border-line bg-canvas/95 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:sticky lg:top-16 lg:z-10 xl:-mx-10 xl:px-10"
      >
        {jumps.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="flex h-11 shrink-0 items-center text-sm whitespace-nowrap text-muted transition-colors hover:text-fg"
          >
            {label}
          </a>
        ))}
      </nav>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <aside aria-label="Deal summary" className="min-w-0 lg:sticky lg:top-32 lg:order-2">
          <DealRail detail={data} deal={deal} askQuestion={ask} />
        </aside>

        <div className="flex min-w-0 flex-col gap-6 lg:order-1">
          <Section id="market">
            <StatGroup className="rise-in" style={delay(100)}>
              <Stat
                icon={<BarChart3 />}
                label="Market size"
                value={money(m.market_imports_usd)}
                note={`imports in ${years.end_year}`}
                explain={`What ${m.market.name} imported of ${product.name} in ${years.end_year}, from every country, at customs value in US dollars.`}
              />
              <Stat
                icon={m.import_growth_3y < 0 ? <TrendingDown /> : <TrendingUp />}
                label="Growth a year"
                value={signedPercent(m.import_growth_3y)}
                change={signal("demand")?.title}
                changeTone={tone(signal("demand"))}
                note={`${years.start_year}–${years.end_year}`}
                explain={`The average yearly change in ${m.market.name}'s imports from ${years.start_year} to ${years.end_year}.`}
              />
              <Stat
                icon={<Target />}
                label={shareLabel}
                value={percent(m.exporter_share, { floor: true })}
                change={ownChange !== undefined ? points(ownChange) : undefined}
                changeTone={
                  ownChange === undefined || Math.round(ownChange * 100) === 0
                    ? "neutral"
                    : ownChange > 0
                      ? "positive"
                      : "negative"
                }
                note={ownChange !== undefined ? since : `of imports in ${years.end_year}`}
                explain={`How much of ${m.market.name}'s imports came from ${exp.name} in ${years.end_year}.`}
              />
              <Stat
                icon={<Users />}
                label="Main rival"
                value={
                  rival ? (
                    <span className={rival.name.length > 12 ? "text-xl" : undefined}>
                      {rival.name}
                    </span>
                  ) : (
                    "None"
                  )
                }
                change={
                  rival && m.top_rival_share_change !== null
                    ? points(m.top_rival_share_change)
                    : undefined
                }
                changeTone={tone(signal("competition"))}
                note={
                  rival && m.top_rival_share !== null
                    ? `${since} · holds ${percent(m.top_rival_share, { floor: true })}`
                    : "no other big supplier"
                }
                explain={`The biggest other supplier, its share of imports in ${years.end_year} and how it moved ${since}. A rival losing share leaves room for you.`}
              />
            </StatGroup>
            <Card className="p-5 sm:p-6">
              <CardHeader
                icon={<LayoutGrid />}
                title={`Why we say “${m.verdict.headline}”`}
                description={`Four signals from customs data, ${years.start_year}–${years.end_year}.`}
              />
              <div className="mt-5">
                <SignalGrid signals={m.signals} />
              </div>
            </Card>
          </Section>

          <Section id="money">
            <MoneySection detail={data} deal={deal} />
          </Section>

          <Section id="needs">
            <RequirementsPanel
              hs6={product.hs6}
              market={m.market.code}
              marketName={m.market.name}
              exporter={exp.code}
              exporterName={exp.name}
              productName={product.name}
            />
          </Section>

          <Section id="buyers">
            <LeadsPanel
              hs6={product.hs6}
              country={m.market.code}
              countryName={m.market.name}
              productName={product.name}
              side="buyers"
            />
          </Section>

          <Section id="rivals">
            {suppliers.length > 0 ? (
              <SupplierChart
                suppliers={suppliers}
                startYear={years.start_year}
                endYear={years.end_year}
                highlight={exp.code}
                marketName={m.market.name}
                exporterName={exp.name}
              />
            ) : (
              <EmptyState icon={<Users />} title="No supplier breakdown">
                Customs data for {m.market.name} doesn’t list its suppliers for this product.
              </EmptyState>
            )}
          </Section>

          {hasRecent && (
            <Section id="recent">
              <RecentPanel
                exporter={exp.code}
                exporterName={exp.name}
                hs6={product.hs6}
                market={m.market.code}
                annualEndYear={years.end_year}
              />
            </Section>
          )}

          <Section id="brief">
            <BriefPanel
              exporter={exp.code}
              hs6={product.hs6}
              market={m.market.code}
              marketName={m.market.name}
            />
          </Section>

          <NextSteps detail={data} deal={deal} events={events} />
          <HowWeDecide />
          <p className="text-xs leading-5 text-subtle">
            Market figures: customs data (CEPII BACI) {years.start_year}–{years.end_year}. Duties:
            WITS/TRAINS and national tariffs. Shipping: our estimate, not a quote. Companies: found
            on the web and named on the linked pages; check them before sending samples or paying.
          </p>
          <DataNote start={years.start_year} end={years.end_year} />
        </div>
      </div>
    </Page>
  );
}
