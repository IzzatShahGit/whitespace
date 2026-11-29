// The hero's picture: one product's routes from the exporter to its best markets, drawn
// from real figures (towels from Pakistan, customs data 2021–2024). Orange is the top pick.

const ROUTES = [
  { code: "KGZ", y: 50, line: "$40M · ▲21%", top: true },
  { code: "TJK", y: 125, line: "$12M · ▲31%" },
  { code: "JPN", y: 200, line: "$535M · ▲2%" },
  { code: "PRY", y: 275, line: "$12M · ▲40%" },
  { code: "DEU", y: 350, line: "$330M · you 24%", dashed: true },
];

const path = (y: number) =>
  y === 200 ? "M74 200 L 372 200" : `M74 200 C 230 200, 240 ${y}, 372 ${y}`;

export function RouteFigure() {
  return (
    <figure className="m-0 min-w-0 rounded-2xl border border-side-line bg-side-raised/40">
      <div className="label-mono flex justify-between gap-3 border-b border-side-line px-5 py-3.5 text-side-muted">
        <span>Example · towels · HS 630260</span>
        <span>PAK → 60 markets</span>
      </div>
      <svg
        viewBox="0 0 520 400"
        role="img"
        aria-label="Routes from Pakistan to its five best towel markets: Kyrgyzstan, Tajikistan, Japan, Paraguay and Germany"
        className="block h-auto w-full font-mono"
      >
        <defs>
          <pattern id="route-dots" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.2" className="fill-side-line" />
          </pattern>
        </defs>
        <rect width="520" height="400" fill="url(#route-dots)" />
        {ROUTES.filter((r) => !r.top).map((r) => (
          <path
            key={r.code}
            d={path(r.y)}
            fill="none"
            stroke="var(--tile-2)"
            strokeWidth={1.5}
            strokeDasharray={r.dashed ? "4 5" : undefined}
          />
        ))}
        <path d={path(50)} fill="none" stroke="var(--accent)" strokeWidth={3} />
        <circle cx="74" cy="200" r="13" fill="var(--side)" stroke="var(--accent)" strokeWidth={2} />
        <circle cx="74" cy="200" r="5" fill="var(--accent)" />
        <text x="74" y="238" fill="var(--side-fg)" fontSize="14" textAnchor="middle">
          PAK
        </text>
        {ROUTES.map((r) => (
          <g key={r.code}>
            <circle
              cx="372"
              cy={r.y}
              r={r.top ? 6 : 5}
              fill={r.top ? "var(--accent)" : "var(--side-muted)"}
            />
            <text x="388" y={r.y - 3} fill="var(--side-fg)" fontSize="15">
              {r.code}
              {r.top ? "  #1" : ""}
            </text>
            <text
              x="388"
              y={r.y + 16}
              fill={r.top ? "var(--accent)" : "var(--side-muted)"}
              fontSize="13"
            >
              {r.line}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-side-line px-5 py-3.5">
        <span className="label-mono text-accent">Next move</span>
        <span className="text-sm font-medium">Check the buyer before you send samples →</span>
      </figcaption>
    </figure>
  );
}
