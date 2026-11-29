"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useState } from "react";

import { type MapValue, WorldMap } from "@/components/charts/world-map";
import { HowWeDecide, VERDICT_TONE, VerdictMark } from "@/components/markets/verdict";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty";
import { BuyView } from "@/components/views/buy-view";
import { Journey } from "@/components/views/journey";
import { GrowRange } from "@/components/views/grow-range";
import { DataNote, Problem } from "@/components/views/states";
import {
  type Dashboard as DashboardData,
  type MarketItem,
  useDashboard,
  useMarkets,
  useMe,
  useProfile,
} from "@/lib/api/queries";
import { type Contact, usePipeline } from "@/lib/api/pipeline";
import { useMyTenders } from "@/lib/api/tenders";
import { capitalize, money, signedPercent } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/en";

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;
const TABLE_ROWS = 6;
const MAP_MARKETS = 20;
const ACTIVE_STAGES = ["to_contact", "emailed", "replied", "samples", "negotiating"];

function greeting(now = new Date()): MessageKey {
  const hour = now.getHours();
  return hour < 12 ? "dashboard.morning" : hour < 18 ? "dashboard.afternoon" : "dashboard.evening";
}

const panel = "rounded-2xl border border-line bg-surface";

/** Where the user's deals stand, in three numbers from the pipeline. */
function DealsPanel({ contacts, findBuyers }: { contacts: Contact[]; findBuyers: string }) {
  const t = useT();
  const active = contacts.filter((c) => ACTIVE_STAGES.includes(c.stage)).length;
  const replied = contacts.filter((c) => c.reply_waiting).length;
  const won = contacts.filter((c) => c.stage === "won").length;
  return (
    <section
      aria-label={t("dashboard.openDeals")}
      className={`${panel} rise-in flex min-w-0 flex-col gap-5 p-6`}
      style={delay(60)}
    >
      <p className="label-mono text-muted">{t("dashboard.openDeals")}</p>
      {contacts.length === 0 ? (
        <>
          <div>
            <p className="font-display text-2xl font-bold">{t("dashboard.noDeals")}</p>
            <p className="mt-2 text-sm text-muted">{t("dashboard.noDealsHint")}</p>
          </div>
          <ButtonLink href={findBuyers} variant="secondary" className="mt-auto self-start">
            {t("dashboard.findBuyers")} <ArrowRight />
          </ButtonLink>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: t("dashboard.active"), value: active, tone: "" },
              {
                label: t("dashboard.replied"),
                value: replied,
                tone: replied ? "text-accent-strong" : "",
              },
              { label: t("dashboard.won"), value: won, tone: "" },
            ].map((item) => (
              <div key={item.label}>
                <p
                  className={`font-display text-4xl leading-none font-bold tabular-nums ${item.tone}`}
                >
                  {item.value}
                </p>
                <p className="label-mono mt-2 text-muted">{item.label}</p>
              </div>
            ))}
          </div>
          <Link
            href="/app/pipeline"
            className="mt-auto inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand hover:underline"
          >
            {t("dashboard.openDealsLink")} <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      )}
    </section>
  );
}

type NeedRow = {
  key: string;
  tag: string;
  hot: boolean;
  title: string;
  detail: string;
  when?: string;
  href: string;
  external?: boolean;
};

