import { ArrowRight } from "lucide-react";

import { SectionIntro } from "@/components/landing/section";
import { TryDemo } from "@/components/landing/try-demo";
import { ButtonLink } from "@/components/ui/button";

const GAP = [
  {
    title: "Stuck with the markets they know",
    body: "Most small makers sell to the few countries their agent knows, and the agent keeps a share of every order.",
  },
  {
    title: "The data exists, but it’s locked",
    body: "Every country publishes what it imports. It sits in raw customs files and databases priced for big firms.",
  },
  {
    title: "A new market is weeks of work",
    body: "Rules, buyers, freight, duty and paperwork, each from a different source. Most never start.",
  },
];

const STEPS = [
  {
    label: "Market",
    body: "Every importing country ranked for your product, with a verdict in plain words.",
  },
  {
    label: "Rules",
    body: "The papers and tests that market asks for, each quoted from an official source.",
  },
  {
    label: "Buyers",
    body: "Importers found in their own language, checked against sanctions lists and registers.",
  },
  { label: "Deal", body: "Landed cost, a FOB or CIF quote, the invoice and the origin papers." },
];

/** 02: the problem, as three numbered rows beside one statement. */
export function Gap() {
  return (
    <section id="gap" className="scroll-mt-16">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 py-24 sm:px-10 sm:py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <SectionIntro
          eyebrow="02 — The gap"
          title="Big exporters have analysts. Small ones have guesswork."
        />
        <ol className="border-t-2 border-fg">
          {GAP.map((row, i) => (
            <li
              key={row.title}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 border-b border-line py-7"
            >
              <span className="label-mono pt-1.5 text-muted">0{i + 1}</span>
              <div>
                <p className="text-xl font-semibold tracking-tight sm:text-[1.4rem]">{row.title}</p>
                <p className="mt-2 text-base leading-7 text-muted">{row.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** 03: the live demo, signed out. */
export function TryIt() {
  return (
    <section id="try" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-12 px-4 py-24 sm:px-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <SectionIntro eyebrow="03 — Try it now" title="Type what you make. See where it sells.">
          Live customs data, no sign-up. Pick your country and a product; the ranking is the same
          one the app uses.
        </SectionIntro>
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-pop sm:p-7">
          <TryDemo />
        </div>
      </div>
    </section>
  );
}

/** 04: what the product does, as four steps ending in the deal. */
export function WhatItDoes() {
  return (
    <section id="product" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-10 sm:py-32">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SectionIntro
            eyebrow="04 — What Whitespace does"
            title="From customs data to a signed deal."
          />
          <p className="max-w-sm text-base leading-7 text-muted">
            One workspace for the market, the rules, the buyers, the quote and the shipping papers.
            Every figure is checked against its source before you see it.
          </p>
        </div>
        <ol className="mt-14 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li
              key={step.label}
              className={`border-t-2 pt-5 ${i === STEPS.length - 1 ? "border-accent" : "border-fg"}`}
            >
              <p
                className={`label-mono ${i === STEPS.length - 1 ? "text-accent-strong" : "text-muted"}`}
              >
                0{i + 1} · {step.label}
              </p>
              <p className="mt-3 text-base leading-7">{step.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12">
          <ButtonLink href="/signup" variant="secondary" size="lg">
            See it with your product <ArrowRight />
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
