import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Wordmark } from "@/components/brand/logo";

// Real figures only: product counts and coverage from the data platform.
const SCALE = [
  { value: "24", label: "Exporting countries covered" },
  { value: "4,796", label: "Sea routes priced" },
  { value: "87K+", label: "Sanctioned names screened" },
  { value: "9", label: "Languages, Urdu to Arabic" },
];

/** 06: why we exist, on the dark frame. */
export function Vision() {
  return (
    <section className="bg-side text-side-fg">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-10 sm:py-32">
        <p className="label-mono text-accent">06 — Why we exist</p>
        <p className="mt-7 max-w-5xl font-display text-4xl leading-[1.04] font-bold text-balance sm:text-6xl lg:text-[4.4rem]">
          Every small maker should see the world market as clearly as a multinational does.
        </p>
        <div className="mt-16 grid grid-cols-2 border-t border-side-line lg:grid-cols-4">
          {SCALE.map((item) => (
            <div key={item.label} className="pt-7 pr-6">
              <p className="font-display text-4xl leading-none font-bold text-accent sm:text-5xl">
                {item.value}
              </p>
              <p className="label-mono mt-3 text-side-muted">{item.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The one loud block: the promise again, in International Orange. */
export function ClosingCta() {
  return (
    <section className="bg-action text-on-action">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-20 sm:px-10 sm:py-28 lg:flex-row lg:items-end lg:justify-between">
        <h2 className="font-display text-[3.25rem] leading-[0.92] font-bold sm:text-7xl xl:text-[6rem]">
          Find the gap.
          <br />
          Ship to it.
        </h2>
        <div className="flex flex-col items-start gap-3">
          <Link
            href="/signup"
            className="inline-flex h-14 items-center gap-2 rounded-lg bg-side px-7 text-base font-semibold text-side-fg transition-transform hover:-translate-y-px"
          >
            Find my markets, free <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="label-mono">No card · 9 languages</p>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="bg-side text-side-fg">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 sm:px-10 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <Wordmark className="text-lg" inverse />
          <p className="mt-3 text-sm leading-6 text-side-muted">
            Where to sell, where to buy, from customs data. Guidance, not legal or financial advice.
          </p>
        </div>
        <nav aria-label="Footer" className="label-mono grid grid-cols-2 gap-x-12 gap-y-3">
          {[
            ["/#product", "Product"],
            ["/signup", "Create an account"],
            ["/#data", "The data"],
            ["/login", "Sign in"],
            ["/amazon-best-sellers", "Amazon best sellers"],
            ["/fba-calculator", "FBA calculator"],
            ["/terms", "Terms"],
            ["/privacy", "Privacy"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="text-side-muted transition-colors hover:text-side-fg"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="label-mono mx-auto max-w-7xl px-4 pb-10 text-side-muted sm:px-10">
        Trade data: CEPII BACI, Eurostat, US Census Bureau · © 2026 Whitespace
      </p>
    </footer>
  );
}
