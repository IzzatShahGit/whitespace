"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { setMode, useMode } from "@/components/shell/mode";
import {
  activeHref,
  activeSection,
  LEARN,
  type Mode,
  type NavItem,
  page,
  type Section,
  SECTIONS,
  sectionHref,
  SETTINGS,
  TAB_LABEL,
  USAGE,
} from "@/components/shell/nav";
import { useChatSuggestions, useMe } from "@/lib/api/queries";
import { useT } from "@/lib/i18n";

function UsageMeter() {
  const t = useT();
  const usage = useChatSuggestions();
  if (!usage.data) return null;
  return (
    <Link
      href="/app/ask"
      className="px-3 py-1 text-xs text-side-muted transition-colors hover:text-side-fg"
    >
      {t("shell.aiLeft", { count: usage.data.remaining_today })}
    </Link>
  );
}

const itemClass = (active: boolean) =>
  `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${
    active
      ? "bg-side-raised font-medium text-side-fg"
      : "text-side-muted hover:bg-side-raised/60 hover:text-side-fg"
  }`;

/** The orange bar marking where you are. */
function Marker({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 ${active ? "bg-accent" : "bg-transparent"}`}
    />
  );
}

function SectionLink({ section, active }: { section: Section; active: boolean }) {
  const t = useT();
  const Icon = section.icon;
  return (
    <Link
      href={sectionHref(section)}
      aria-current={active ? "page" : undefined}
      className={itemClass(active)}
    >
      <Marker active={active} />
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      {t(`nav.${section.id}`)}
    </Link>
  );
}

function PageLink({ item, active }: { item: NavItem; active: boolean }) {
  const t = useT();
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
      <Marker active={active} />
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      {t(`nav.${item.id}`)}
    </Link>
  );
}

/** Export or Amazon: switching shows that menu and opens its first page. */
export function ModeSwitch({ variant = "side" }: { variant?: "side" | "bar" }) {
  const t = useT();
  const mode = useMode();
  const router = useRouter();
  const side = variant === "side";
  const options: { value: Mode; label: "nav.modeExport" | "nav.modeAmazon"; home: string }[] = [
    { value: "export", label: "nav.modeExport", home: "/app" },
    { value: "amazon", label: "nav.modeAmazon", home: "/app/ideas" },
  ];
  return (
    <div
      role="group"
      aria-label={t("nav.mode")}
      className={`grid grid-cols-2 overflow-hidden rounded-lg border ${side ? "border-side-line" : "border-line"}`}
    >
      {options.map((option) => {
        const on = mode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              setMode(option.value);
              if (!on) router.push(option.home);
            }}
            className={`label-mono h-8 px-3 transition-colors ${
              on
                ? side
                  ? "bg-side-fg text-side"
                  : "bg-fg text-canvas"
                : side
                  ? "text-side-muted hover:text-side-fg"
                  : "text-muted hover:text-fg"
            }`}
          >
            {t(option.label)}
          </button>
        );
      })}
    </div>
  );
}

/** Desktop navigation on the dark frame: four places per mode, the current one marked in orange. */
export function Sidebar() {
  const pathname = usePathname();
  const mode = useMode();
  const current = activeHref(pathname);
  const section = activeSection(pathname, mode);
  const isAdmin = useMe().data?.is_admin === true;
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto bg-side px-3 py-4 text-side-fg lg:flex">
      <div className="px-2 pb-5">
        <Logo href="/app" inverse />
      </div>
      <div className="px-1 pb-5">
        <ModeSwitch />
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
        {SECTIONS[mode].map((item) => (
          <SectionLink key={item.id} section={item} active={section?.id === item.id} />
        ))}
      </nav>
      <div className="flex flex-col gap-0.5 border-t border-side-line pt-3">
        <UsageMeter />
        {isAdmin && <PageLink item={USAGE} active={current === USAGE.href} />}
        <PageLink item={LEARN} active={current === LEARN.href} />
        <PageLink item={SETTINGS} active={current === SETTINGS.href} />
      </div>
    </aside>
  );
}

/** Under the top bar: the pages of the current place (e.g. Markets: where to sell, where to buy…). */
export function SectionTabs() {
  const t = useT();
  const pathname = usePathname();
  const mode = useMode();
  const section = activeSection(pathname, mode);
  if (!section || section.pages.length < 2) return null;
  const current = activeHref(pathname);
  return (
    <nav aria-label={t(`nav.${section.id}`)} className="border-b border-line bg-surface">
      <div className="flex gap-6 overflow-x-auto px-4 sm:px-6 xl:px-10">
        {section.pages.map((id) => {
          const item = page(id);
          const active = current === item.href;
          const label = TAB_LABEL[id];
          return (
            <Link
              key={id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-11 shrink-0 items-center text-sm whitespace-nowrap transition-colors ${
                active
                  ? "font-semibold text-fg after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent"
                  : "text-muted hover:text-fg"
              }`}
            >
              {t(label ? `nav.${label}` : `nav.${id}`)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Phones: four places and Ask in the middle, on the same dark frame as the desktop sidebar. */
export function MobileTabs() {
  const t = useT();
  const pathname = usePathname();
  const mode = useMode();
  const section = activeSection(pathname, mode);
  const places = SECTIONS[mode];
  const slots: (Section | "ask")[] = [places[0], places[1], "ask", places[2], places[3]];
  const tabClass = (active: boolean) =>
    `relative flex min-h-14 w-full flex-col items-center justify-center gap-1 px-1 text-xs transition-colors ${
      active ? "text-side-fg" : "text-side-muted"
    }`;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 bg-side pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-5 items-end">
        {slots.map((slot) => {
          if (slot === "ask") {
            const active = pathname.startsWith("/app/ask");
            return (
              <li key="ask" className="flex justify-center">
                <Link
                  href="/app/ask"
                  aria-current={active ? "page" : undefined}
                  className={tabClass(active)}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-action text-on-action">
                    <Sparkles className="h-4 w-4" strokeWidth={2} />
                  </span>
                  {t("nav.askAi")}
                </Link>
              </li>
            );
          }
          const active = section?.id === slot.id;
          const Icon = slot.icon;
          return (
            <li key={slot.id} className="flex justify-center">
              <Link
                href={sectionHref(slot)}
                aria-current={active ? "page" : undefined}
                className={tabClass(active)}
              >
                {active && (
                  <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] bg-accent" />
                )}
                <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
                <span className="max-w-full truncate">
                  {t(
                    slot.id === "ideas"
                      ? "nav.ideasShort"
                      : slot.id === "calculator"
                        ? "nav.calculatorShort"
                        : `nav.${slot.id}`,
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
