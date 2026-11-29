import Link from "next/link";

import { IsoGrid } from "./iso-grid";

/** "whitespace" in the display face. `inverse` is for dark frames (sidebar, hero). */
export function Wordmark({
  className = "",
  inverse = false,
}: {
  className?: string;
  inverse?: boolean;
}) {
  return (
    <span
      className={`font-display font-bold tracking-[-0.02em] ${inverse ? "text-side-fg" : "text-fg"} ${className}`}
    >
      whitespace
    </span>
  );
}

export function Logo({ href = "/", inverse = false }: { href?: string; inverse?: boolean }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5" aria-label="Whitespace home">
      <IsoGrid className="h-8 w-auto transition-transform duration-300 group-hover:-translate-y-0.5" />
      <Wordmark className="text-xl" inverse={inverse} />
    </Link>
  );
}
