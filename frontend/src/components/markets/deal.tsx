"use client";

import { Check, FilePlus2, Link2, Printer, Sparkles, Wallet } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

import { openAsk } from "@/components/chat/ask-panel";
import { replaceSearchParams } from "@/components/markets/url-state";
import { DutyAdvantage } from "@/components/money/landed-cost";
import { FreightEstimate as FreightCard } from "@/components/money/freight-estimate";
import { PriceCheck } from "@/components/money/price-check";
import { Callout } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty";
import { Segmented } from "@/components/ui/segmented";
import { track } from "@/lib/analytics";
import {
  boxName,
  CONTAINER_OPTIONS,
  type ContainerKind,
  type FreightEstimate,
  useFreight,
  useShipping,
} from "@/lib/api/freight";
import { type LandedCost, useLandedCost } from "@/lib/api/landed-cost";
import type { LeadsContent, MarketDetail } from "@/lib/api/queries";
import { useBrief } from "@/lib/api/queries";
import { signedPercent } from "@/lib/format";
import { parseKg, perKg, usd, weight } from "@/lib/money";

/** 0 -> "0%", 12.5 -> "12.5%", 12 -> "12%". */
const dutyText = (pct: number) => `${Number(pct.toFixed(1))}%`;

/** The highest FOB price per kg at which you still land below the rival. */
function priceToBeat(l: LandedCost, freightKg: number): number | null {
  const rival = l.rivals[0];
  const duty = (l.yours?.duty_pct ?? l.duties.yours.rate_pct) / 100;
  if (!rival) return null;
  const max =
    l.duty_base === "CIF"
      ? rival.landed_usd_kg / (1 + duty) - freightKg
      : (rival.landed_usd_kg - freightKg) / (1 + duty);
  return max > 0 ? max : null;
}

/**
 * One order's money for this lane: your price (or the market's average), container choice,
 * freight and landed cost. The state lives in the URL (?price=&n=&ship=&load=) so a link
 * shares the same numbers. Called before the page's early returns, so `detail` may be absent.
 */
export function useDeal(
  detail: MarketDetail | undefined,
  exporter: string | undefined,
  hs6: string,
  code: string,
) {
  const search = useSearchParams();
  const shipping = useShipping();
  const priceParam = Number(search.get("price"));
  const price = priceParam > 0 && priceParam <= 10_000 ? priceParam : null;
  const countParam = Number(search.get("n"));
  const shared = shipping.container === "lcl";
  const containers =
    !shared && Number.isInteger(countParam) && countParam >= 1 && countParam <= 100
      ? countParam
      : 1;
  const [priceText, setPriceText] = useState(price ? String(price) : "");
  const [orderText, setOrderText] = useState(shared && shipping.load ? String(shipping.load) : "");
  const { setLoad } = shipping;

  // The order size, when sharing a container; empty means a typical small order.
  useEffect(() => {
    if (!shared) return;
    const timer = setTimeout(() => {
      const kg = orderText.trim() ? parseKg(orderText) : null;
      if (!orderText.trim() || (kg !== null && kg > 0 && kg <= 30_000)) setLoad(kg);
    }, 500);
    return () => clearTimeout(timer);
  }, [orderText, shared, setLoad]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const value = Number(priceText.replace(/[$,\s]/g, ""));
      replaceSearchParams({ price: value > 0 && value <= 10_000 ? String(value) : null });
    }, 400);
    return () => clearTimeout(timer);
  }, [priceText]);

  function pickContainer(next: ContainerKind) {
    if ((next === "lcl") !== shared) {
      setOrderText("");
      replaceSearchParams({ load: null, n: null });
    }
    shipping.setContainer(next);
  }

  const marketPrice = detail?.market.market_unit_price_usd_kg ?? undefined;
  const used = price ?? marketPrice;
  const freight = useFreight(exporter, code, hs6, shipping.container, shipping.load, used);
  const freightKg = freight.data?.to_port_usd_kg.typical;
  const landed = useLandedCost(
    exporter,
    hs6,
    code,
    used,
    freightKg !== undefined ? { usdKg: freightKg } : null,
  );
  const orderKg = freight.data ? freight.data.kg_per_container * containers : undefined;
  const quoteHref = `/app/quotes/new?${new URLSearchParams({
    hs6,
    market: code,
    ...(used ? { price: String(used) } : {}),
    ...(orderKg ? { kg: String(Math.round(orderKg)) } : {}),
    ship: shipping.container,
  })}`;

  return {
    price,
    used,
    marketPrice,
    priceText,
    setPriceText,
    orderText,
    setOrderText,
    shared,
    containers,
    container: shipping.container,
    pickContainer,
    freight,
    landed,
    orderKg,
    quoteHref,
  };
}

