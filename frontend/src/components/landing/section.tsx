import type { ReactNode } from "react";

/** A landing section's numbered mono eyebrow ("02 — The gap"), statement title and lede. */
export function SectionIntro({
  eyebrow,
  title,
  children,
  center = false,
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
  center?: boolean;
}) {
  return (
    <div className={`max-w-3xl ${center ? "mx-auto text-center" : ""}`}>
      <p className="label-mono text-accent-strong">{eyebrow}</p>
      <h2 className="mt-5 font-display text-4xl leading-[1.02] font-bold text-balance sm:text-5xl lg:text-[3.6rem]">
        {title}
      </h2>
      {children && <p className="mt-5 text-lg leading-8 text-pretty text-muted">{children}</p>}
    </div>
  );
}

/** "Example" tag for illustrative figures, so nothing made-up passes as live data. */
export function ExampleTag() {
  return (
    <span className="label-mono rounded-[3px] border border-line px-2 py-0.5 text-subtle">
      Example
    </span>
  );
}
