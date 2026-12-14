"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calculator,
  ExternalLink,
  Flame,
  ShoppingBag,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { replaceSearchParams } from "@/components/markets/url-state";
import { Badge, Callout } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty";
import { Segmented } from "@/components/ui/segmented";
import {
  type AmazonCategory,
  type BestsellerItem,
  type CategoryTrend,
  type EbayItem,
  type EbayMatch,
  type Ideas,
  type ItemProfit,
  type RisingProduct,
  useIdeaProfits,
  useIdeas,
} from "@/lib/api/ideas";
import { money, monthLabel, signedPercent } from "@/lib/format";
import { useT } from "@/lib/i18n";

const DEFAULT_CATEGORY = "home";

type Params = Record<string, string | null | undefined>;

type Links = {
  /** The FBA calculator, prefilled. An empty value is kept (it clears the example's). */
  profit: (params: Params) => string;
  /** A page inside the app; signed out, it goes through sign-up first. */
  app: (path: string) => string;
};

function links(signedOut: boolean): Links {
  return {
    profit(params) {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== null && value !== undefined) query.set(key, value);
      }
      return `${signedOut ? "/fba-calculator" : "/app/fba"}?${query.toString()}`;
    },
    app: (path) => (signedOut ? `/signup?next=${encodeURIComponent(path)}` : path),
  };
}

const num = (value: number | null | undefined, digits = 2) =>
  value === null || value === undefined ? null : String(Number(value.toFixed(digits)));

/** A search phrase from an Amazon title: no brand, no sizes and colours after the first
 * separator, at most six words ("Owala FreeSip Stainless Steel Water Bottle, 24 oz" ->
 * "FreeSip Stainless Steel Water Bottle"). */