export type Deal = ReturnType<typeof useDeal>;

function Row({
  label,
  kg,
  order,
  strong = false,
  muted = false,
}: {
  label: ReactNode;
  kg: string;
  order?: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <tr
      className={`border-t border-line ${strong ? "font-semibold text-fg" : muted ? "text-subtle" : "text-muted"}`}
    >
      <td className="py-2.5 pr-3">{label}</td>
      <td className="py-2.5 text-right tabular-nums">{kg}</td>
      <td className="py-2.5 pl-4 text-right tabular-nums">{order ?? ""}</td>
    </tr>
  );
}

function Numbers({
  detail,
  freight,
  landed,
  price,
  usingMarketPrice,
  containers,
}: {
  detail: MarketDetail;
  freight: FreightEstimate;
  landed: LandedCost;
  price: number;
  usingMarketPrice: boolean;
  containers: number;
}) {
  const yours = landed.yours;
  if (!yours) return <Skeleton className="h-40" />;
  const kgPerBox = freight.kg_per_container;
  const orderKg = kgPerBox * containers;
  const arrivalKg = freight.after_arrival.typical / kgPerBox;
  const delivered = yours.landed_usd_kg + arrivalKg;
  const rival = landed.rivals[0];
  const beat = priceToBeat(landed, yours.freight_usd_kg);
  const market = landed.market_price_usd_kg;
  const order = (perKgValue: number) => usd(perKgValue * orderKg);
  const duty = landed.duties.yours;

  return (
    <div className="flex flex-col gap-5">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <caption className="sr-only">Your cost per kg and per order</caption>
          <thead>
            <tr className="label-mono text-left text-muted">
              <th scope="col" className="pb-2.5 font-medium">
                {detail.product.name} · {detail.exporter.code}→{detail.market.market.code}
              </th>
              <th scope="col" className="pb-2.5 text-right font-medium">
                Per kg
              </th>
              <th scope="col" className="pb-2.5 pl-4 text-right font-medium">
                {freight.container === "lcl"
                  ? `Shared (${weight(orderKg)})`
                  : `${containers} × ${freight.container} (${weight(orderKg)})`}
              </th>
            </tr>
          </thead>
          <tbody>
            <Row
              label={usingMarketPrice ? "Price (FOB, market average)" : "Your price (FOB)"}
              kg={perKg(price)}
              order={order(price)}
            />
            <Row
              label={`+ Freight and insurance to ${freight.route.dest_port}`}
              kg={perKg(yours.freight_usd_kg)}
              order={order(yours.freight_usd_kg)}
            />
            <Row
              label={`+ Duty ${dutyText(duty.rate_pct)}${duty.scheme ? ` (${duty.scheme})` : ""}`}
              kg={perKg(yours.duty_usd_kg)}
              order={order(yours.duty_usd_kg)}
            />
            <Row
              label={`= Landed at ${freight.route.dest_port}`}
              kg={perKg(yours.landed_usd_kg)}
              order={order(yours.landed_usd_kg)}
              strong
            />
            <Row
              label="+ Port handling on arrival"
              kg={perKg(arrivalKg)}
              order={order(arrivalKg)}
            />
            <Row
              label="= Delivered to the buyer"
              kg={perKg(delivered)}
              order={order(delivered)}
              strong
            />
            {market !== null && (
              <Row
                label={`${detail.market.market.name} pays suppliers on average (FOB)`}
                kg={perKg(market)}
                order={order(market)}
                muted
              />
            )}
            {rival && (
              <Row
                label={`${rival.country.name} lands at`}
                kg={perKg(rival.landed_usd_kg)}
                order={order(rival.landed_usd_kg)}
                muted
              />
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {beat !== null && rival && (
          <Callout tone={price <= beat ? "positive" : "caution"}>
            <span className="block font-medium">Price to beat {rival.country.name}</span>
            Below <strong className="tabular-nums">{perKg(beat)}</strong> FOB you land cheaper than
            them in {detail.market.market.name}
            {usingMarketPrice
              ? "."
              : price <= beat
                ? `: you’re ${perKg(beat - price)} under.`
                : `: you’re ${perKg(price - beat)} over.`}
          </Callout>
        )}
        {market !== null && !usingMarketPrice && (
          <Callout tone={price <= market ? "positive" : "caution"}>
            <span className="block font-medium">Against the market price</span>
            Your price is{" "}
            <strong className="tabular-nums">{signedPercent(price / market - 1)}</strong> vs what{" "}
            {detail.market.market.name} pays on average.{" "}
            {price <= market
              ? "Room to compete on price."
              : "Compete on quality, speed or a niche."}
          </Callout>
        )}
      </div>
    </div>
  );
}

const inputClass =
  "h-10 rounded-lg border border-line-strong/60 bg-surface px-3 text-base text-fg tabular-nums outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 sm:text-sm";

/** "Your money on one order": the inputs, the cost table, the route, and the full breakdown. */
export function MoneySection({ detail, deal }: { detail: MarketDetail; deal: Deal }) {
  const { freight, landed } = deal;
  const m = detail.market;
  const exp = detail.exporter;
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader
        icon={<Wallet />}
        title="Your money on one order"
        description="Change the price or the container and every number updates. The link keeps them."
      />
      <div className="no-print mt-5 flex flex-wrap items-end gap-x-5 gap-y-3">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Your price (FOB, USD per kg)
          <input
            inputMode="decimal"
            value={deal.priceText}
            onChange={(e) => deal.setPriceText(e.target.value)}
            placeholder={deal.marketPrice ? deal.marketPrice.toFixed(2) : "5.00"}
            className={`${inputClass} w-36`}
          />
        </label>
        {deal.shared ? (
          <label className="flex flex-col gap-1 text-xs text-muted">
            Order size (kg)
            <input
              inputMode="decimal"
              value={deal.orderText}
              onChange={(e) => deal.setOrderText(e.target.value)}
              placeholder={
                freight.data ? String(Math.round(freight.data.kg_per_container)) : "1000"
              }
              className={`${inputClass} w-28`}
            />
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-xs text-muted">
            Containers per order
            <input
              type="number"
              min={1}
              max={100}
              value={deal.containers}
              onChange={(e) =>
                replaceSearchParams({ n: Number(e.target.value) > 1 ? e.target.value : null })
              }
              className={`${inputClass} w-24`}
            />
          </label>
        )}
        <Segmented
          label="Container size"
          value={deal.container}
          onChange={deal.pickContainer}
          items={CONTAINER_OPTIONS}
        />
      </div>
      <div className="mt-6">
        {!deal.used ? (
          <p className="text-sm text-muted">Enter your price per kg to see your numbers.</p>
        ) : freight.data === null ? (
          <p className="text-sm text-muted">We don’t have a shipping route for this market yet.</p>
        ) : !freight.data || !landed.data ? (
          landed.isError ? (
            <p className="text-sm text-muted">
              Duty data for this market isn’t available right now.
            </p>
          ) : (
            <Skeleton className="h-48" />
          )
        ) : (
          <>
            {!deal.price && (
              <p className="mb-4 text-sm text-muted">
                Showing the market’s average price, {perKg(deal.used)}. Enter yours above.
              </p>
            )}
            <Numbers
              detail={detail}
              freight={freight.data}
              landed={landed.data}
              price={deal.used}
              usingMarketPrice={!deal.price}
              containers={deal.containers}
            />
            <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
              {[
                ["Route", `${freight.data.route.origin_port} → ${freight.data.route.dest_port}`],
                ["Time", `${freight.data.route.days_low}–${freight.data.route.days_high} days`],
                [
                  deal.shared ? "Your shipment" : `Per ${freight.data.container}`,
                  `${usd(freight.data.total.low)}–${usd(freight.data.total.high)}`,
                ],
                [
                  "Load",
                  deal.shared
                    ? `${weight(freight.data.kg_per_container)}, ${freight.data.volume_m3} m³`
                    : `${weight(freight.data.kg_per_container)} a box`,
                ],
              ].map(([label, value]) => (
                <div key={label} className="bg-surface p-3">
                  <dt className="label-mono text-muted">{label}</dt>
                  <dd className="mt-1 text-sm font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-subtle">
              Shipping is our estimate from distance, fuel (Brent $
              {freight.data.fuel.brent_usd.toFixed(0)}) and typical port fees, not a quote.
            </p>
          </>
        )}
      </div>
      <details className="no-print group mt-5 border-t border-line pt-4">
        <summary className="cursor-pointer text-sm font-semibold text-brand marker:text-subtle">
          Full breakdown: shipping options, duty and supplier prices
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          <FreightCard origin={exp.code} dest={m.market.code} hs6={detail.product.hs6} />
          <DutyAdvantage
            exporter={exp.code}
            hs6={detail.product.hs6}
            market={m.market.code}
            marketName={m.market.name}
          />
          <PriceCheck
            exporter={exp.code}
            exporterName={exp.name}
            hs6={detail.product.hs6}
            market={m.market.code}
            marketName={m.market.name}
            averagePrice={m.market_unit_price_usd_kg ?? null}
            suppliers={detail.suppliers}
          />
        </div>
      </details>
    </Card>
  );
}

/** Beside the page on desktop (above it on phones): the deal in five numbers and what to do. */
export function DealRail({
  detail,
  deal,
  askQuestion,
}: {
  detail: MarketDetail;
  deal: Deal;
  askQuestion: string;
}) {
  const [copied, setCopied] = useState(false);
  const f = deal.freight.data;
  const l = deal.landed.data;
  const yours = l?.yours;
  const beat = l && yours ? priceToBeat(l, yours.freight_usd_kg) : null;
  const order = f ? (deal.shared ? "Shared container" : `${deal.containers} × ${f.container}`) : "";

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      track("deal_sheet_copy_link");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-pop">
      <p className="label-mono text-muted">Deal sheet{order ? ` · ${order}` : ""}</p>
      {deal.used && f && yours && deal.orderKg ? (
        <>
          <div>
            <p className="font-display text-4xl leading-none font-bold tabular-nums">
              {usd(deal.used * deal.orderKg)}
            </p>
            <p className="mt-2 text-sm text-muted">
              your sale per order at {perKg(deal.used)} FOB
              {deal.price ? "" : " (market average)"}
            </p>
          </div>
          <dl className="flex flex-col text-sm">
            {[
              ["Buyer’s cost, landed", perKg(yours.landed_usd_kg)],
              [
                "Duty",
                `${dutyText(l.duties.yours.rate_pct)}${l.duties.yours.scheme ? ` · ${l.duties.yours.scheme}` : ""}`,
              ],
              ...(beat !== null && l.rivals[0]
                ? [[`Price to beat ${l.rivals[0].country.name}`, perKg(beat)]]
                : []),
              ["To the port", `${f.route.days_low}–${f.route.days_high} days`],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-t border-line py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : deal.used && f !== null ? (
        <Skeleton className="h-40" />
      ) : (
        <p className="text-sm text-muted">
          Add your price in “Your money” to see the deal for {detail.market.market.name}.
        </p>
      )}
      <ButtonLink href={deal.quoteHref} size="lg" className="w-full">
        <FilePlus2 /> Make a quote
      </ButtonLink>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            track("deal_sheet_print");
            window.print();
          }}
        >
          <Printer /> Print
        </Button>
        <Button variant="secondary" onClick={() => void copyLink()}>
          {copied ? <Check /> : <Link2 />} {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
      <button
        type="button"
        onClick={() => openAsk(askQuestion)}
        className="inline-flex items-center gap-2 self-start text-sm font-semibold text-brand hover:underline"
      >
        <Sparkles className="h-4 w-4" /> Ask AI about {detail.market.market.name}
      </button>
    </div>
  );
}

/** Next steps for this lane: the brief's roadmap when there is one, else five plain steps. */
export function NextSteps({
  detail,
  deal,
  events,
}: {
  detail: MarketDetail;
  deal: Deal;
  events: LeadsContent["events"];
}) {
  const brief = useBrief(detail.exporter.code, detail.product.hs6, detail.market.market.code);
  const roadmap = brief.data?.status === "ready" ? brief.data.content?.roadmap : undefined;
  const market = detail.market.market.name;
  const freight = deal.freight.data;
  const duty = deal.landed.data?.duties.yours;
  const steps: { title: string; detail: string }[] = roadmap?.length
    ? roadmap
    : [
        {
          title: "Set your price",
          detail:
            "Use your numbers above: stay under the price to beat, or have a clear reason (quality, speed, a niche) to be above it.",
        },
        {
          title: "Get two or three freight quotes",
          detail: freight
            ? `Ask forwarders for ${boxName(freight.container)}, ${freight.route.origin_port} → ${freight.route.dest_port}. Expect about ${usd(freight.to_port.low)}–${usd(freight.to_port.high)} to the port.`
            : "Ask forwarders for a container rate to the market's main port.",
        },
        {
          title: "Confirm duty and papers",
          detail: duty
            ? `${dutyText(duty.rate_pct)} duty${duty.scheme ? ` under ${duty.scheme}: you’ll need the certificate of origin it requires` : ""}. Tick off the checklist above.`
            : `Check duty, labelling and product rules for ${market} in the checklist above.`,
        },
        {
          title: "Contact five buyers",
          detail:
            "Send a short email with your catalogue and price list; offer samples to those who reply.",
        },
        {
          title: events[0] ? `Meet buyers at ${events[0].name}` : "Meet buyers in person",
          detail: events[0]
            ? `${[events[0].city, events[0].when].filter(Boolean).join(", ") || "See the fair's site for dates"}. Book meetings before you go.`
            : `Look for trade fairs in ${market} for your product, and book meetings before you go.`,
        },
      ];
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-base font-semibold tracking-tight">Next steps</h2>
      <ol className="mt-4 border-t-2 border-fg">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-2 border-b border-line py-3.5"
          >
            <span className="label-mono pt-0.5 text-muted">0{i + 1}</span>
            <span dir="auto">
              <span className="block text-sm font-semibold text-fg">{step.title}</span>
              <span className="mt-0.5 block text-sm text-muted">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