/** Replies, follow-ups due and open public tenders: the short list of things to do now. */
function NeedsYou({ contacts }: { contacts: Contact[] }) {
  const t = useT();
  const tenders = useMyTenders();
  const rows: NeedRow[] = [
    ...contacts
      .filter((c) => c.reply_waiting)
      .map((c) => ({
        key: `r${c.id}`,
        tag: t("dashboard.tagReply"),
        hot: true,
        title: t("dashboard.replyFrom", { company: c.name }),
        detail: [capitalize(c.product_name ?? ""), c.market_name].filter(Boolean).join(" · "),
        href: `/app/pipeline?contact=${c.id}`,
      })),
    ...contacts
      .filter((c) => c.due && !c.reply_waiting)
      .map((c) => ({
        key: `f${c.id}`,
        tag: t("dashboard.tagFollow"),
        hot: false,
        title: t("dashboard.followUp", { company: c.name }),
        detail: [capitalize(c.product_name ?? ""), c.market_name].filter(Boolean).join(" · "),
        href: `/app/pipeline?contact=${c.id}`,
      })),
    ...(tenders.data?.tenders ?? []).slice(0, 3).map((tender) => ({
      key: `t${tender.number}`,
      tag: t("dashboard.tagTender"),
      hot: false,
      title: tender.buyer,
      detail: tender.country_names.join(", "),
      when:
        tender.days_left !== null
          ? t("dashboard.daysLeft", { count: tender.days_left })
          : undefined,
      href: tender.url,
      external: true,
    })),
  ].slice(0, 6);

  return (
    <section aria-labelledby="needs-you" className={`${panel} rise-in min-w-0`} style={delay(100)}>
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <h2 id="needs-you" className="text-base font-semibold">
          {t("dashboard.needsYou")}
        </h2>
        {rows.length > 0 && (
          <span className="label-mono text-muted">
            {t("dashboard.items", { count: rows.length })}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="border-t border-line px-5 py-8">
          <p className="font-medium">{t("dashboard.nothing")}</p>
          <p className="mt-1 text-sm text-muted">{t("dashboard.nothingHint")}</p>
        </div>
      ) : (
        <ul>
          {rows.map((row) => {
            const body = (
              <>
                <span
                  className={`label-mono shrink-0 rounded-[3px] px-2 py-1 text-center sm:w-24 ${
                    row.hot ? "bg-accent-soft text-accent-strong" : "bg-surface-2 text-muted"
                  }`}
                >
                  {row.tag}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{row.title}</span>
                  {row.detail && (
                    <span className="block truncate text-sm text-muted">{row.detail}</span>
                  )}
                </span>
                {row.when && (
                  <span className="label-mono hidden shrink-0 text-muted sm:block">{row.when}</span>
                )}
                <ArrowRight className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
              </>
            );
            const className =
              "flex items-center gap-3 border-t border-line px-5 py-3.5 transition-colors hover:bg-surface-2 sm:gap-4";
            return (
              <li key={row.key}>
                {row.external ? (
                  <a
                    href={row.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={className}
                  >
                    {body}
                  </a>
                ) : (
                  <Link href={row.href} className={className}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Shade 1–5 from the opportunity score (0–1). */
function level(score: number): MapValue["level"] {
  return Math.min(5, Math.max(1, Math.ceil(score * 5))) as MapValue["level"];
}

/**
 * Where one product sells best: the world map (your country in orange, the 20 strongest
 * markets shaded, each one a link) beside the short list. Markets that are hard to enter
 * stay on the map but out of the list (they're still ranked on the Markets page), so the
 * list never reads "#2: hard to break in".
 */
function SellBest({ data }: { data: DashboardData }) {
  const t = useT();
  const products = data.products;
  const [selected, setSelected] = useState(products[0]?.product.hs6);
  const exporter = data.profile.exporter;
  const markets = useMarkets(exporter.code, selected ?? "");
  const current = products.find((p) => p.product.hs6 === selected) ?? products[0];
  if (!current) return null;
  const ranked: MarketItem[] = markets.data?.pages[0]?.items ?? [];
  const top = ranked.slice(0, 15);
  const isHard = (m: MarketItem) => VERDICT_TONE[m.verdict.action] === "negative";
  const rows = top.filter((m) => !isHard(m)).slice(0, TABLE_ROWS);
  // How many hard markets were skipped to fill the table (they rank above its last row).
  const lastRank = rows.at(-1)?.rank ?? 0;
  const hard = top.filter((m) => isHard(m) && m.rank < lastRank).length;
  const base = `/app/markets/${current.product.hs6}`;
  const shaded: MapValue[] = ranked.slice(0, MAP_MARKETS).map((m) => ({
    code: m.market.code,
    name: m.market.name,
    level: level(m.score),
    detail: `#${m.rank} · ${m.verdict.headline} · ${money(m.market_imports_usd)} imports`,
    href: `${base}/${m.market.code}`,
  }));

  return (
    <section
      aria-labelledby="sell-best"
      className={`${panel} rise-in min-w-0 overflow-hidden`}
      style={delay(140)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 id="sell-best" className="text-base font-semibold">
            {t("dashboard.sellBest", { product: current.product.name })}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {t("dashboard.sellBestDesc", { count: MAP_MARKETS, country: exporter.name })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {products.length > 1 &&
            products.map((p) => {
              const on = p.product.hs6 === current.product.hs6;
              return (
                <button
                  key={p.product.hs6}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected(p.product.hs6)}
                  className={`h-8 rounded-lg border px-3 text-sm transition-colors ${
                    on
                      ? "border-fg bg-fg font-semibold text-canvas"
                      : "border-line text-muted hover:border-line-strong hover:text-fg"
                  }`}
                >
                  {capitalize(p.product.name)}
                </button>
              );
            })}
          <Link href={base} className="label-mono ms-2 text-fg underline underline-offset-4">
            {t("common.all")} {current.total_markets}
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-5">
        <div className="min-w-0 p-4 sm:p-5 lg:col-span-3 lg:border-e lg:border-line">
          {markets.isPending ? (
            <Skeleton className="aspect-[96/47] w-full" />
          ) : (
            <WorldMap
              values={shaded}
              home={exporter.code}
              label={t("dashboard.mapLabel", { product: current.product.name })}
            />
          )}
        </div>
        <div className="min-w-0 lg:col-span-2">
          {markets.isPending ? (
            <div className="p-5">
              <Skeleton className="h-48" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="label-mono text-left text-muted">
                    <th className="px-5 pt-4 pb-2.5 font-medium">{t("dashboard.colMarket")}</th>
                    <th className="hidden px-3 pt-4 pb-2.5 text-right font-medium sm:table-cell">
                      {t("dashboard.colSize")}
                    </th>
                    <th className="px-3 pt-4 pb-2.5 text-right font-medium">
                      {t("dashboard.colGrowth")}
                    </th>
                    <th className="px-5 pt-4 pb-2.5 font-medium">{t("dashboard.colVerdict")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m, i) => (
                    <tr
                      key={m.market.code}
                      className="border-t border-line transition-colors hover:bg-surface-2"
                    >
                      <td className="px-5 py-3">
                        <Link
                          href={`${base}/${m.market.code}`}
                          className="flex items-center gap-3 font-semibold hover:underline"
                        >
                          <span
                            className={`w-5 text-xs tabular-nums ${i === 0 ? "text-accent-strong" : "text-subtle"}`}
                          >
                            {m.rank}
                          </span>
                          {m.market.name}
                        </Link>
                      </td>
                      <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">
                        {money(m.market_imports_usd)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right tabular-nums ${m.import_growth_3y >= 0 ? "text-positive" : "text-negative"}`}
                      >
                        {signedPercent(m.import_growth_3y)}
                      </td>
                      <td className="px-5 py-3">
                        <VerdictMark verdict={m.verdict} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {hard > 0 && (
                <p className="border-t border-line px-5 py-3 text-sm text-muted">
                  {t("dashboard.hardNote", { count: hard })}{" "}
                  <Link href={base} className="font-semibold text-brand hover:underline">
                    {t("dashboard.seeWhy")}
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function SellHome() {
  const t = useT();
  const { locale } = useLocale();
  const me = useMe();
  const dashboard = useDashboard(true);
  const pipeline = usePipeline();

  if (dashboard.isPending) {
    return (
      <Page>
        <Skeleton className="h-16 w-80" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-80" />
      </Page>
    );
  }
  if (dashboard.isError) {
    return <Problem title={t("dashboard.loadError")}>Please refresh the page.</Problem>;
  }

  const data = dashboard.data;
  const { profile, products, best_moves: moves } = data;
  const firstName = me.data?.full_name.split(" ")[0];
  const top = moves[0];
  const topHref = top ? `/app/markets/${top.product.hs6}/${top.market.market.code}` : undefined;
  const contacts = pipeline.data ?? [];

  return (
    <Page>
      <PageHeader
        eyebrow={
          <span className="label-mono">
            {new Date().toLocaleDateString(locale, {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}{" "}
            · {profile.exporter.name}
          </span>
        }
        title={`${t(greeting())}${firstName ? `, ${firstName}` : ""}`}
        description={t("dashboard.exportingFrom", {
          country: profile.exporter.name,
          products: products.map((p) => p.product.name).join(", "),
        })}
        actions={
          profile.goal === "both" ? (
            <ButtonLink href="/app/buy" variant="secondary">
              {t("dashboard.findSuppliers")}
            </ButtonLink>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Journey market={topHref} marketName={top?.market.market.name} />
        </div>
        <DealsPanel
          contacts={contacts}
          findBuyers={topHref ? `${topHref}?tab=buyers` : "/app/markets"}
        />
      </div>

      <NeedsYou contacts={contacts} />

      <SellBest data={data} />

      <GrowRange profile={profile} />

      <HowWeDecide />
      {data.data && <DataNote start={data.data.start_year} end={data.data.end_year} />}
    </Page>
  );
}

/** Home: the seller's overview, or the buyer's when buying is all they do. */
export function Dashboard() {
  const router = useRouter();
  const profile = useProfile();
  const needsOnboarding = profile.isSuccess && profile.data === null;

  useEffect(() => {
    if (needsOnboarding) router.replace("/onboarding");
  }, [needsOnboarding, router]);

  if (needsOnboarding) return null;
  if (profile.isPending)
    return (
      <Page>
        <Skeleton className="h-96" />
      </Page>
    );
  if (profile.isError)
    return <Problem title="Couldn’t load your overview">Please refresh.</Problem>;
  return profile.data?.goal === "buy" ? <BuyView /> : <SellHome />;
}
