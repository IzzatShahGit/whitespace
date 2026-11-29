import {
  BarChart3,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  Calculator,
  Compass,
  FileText,
  Gavel,
  Globe2,
  Home,
  Users,
  KanbanSquare,
  type LucideIcon,
  Lightbulb,
  PackageSearch,
  Settings,
  ShoppingCart,
  Ship,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";

export type NavId =
  | "home"
  | "sell"
  | "buy"
  | "amazon"
  | "ideas"
  | "ask"
  | "pipeline"
  | "check"
  | "quotes"
  | "shipments"
  | "tenders"
  | "watchlist"
  | "explore"
  | "learn"
  | "settings"
  | "usage";

export type NavItem = {
  id: NavId; // its words come from the i18n messages: nav.<id> and nav.<id>Hint
  href: string;
  label: string; // English, for search matching
  icon: LucideIcon;
  hint: string; // shown in search and tooltips
};

/** Every section, in one place: the sidebar, phone tabs and ⌘K search all read this. */
export const NAV: NavItem[] = [
  { id: "home", href: "/app", label: "Home", icon: Home, hint: "Your overview" },
  { id: "sell", href: "/app/markets", label: "Sell", icon: TrendingUp, hint: "Where to sell" },
  { id: "buy", href: "/app/buy", label: "Buy", icon: PackageSearch, hint: "Where to buy" },
  {
    id: "ideas",
    href: "/app/ideas",
    label: "Product ideas",
    icon: Lightbulb,
    hint: "Amazon best sellers and rising US imports",
  },
  {
    id: "amazon",
    href: "/app/fba",
    label: "Sell on Amazon",
    icon: ShoppingCart,
    hint: "Profit per unit on Amazon US: freight, duty, fees",
  },
  { id: "ask", href: "/app/ask", label: "Ask", icon: Sparkles, hint: "Ask the AI guide" },
  {
    id: "pipeline",
    href: "/app/pipeline",
    label: "Pipeline",
    icon: KanbanSquare,
    hint: "Companies you're contacting",
  },
  {
    id: "check",
    href: "/app/check",
    label: "Check a buyer",
    icon: ShieldCheck,
    hint: "Is this buyer real? Sanctions, registers, scam signs",
  },
  {
    id: "quotes",
    href: "/app/quotes",
    label: "Quotes",
    icon: FileText,
    hint: "Quotes and proforma invoices",
  },
  {
    id: "shipments",
    href: "/app/shipments",
    label: "Shipments",
    icon: Ship,
    hint: "Invoices, packing lists and origin papers",
  },
  {
    id: "tenders",
    href: "/app/tenders",
    label: "Tenders",
    icon: Gavel,
    hint: "Public buyers asking for your products",
  },
  {
    id: "watchlist",
    href: "/app/watchlist",
    label: "Watchlist",
    icon: Bell,
    hint: "Markets you follow",
  },
  { id: "explore", href: "/app/browse", label: "Explore", icon: Compass, hint: "Browse niches" },
];

/** Two audiences, two short menus: exporters and Amazon sellers never see each other's tools. */
export type Mode = "export" | "amazon";

export type SectionId =
  "today" | "markets" | "buyers" | "deals" | "ideas" | "calculator" | "suppliers";

/** A place in the sidebar. Its pages show as tabs under the top bar when there are several. */
export type Section = { id: SectionId; icon: LucideIcon; pages: NavId[] };

export const SECTIONS: Record<Mode, Section[]> = {
  export: [
    { id: "today", icon: Home, pages: ["home"] },
    { id: "markets", icon: Globe2, pages: ["sell", "buy", "watchlist", "explore"] },
    { id: "buyers", icon: Users, pages: ["check", "tenders"] },
    { id: "deals", icon: BriefcaseBusiness, pages: ["pipeline", "quotes", "shipments"] },
  ],
  amazon: [
    { id: "today", icon: Home, pages: ["home"] },
    { id: "ideas", icon: Lightbulb, pages: ["ideas"] },
    { id: "calculator", icon: Calculator, pages: ["amazon"] },
    { id: "suppliers", icon: PackageSearch, pages: ["buy"] },
  ],
};

/** Tab labels where the page's own menu name is too short out of context. */
export const TAB_LABEL: Partial<Record<NavId, "tabSell" | "tabBuy" | "tabDeals">> = {
  sell: "tabSell",
  buy: "tabBuy",
  pipeline: "tabDeals",
};

const BY_ID = new Map(NAV.map((item) => [item.id, item]));
export const page = (id: NavId): NavItem => BY_ID.get(id)!;
export const sectionHref = (section: Section): string => page(section.pages[0]).href;

/** Paths that only make sense in one mode switch the menu to it. */
export function modeForPath(path: string): Mode | null {
  if (path.startsWith("/app/ideas") || path.startsWith("/app/fba")) return "amazon";
  const exportOnly = [
    "/app/markets",
    "/app/watchlist",
    "/app/browse",
    "/app/check",
    "/app/tenders",
    "/app/pipeline",
    "/app/quotes",
    "/app/shipments",
  ];
  return exportOnly.some((prefix) => path.startsWith(prefix)) ? "export" : null;
}

/** The sidebar place a path belongs to, in the given mode. */
export function activeSection(path: string, mode: Mode): Section | undefined {
  const href = activeHref(path);
  return SECTIONS[mode].find((section) => section.pages.some((id) => page(id).href === href));
}

export const LEARN: NavItem = {
  id: "learn",
  href: "/app/learn",
  label: "Trade terms",
  icon: BookOpen,
  hint: "Duty, FOB, HS code… in plain words",
};

export const SETTINGS: NavItem = {
  id: "settings",
  href: "/app/settings",
  label: "Settings",
  icon: Settings,
  hint: "Profile, business and appearance",
};

/** Admins only: shown when /auth/me says is_admin (the API also refuses everyone else). */
export const USAGE: NavItem = {
  id: "usage",
  href: "/app/admin",
  label: "Users & visitors",
  icon: BarChart3,
  hint: "Users, visitors, sign-ups and feature use",
};

/** The section a path belongs to ("/app/markets/630260/DEU" -> Sell). */
export function activeHref(path: string): string | undefined {
  const match = [...NAV, LEARN, SETTINGS, USAGE]
    .filter((item) => item.href !== "/app" && path.startsWith(item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.href ?? (path === "/app" ? "/app" : undefined);
}
