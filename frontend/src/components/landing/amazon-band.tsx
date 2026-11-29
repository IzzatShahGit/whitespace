import { ArrowRight } from "lucide-react";

import { SectionIntro } from "@/components/landing/section";
import { ButtonLink } from "@/components/ui/button";

const POINTS = [
  "This week's top 10 in 15 Amazon categories, beside official US import growth",
  "Sea freight priced on your order's real size, shared container or full",
  "US duty with the 2026 tariffs: the Section 301 country duties and China's lists",
  "Amazon's 2026 referral, fulfilment and storage fees, with the fuel surcharge",
  "Profit per unit, cash needed for the first order and months to pay it back",
];

/** 05: the free Amazon tools, a signed-out way in for sellers. */
export function AmazonBand() {
  return (
    <section id="amazon" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-12 px-4 py-24 sm:px-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionIntro
            eyebrow="05 — For Amazon sellers"
            title="Know the profit before you order stock."
          >
            What one unit really earns on Amazon US, from your supplier&apos;s port to the
            customer&apos;s door. Free, no sign-up.
          </SectionIntro>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/fba-calculator" size="lg" variant="secondary">
              Try the FBA calculator <ArrowRight />
            </ButtonLink>
            <ButtonLink href="/amazon-best-sellers" size="lg" variant="ghost">
              This week&apos;s best sellers
            </ButtonLink>
          </div>
        </div>
        <ul className="border-t-2 border-fg">
          {POINTS.map((point, i) => (
            <li
              key={point}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 border-b border-line py-4"
            >
              <span className="label-mono pt-0.5 text-muted">0{i + 1}</span>
              <span className="text-base leading-7">{point}</span>
            </li>
          ))}
          <li className="label-mono pt-3 text-subtle">Amazon US, standard-size items</li>
        </ul>
      </div>
    </section>
  );
}