function searchPhrase(name: string, brand: string | null): string {
  let text = name.split(/[,|(–—]| - /)[0];
  const at = brand ? text.toLowerCase().indexOf(brand.toLowerCase()) : -1;
  if (brand && at >= 0) text = text.slice(0, at) + text.slice(at + brand.length);
  return text.split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
}

/** Everything the calculator can take from an Amazon product. */
function amazonParams(item: BestsellerItem): Params {
  const size = item.size;
  return {
    hs6: item.hs6 ?? "", // no sure code: the calculator asks for the product
    pn: item.product_name ?? "",
    q: item.hs6 ? null : (item.plain_name ?? searchPhrase(item.name, item.brand)),
    cat: item.fee_category,
    price: num(item.price_usd),
    u: size ? "imperial" : null,
    l: num(size?.length_in),
    w: num(size?.width_in),
    h: num(size?.height_in),
    wt: num(size?.weight_lb, 3),
    from: item.start?.origin.code,
    cost: num(item.start?.unit_cost_usd),
    src: "amazon",
    an: item.name.slice(0, 110),
  };
}

function date(iso: string): string {
  return new Date(iso).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** What sells now (Amazon, weekly) beside what the US imports more of (Census, monthly),
 * for one Amazon category at a time; every product leads to its numbers. */
export function IdeasView({ signedOut = false }: { signedOut?: boolean }) {
  const t = useT();
  const ideas = useIdeas();
  const search = useSearchParams();
  const [category, setCategory] = useState(() => search.get("cat") ?? DEFAULT_CATEGORY);

  if (ideas.isLoading) return <IdeasSkeleton />;
  if (ideas.isError || !ideas.data) {
    return <Callout tone="negative">{ideas.error?.message ?? "Something went wrong."}</Callout>;
  }
  const data = ideas.data;
  const current = data.categories.find((c) => c.key === category) ?? data.categories[0];
  const go = links(signedOut);

  function choose(key: string) {
    setCategory(key);
    replaceSearchParams({ cat: key === DEFAULT_CATEGORY ? null : key });
  }

  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label={t("ideas.category")}
        items={data.categories.map((c) => ({ value: c.key, label: c.label }))}
        value={current.key}
        onChange={choose}
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <AmazonList data={data} category={current} go={go} />
        {data.imports && (
          <HotCategories
            trends={data.imports.categories}
            categories={data.categories}
            selected={current.key}
            onSelect={choose}
          />
        )}
      </div>
      {data.ebay && (
        <EbayList
          items={data.ebay.lists.find((l) => l.category === current.key)?.items ?? []}
          ebayUrl={data.ebay.lists.find((l) => l.category === current.key)?.ebay_url}
          category={current}
          capturedAt={data.ebay.captured_at}
          weekly={data.ebay.previous_at !== null}
        />
      )}
      {data.imports && (
        <RisingList
          items={data.imports.rising.filter((r) => r.category === current.key)}
          category={current}
          go={go}
        />
      )}
      <Sources data={data} />
    </div>
  );
}

// --- what sells now ----------------------------------------------------------------

function AmazonList({ data, category, go }: { data: Ideas; category: AmazonCategory; go: Links }) {
  const t = useT();
  const amazon = data.amazon;
  const list = amazon?.lists.find((l) => l.category.key === category.key);
  const profits = useIdeaProfits(category.key);
  const [sort, setSort] = useState<"rank" | "profit">("rank");
  const byRank = new Map((profits.data?.items ?? []).map((p) => [p.rank, p]));
  const value = (item: BestsellerItem) => byRank.get(item.rank)?.profit?.profit_usd;
  const items = [...(list?.items ?? [])].sort((a, b) => {
    if (sort === "rank") return a.rank - b.rank;
    const pa = value(a);
    const pb = value(b);
    if (pa === undefined || pb === undefined)
      return pa === pb ? a.rank - b.rank : pa === undefined ? 1 : -1;
    return pb - pa;
  });
  let description: string | undefined;
  if (amazon) {
    description = t("ideas.amazon.captured", { date: date(amazon.captured_at) });
    // Two captures on one day (a manual refresh) have no week to compare.
    if (amazon.previous_at && date(amazon.previous_at) !== date(amazon.captured_at)) {
      description += ` · ${t("ideas.amazon.compared", { date: date(amazon.previous_at) })}`;
    }
  }
  return (
    <section className="rise-in flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">
            {t("ideas.amazon.title")}: {category.label}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {description}
            {" · "}
            <a
              href={category.bestsellers_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-brand hover:underline"
            >
              {t("ideas.amazon.openLive")} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </p>
        </div>
        {list && (
          <div
            role="group"
            aria-label={t("ideas.profit.sort")}
            className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1"
          >
            {(["rank", "profit"] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={sort === key}
                onClick={() => setSort(key)}
                className={`h-8 rounded-[4px] px-3 text-xs font-medium transition-colors ${
                  sort === key ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg"
                }`}
              >
                {t(key === "rank" ? "ideas.profit.byRank" : "ideas.profit.byProfit")}
              </button>
            ))}
          </div>
        )}
      </div>
      {!amazon ? (
        <p className="text-sm text-muted">{t("ideas.amazon.empty")}</p>
      ) : !list ? (
        <p className="text-sm text-muted">{t("ideas.amazon.none")}</p>
      ) : (
        <>
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <BestsellerCard
                key={item.rank}
                item={item}
                go={go}
                profit={byRank.get(item.rank)}
                loading={profits.isPending}
              />
            ))}
          </ol>
          {profits.data && (
            <p className="text-xs leading-5 text-subtle">
              {t("ideas.profit.assumptions", {
                units: profits.data.units,
                sales: profits.data.monthly_sales,
              })}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Movement({ item }: { item: BestsellerItem }) {
  const t = useT();
  if (item.is_new) {
    return (
      <Badge tone="accent" icon={<Sparkles />}>
        {t("ideas.amazon.newEntry")}
      </Badge>
    );
  }
  if (!item.moved) return null;
  return item.moved > 0 ? (
    <Badge tone="positive" icon={<ArrowUp />}>
      {t("ideas.amazon.up", { count: item.moved })}
    </Badge>
  ) : (
    <Badge tone="negative" icon={<ArrowDown />}>
      {t("ideas.amazon.down", { count: -item.moved })}
    </Badge>
  );
}

const TONE_TEXT = { positive: "text-positive", neutral: "text-fg", negative: "text-negative" };

/** The calculator's answer on the card, or why there isn't one. */
function ProfitStrip({ profit, loading }: { profit: ItemProfit | undefined; loading: boolean }) {
  const t = useT();
  if (loading) return <Skeleton className="h-16" />;
  if (!profit) return null;
  const p = profit.profit;
  if (!p) {
    return (
      <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-5 text-muted">
        {t(`ideas.profit.missing.${profit.missing ?? "code"}`)}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
        {[
          [
            t("ideas.profit.perUnit"),
            `${p.profit_usd < 0 ? "−" : ""}$${Math.abs(p.profit_usd).toFixed(2)}`,
            TONE_TEXT[p.tone],
          ],
          [t("ideas.profit.margin"), `${Math.round(p.margin * 100)}%`, TONE_TEXT[p.tone]],
          [t("ideas.profit.toStart"), money(p.cash_usd), "text-fg"],
        ].map(([label, value, tone]) => (
          <div key={label} className="bg-surface px-2.5 py-2">
            <dt className="label-mono text-muted">{label}</dt>
            <dd className={`mt-0.5 text-base font-bold tabular-nums ${tone}`}>
              {value}
              {label === t("ideas.profit.perUnit") && (
                <span className="text-xs font-normal text-muted">{t("ideas.profit.unit")}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">
        {t("ideas.profit.from", { country: p.origin.name })}
        {p.payback_months !== null
          ? ` · ${t("ideas.profit.payback", { months: p.payback_months })}`
          : ` · ${t("ideas.profit.noPayback")}`}
      </p>
    </div>
  );
}

function BestsellerCard({
  item,
  go,
  profit,
  loading,
}: {
  item: BestsellerItem;
  go: Links;
  profit: ItemProfit | undefined;
  loading: boolean;
}) {
  const t = useT();
  const href = go.profit(amazonParams(item));
  const plain = item.plain_name ?? item.product_name;
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="label-mono text-fg">#{item.rank}</span>
          <Movement item={item} />
        </span>
        {item.bought && <span className="text-xs font-medium text-positive">{item.bought}</span>}
      </div>
      <div className="min-w-0">
        <Link
          href={href}
          className="line-clamp-2 text-[15px] leading-snug font-semibold hover:text-brand"
        >
          {plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : item.name}
        </Link>
        {plain && <p className="mt-0.5 line-clamp-1 text-xs text-muted">{item.name}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {item.price_usd !== null && (
            <span className="font-semibold text-fg tabular-nums">
              ${item.price_usd.toFixed(2)}
              {item.list_price_usd !== null && (
                <span className="ms-1 font-normal text-subtle line-through">
                  {t("ideas.amazon.listPrice", { price: `$${item.list_price_usd.toFixed(2)}` })}
                </span>
              )}
            </span>
          )}
          {item.stars !== null && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star className="h-3.5 w-3.5" aria-hidden /> {item.stars.toFixed(1)}
              {item.reviews !== null &&
                ` · ${t("ideas.amazon.reviews", { count: item.reviews.toLocaleString("en") })}`}
            </span>
          )}
        </p>
      </div>
      <ProfitStrip profit={profit} loading={loading} />
      {item.ebay && <EbayLine match={item.ebay} />}
      <div className="mt-auto flex items-center gap-2 pt-1">
        <Link href={href} className={buttonClass("tinted", "flex-1", "sm")}>
          <Calculator aria-hidden /> {t("ideas.profit.fullMath")} <ArrowRight aria-hidden />
        </Link>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("ideas.amazon.view")}
          title={t("ideas.amazon.view")}
          className={buttonClass("ghost", "w-9 px-0", "sm")}
        >
          <ExternalLink aria-hidden />
        </a>
      </div>
    </li>
  );
}

const count = (n: number) =>
  n >= 10_000 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);

/** The same product on eBay: competition, price and the best listing's sales. */
function EbayLine({ match }: { match: EbayMatch }) {
  const t = useT();
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line pt-2.5 text-xs text-muted">
      <span className="label-mono text-fg">{t("ideas.ebay.onEbay")}</span>
      <a
        href={match.search_url}
        target="_blank"
        rel="noopener noreferrer"
        className="tabular-nums hover:text-brand hover:underline"
      >
        {t("ideas.ebay.listings", { count: count(match.listings) })}
      </a>
      {match.median_price_usd !== null && (
        <span className="tabular-nums">
          · {t("ideas.ebay.median", { price: `$${match.median_price_usd.toFixed(2)}` })}
        </span>
      )}
      {match.best_sold !== null && match.best_url && (
        <a
          href={match.best_url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-positive tabular-nums hover:underline"
        >
          · {t("ideas.ebay.bestSold", { count: count(match.best_sold) })}
        </a>
      )}
    </p>
  );
}

// --- what sells on eBay ------------------------------------------------------------

function EbayList({
  items,
  ebayUrl,
  category,
  capturedAt,
  weekly,
}: {
  items: EbayItem[];
  ebayUrl: string | undefined;
  category: AmazonCategory;
  capturedAt: string;
  weekly: boolean;
}) {
  const t = useT();
  return (
    <Card className="rise-in p-4 sm:p-6" style={{ "--delay": "110ms" } as React.CSSProperties}>
      <CardHeader
        icon={<ShoppingBag />}
        title={t("ideas.ebay.title", { category: category.label })}
        description={`${t("ideas.ebay.description")} · ${t("ideas.amazon.captured", { date: date(capturedAt) })}`}
      />
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t("ideas.ebay.none")}</p>
      ) : (
        <ol className="mt-4 grid grid-cols-1 gap-x-10 lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-5">
          {items.map((item) => (
            <li
              key={item.rank}
              className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-3"
            >
              <span className="label-mono text-fg">#{item.rank}</span>
              <div className="min-w-0">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="line-clamp-1 text-sm font-medium hover:text-brand"
                >
                  {item.name}
                </a>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted tabular-nums">
                  {item.price_usd !== null && (
                    <span className="font-semibold text-fg">${item.price_usd.toFixed(2)}</span>
                  )}
                  {weekly && item.sold_week !== null ? (
                    <span className="text-positive">
                      {t("ideas.ebay.lastWeek", { count: count(item.sold_week) })}
                    </span>
                  ) : (
                    item.per_month !== null && (
                      <span>
                        {t("ideas.ebay.perMonth", { count: count(Math.round(item.per_month)) })}
                      </span>
                    )
                  )}
                </p>
              </div>
              <span className="text-end">
                <span className="block text-base font-bold tabular-nums">{count(item.sold)}</span>
                <span className="block text-xs text-subtle">{t("ideas.ebay.sold")}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-xs text-muted">
        {t("ideas.ebay.note")}
        {ebayUrl && (
          <>
            {" "}
            <a
              href={ebayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-brand hover:underline"
            >
              {t("ideas.ebay.openLive")} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </>
        )}
      </p>
    </Card>
  );
}

// --- what's growing ----------------------------------------------------------------

function HotCategories({
  trends,
  categories,
  selected,
  onSelect,
}: {
  trends: CategoryTrend[];
  categories: AmazonCategory[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  const t = useT();
  const measured = new Set(trends.map((tr) => tr.category.key));
  const unmeasured = categories.filter((c) => !measured.has(c.key));
  // Ranked by the latest quarter: the yearly figure fell almost everywhere after the
  // tariffs, so it says little about which categories are picking up now.
  const recent = (tr: CategoryTrend) => tr.recent_growth ?? tr.growth ?? -9;
  const sorted = [...trends].sort((a, b) => recent(b) - recent(a));
  const rising = sorted.filter((tr) => recent(tr) >= 0);
  const falling = sorted.filter((tr) => recent(tr) < 0);
  const row = (tr: CategoryTrend) => {
    const change = tr.recent_growth ?? tr.growth;
    return (
      <li key={tr.category.key}>
        <button
          type="button"
          onClick={() => onSelect(tr.category.key)}
          aria-pressed={tr.category.key === selected}
          className={`grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-3 py-2 text-start text-sm transition-colors hover:bg-surface-2 ${
            tr.category.key === selected ? "bg-surface-2 font-semibold" : ""
          }`}
        >
          <span className="min-w-0">
            <span className="block truncate">{tr.category.label}</span>
            <span className="block text-xs font-normal text-subtle tabular-nums">
              {money(tr.imports_usd)} {t("ideas.hot.perYear")}
              {tr.growth !== null && ` · ${t("ideas.hot.year")} ${signedPercent(tr.growth)}`}
            </span>
          </span>
          {change !== null && (
            <span
              className={`text-sm font-bold tabular-nums ${change >= 0 ? "text-positive" : "text-negative"}`}
            >
              {signedPercent(change)}
            </span>
          )}
        </button>
      </li>
    );
  };
  return (
    <Card className="rise-in p-4 sm:p-5" style={{ "--delay": "80ms" } as React.CSSProperties}>
      <CardHeader
        icon={<Flame />}
        title={t("ideas.hot.title")}
        description={t("ideas.hot.description")}
      />
      {rising.length > 0 && (
        <>
          <p className="label-mono mt-4 px-3 text-positive">{t("ideas.hot.rising")}</p>
          <ul className="mt-1 flex flex-col">{rising.map(row)}</ul>
        </>
      )}
      {falling.length > 0 && (
        <>
          <p className="label-mono mt-4 px-3 text-muted">{t("ideas.hot.falling")}</p>
          <ul className="mt-1 flex flex-col">{falling.map(row)}</ul>
        </>
      )}
      {unmeasured.length > 0 && (
        <ul className="mt-3 flex flex-col border-t border-line pt-2">
          {unmeasured.map((c) => (
            <li
              key={c.key}
              className="flex min-h-10 items-center justify-between gap-3 px-3 text-sm text-subtle"
            >
              <span className="truncate">{c.label}</span>
              <span className="text-xs">{t("ideas.hot.noData")}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">{t("ideas.hot.note")}</p>
    </Card>
  );
}

function Bars({ values }: { values: number[] }) {
  const peak = Math.max(1, ...values);
  return (
    <div className="flex h-10 w-full max-w-40 items-end gap-[2px]" aria-hidden>
      {values.map((v, i) => (
        <div
          key={i}
          // The latest 12 months in full colour, the year before faded: the comparison.
          className={`flex-1 rounded-t-sm ${i >= values.length - 12 ? "bg-brand/70" : "bg-brand/25"}`}
          style={{ height: `${Math.max(4, (v / peak) * 100)}%` }}
        />
      ))}
    </div>
  );
}

function RisingList({
  items,
  category,
  go,
}: {
  items: RisingProduct[];
  category: AmazonCategory;
  go: Links;
}) {
  const t = useT();
  return (
    <Card className="rise-in p-4 sm:p-6" style={{ "--delay": "140ms" } as React.CSSProperties}>
      <CardHeader
        icon={<TrendingUp />}
        title={t("ideas.rising.title", { category: category.label })}
        description={t("ideas.rising.description")}
      />
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t("ideas.rising.none")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {items.map((r) => (
            <li
              key={r.hs6}
              className="grid grid-cols-1 gap-3 py-4 md:grid-cols-[minmax(0,1fr)_10rem_auto] md:items-center md:gap-6"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {r.name} <span className="font-normal text-subtle">· {r.hs6}</span>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone="positive">
                    {t("ideas.rising.growth", { change: signedPercent(r.growth) })}
                  </Badge>
                  {r.recent_growth !== null && (
                    <span className="text-xs text-muted">
                      {t("ideas.rising.recent", { change: signedPercent(r.recent_growth) })}
                    </span>
                  )}
                  <span className="text-xs text-muted tabular-nums">
                    {t("ideas.rising.perYear", { value: money(r.imports_usd) })}
                  </span>
                </div>
                {r.china_extra_pct !== null && (
                  <p className="mt-1.5 text-xs text-subtle">
                    {r.china_extra_pct > 0
                      ? t("ideas.rising.china", { rate: r.china_extra_pct })
                      : t("ideas.rising.chinaNone")}
                  </p>
                )}
              </div>
              <Bars values={r.monthly_usd} />
              {r.in_catalog ? (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={go.profit({
                      hs6: r.hs6,
                      pn: r.name,
                      cat: r.fee_category,
                      from: r.start?.origin.code,
                      src: "imports",
                    })}
                    className={buttonClass("tinted")}
                  >
                    <Calculator aria-hidden /> {t("ideas.actions.profit")}
                  </Link>
                  <Link
                    href={go.app(`/app/buy/${r.hs6}`)}
                    className={buttonClass("ghost", "", "sm")}
                  >
                    {t("ideas.actions.suppliers")}
                  </Link>
                  <Link
                    href={go.app(`/app/markets/${r.hs6}`)}
                    className={buttonClass("ghost", "", "sm")}
                  >
                    {t("ideas.actions.markets")}
                  </Link>
                </div>
              ) : (
                <p className="text-xs text-subtle">{t("ideas.rising.notCovered")}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// --- sources -----------------------------------------------------------------------

function Sources({ data }: { data: Ideas }) {
  const t = useT();
  return (
    <details className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm sm:px-6">
      <summary className="cursor-pointer font-medium select-none">
        {t("ideas.sources.title")}
      </summary>
      <ul className="mt-3 flex list-disc flex-col gap-2 ps-5 text-muted">
        <li>{t("ideas.sources.amazon")}</li>
        {data.ebay && <li>{t("ideas.sources.ebay")}</li>}
        {data.imports && (
          <li>
            {t("ideas.sources.imports", {
              source: data.imports.source,
              from: monthLabel(data.imports.first_month),
              to: monthLabel(data.imports.last_month),
            })}
          </li>
        )}
        <li>{t("ideas.sources.codes")}</li>
        <li>{t("ideas.sources.affiliation")}</li>
      </ul>
    </details>
  );
}

function IdeasSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-10 w-full" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Skeleton className="h-[32rem]" />
        <Skeleton className="h-[32rem]" />
      </div>
    </div>
  );
}
