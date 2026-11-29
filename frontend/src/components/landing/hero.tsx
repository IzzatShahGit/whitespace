import { ArrowRight } from "lucide-react";
import type { CSSProperties } from "react";

import { RouteFigure } from "@/components/landing/route-figure";
import { ButtonLink } from "@/components/ui/button";

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

// Real top markets from the data (customs 2021–2024), one per exporter and product.
const TICKER = [
  { product: "T-shirts", lane: "BGD→KAZ", size: "$392M", growth: "▲68%", verdict: "Go for it" },
  { product: "Furniture", lane: "VNM→HUN", size: "$58M", growth: "▲11%", verdict: "Go for it" },
  { product: "Carpets", lane: "TUR→NLD", size: "$99M", growth: "▲21%", verdict: "Grow your lead" },
  { product: "Rice", lane: "IND→IDN", size: "$2.4B", growth: "▲212%", verdict: "Go for it" },
  { product: "Footballs", lane: "PAK→POL", size: "$50M", growth: "▲24%", verdict: "Go for it" },
  { product: "Towels", lane: "PAK→KGZ", size: "$40M", growth: "▲21%", verdict: "Go for it" },
];

const NUMBERS = [
  { value: "1M+", label: "Rows of customs records" },
  { value: "5,384", label: "Products, every country" },
  { value: "97.5%", label: "Customs code accuracy" },
  { value: "9", label: "Languages" },
];

export function Ticker() {
  return (
    <div className="overflow-hidden border-b border-side-line bg-side-raised/40">
      <div className="label-mono flex [scrollbar-width:none] gap-11 overflow-x-auto px-4 py-3 whitespace-nowrap text-side-muted sm:px-10">
        <span className="text-accent">Top markets in the data</span>
        {TICKER.map((row) => (
          <span key={row.lane} className="inline-flex items-baseline gap-2.5">
            <span className="text-side-fg">{row.product}</span>
            {row.lane} {row.size}
            <span className="text-side-positive">{row.growth}</span>
            {row.verdict}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Dark hero: the promise, the analyst line, two ways in, and a real route map. */
export function Hero() {
  return (
    <section className="bg-side text-side-fg">
      <Ticker />
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-4 pt-16 pb-20 sm:px-10 sm:pt-24 sm:pb-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <p className="label-mono rise-in text-accent" style={delay(0)}>
            01 — Trade intelligence for small exporters
          </p>
          <h1
            className="rise-in mt-7 font-display text-[3.25rem] leading-[0.95] font-bold sm:text-7xl xl:text-[5.75rem]"
            style={delay(60)}
          >
            Find the gap.
            <br />
            Ship to it.
          </h1>
          <p
            className="rise-in mt-8 max-w-xl text-lg leading-8 text-pretty text-side-muted sm:text-xl"
            style={delay(120)}
          >
            Big exporters have trade analysts. Whitespace gives every maker one: it reads every
            country’s customs records and tells you where to sell, who to email and what you’ll earn
            on each container.
          </p>
          <div className="rise-in mt-9 flex flex-wrap gap-3" style={delay(180)}>
            <ButtonLink href="/signup" size="lg">
              Find my markets, free <ArrowRight />
            </ButtonLink>
            <ButtonLink
              href="#try"
              size="lg"
              variant="ghost"
              className="border border-side-line text-side-fg hover:bg-side-raised hover:text-side-fg"
            >
              Try it without an account
            </ButtonLink>
          </div>
          <p className="label-mono rise-in mt-6 text-side-muted" style={delay(240)}>
            No card · 9 languages · Official customs data
          </p>
        </div>
        <div className="rise-in min-w-0" style={delay(200)}>
          <RouteFigure />
        </div>
      </div>
      <div id="data" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-20 sm:px-10">
        <div className="grid grid-cols-2 border-t border-l border-side-line lg:grid-cols-4">
          {NUMBERS.map((n) => (
            <div key={n.label} className="border-r border-b border-side-line px-5 py-7 sm:px-6">
              <p className="font-display text-4xl leading-none font-bold sm:text-5xl">{n.value}</p>
              <p className="label-mono mt-3 text-side-muted">{n.label}</p>
            </div>
          ))}
        </div>
        <p className="label-mono mt-4 leading-6 text-side-muted">
          Sources — CEPII BACI · Eurostat Comext · US Census Bureau · EU TED · UN, EU, UK and US
          sanctions lists
        </p>
      </div>
    </section>
  );
}
