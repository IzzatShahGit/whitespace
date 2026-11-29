"use client";

import {
  AlarmClock,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ExternalLink,
  Globe,
  History,
  KanbanSquare,
  MailOpen,
  MessagesSquare,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";

import { ContactCheck, VerdictBadge } from "@/components/checks/buyer-check";
import { replaceSearchParams } from "@/components/markets/url-state";
import { Conversation } from "@/components/pipeline/conversation";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, Page, PageHeader } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty";
import { inputClass } from "@/components/ui/field";
import { Tabs } from "@/components/ui/tabs";
import { useThread } from "@/lib/api/outreach";
import {
  type Contact,
  sameCompany,
  type Stage,
  useContactEvents,
  usePipeline,
  useRemoveContact,
  useUpdateContact,
} from "@/lib/api/pipeline";
import { type QuoteSummary, useQuotes } from "@/lib/api/quotes";
import { type ShipmentSummary, useShipments } from "@/lib/api/shipments";
import { capitalize, money } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/time";

type Filter = "needs" | "active" | "closed";
type Panel = "emails" | "check" | "notes";
const FILTERS: Filter[] = ["needs", "active", "closed"];
const ACTIVE: Stage[] = ["to_contact", "emailed", "replied", "samples", "negotiating"];
/** The stages a deal moves through, in order; "lost" sits outside the line. */
const FLOW: Stage[] = ["to_contact", "emailed", "replied", "samples", "negotiating", "won"];
const needsYou = (c: Contact) => c.due || c.reply_waiting;
const matches = (c: Contact, f: Filter) =>
  f === "needs"
    ? needsYou(c)
    : f === "active"
      ? ACTIVE.includes(c.stage)
      : !ACTIVE.includes(c.stage);

const fmtDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** Today plus n days, as the yyyy-mm-dd the API stores. */
function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** One compact row: who, where, stage, and why it needs you. */
function Row({ contact, selected }: { contact: Contact; selected: boolean }) {
  const t = useT();
  return (
    <li>
      <button
        type="button"
        onClick={() => replaceSearchParams({ contact: contact.id })}
        aria-current={selected ? "true" : undefined}
        className={`relative flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors ${
          selected ? "bg-surface-2" : "hover:bg-surface-2"
        }`}
      >
        {selected && (
          <span aria-hidden className="absolute top-3 bottom-3 left-0 w-[3px] bg-accent" />
        )}
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-sm font-semibold text-fg">
            {contact.name}
          </span>
          <span className="block truncate text-xs text-muted">
            {capitalize(contact.product_name)} · {contact.market_name}
          </span>
          <span className="label-mono mt-1.5 block text-subtle">
            {t(`pipeline.stages.${contact.stage}`)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 text-xs">
          {contact.reply_waiting ? (
            <span className="inline-flex items-center gap-1 font-semibold text-accent-strong">
              <MailOpen className="h-3 w-3" aria-hidden /> {t("outreach.replyWaiting")}
            </span>
          ) : contact.due && contact.follow_up_on ? (
            <span className="inline-flex items-center gap-1 font-medium text-caution">
              <AlarmClock className="h-3 w-3" aria-hidden /> {fmtDay(contact.follow_up_on)}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

function Events({ id }: { id: string }) {
  const events = useContactEvents(id);
  if (events.isPending) return <Skeleton className="h-12" />;
  return (
    <ol className="flex flex-col gap-1.5 text-xs text-muted">
      {(events.data ?? []).map((e, i) => (
        <li key={i} className="flex justify-between gap-3">
          <span>{e.detail}</span>
          <span className="shrink-0 text-subtle">{timeAgo(e.created_at)}</span>
        </li>
      ))}
    </ol>
  );
}

function Notes({ contact }: { contact: Contact }) {
  const t = useT();
  const id = useId();
  const update = useUpdateContact();
  const [note, setNote] = useState(contact.note ?? "");
  // A newer version from the server (another tab, or a reload after a conflict) wins.
  const [synced, setSynced] = useState(contact.version);
  if (synced !== contact.version) {
    setSynced(contact.version);
    setNote(contact.note ?? "");
  }
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-xs text-muted" htmlFor={`${id}-note`}>
        {t("pipeline.note")}
        <textarea
          id={`${id}-note`}
          value={note}
          rows={3}
          maxLength={2000}
          dir="auto"
          placeholder={t("pipeline.notePlaceholder")}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() =>
            note !== (contact.note ?? "") &&
            update.mutate({ id: contact.id, version: contact.version, note })
          }
          className={`${inputClass} h-auto py-2.5 text-sm`}
        />
      </label>
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
          <History className="h-3.5 w-3.5" aria-hidden /> {t("pipeline.history")}
        </p>
        <Events id={contact.id} />
      </div>
    </div>
  );
}

/** Where the deal stands, as a line you can click; "lost" is a separate switch. */
function StageLine({
  contact,
  busy,
  onPick,
}: {
  contact: Contact;
  busy: boolean;
  onPick: (stage: Stage) => void;
}) {
  const t = useT();
  const now = FLOW.indexOf(contact.stage);
  const lost = contact.stage === "lost";
  return (
    <div className="flex flex-col gap-2">
      <ol
        aria-label={t("pipeline.stage")}
        className="grid grid-cols-3 gap-x-1 gap-y-3 sm:grid-cols-6"
      >
        {FLOW.map((stage, i) => {
          const state = lost ? "later" : i < now ? "done" : i === now ? "now" : "later";
          return (
            <li key={stage} className="min-w-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick(stage)}
                aria-current={state === "now" ? "step" : undefined}
                className="group block w-full text-left disabled:opacity-60"
              >
                <span
                  aria-hidden
                  className={`block h-[3px] ${
                    state === "done" ? "bg-fg" : state === "now" ? "bg-accent" : "bg-line"
                  }`}
                />
                <span
                  className={`label-mono mt-2 block truncate ${
                    state === "now" ? "text-fg" : "text-muted group-hover:text-fg"
                  }`}
                >
                  {t(`pipeline.stages.${stage}`)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        disabled={busy}
        onClick={() => onPick(lost ? "to_contact" : "lost")}
        className="self-start text-xs text-subtle hover:text-fg"
      >
        {lost ? t("deals.reopen") : t("deals.markLost")}
      </button>
    </div>
  );
}

/** A next step: a link (quote, papers) or one of the tabs below (emails, check). */
type Step = {
  key: string;
  done: boolean;
  title: string;
  hint: string;
  label: string;
  href?: string;
  panel?: Panel;
};

/**
 * What the buyer asked for (read from their latest reply, each ask quoting their words),
 * then the next steps in order. Only the first open step gets the orange button.
 */
function NextActions({
  contact,
  quote,
  shipment,
  open,
}: {
  contact: Contact;
  quote: QuoteSummary | undefined;
  shipment: ShipmentSummary | undefined;
  open: (panel: Panel) => void;
}) {
  const t = useT();
  const thread = useThread(contact.id);
  const lastReply = [...(thread.data?.messages ?? [])]
    .reverse()
    .find((m) => m.direction === "in" && m.analysis);
  const reading = contact.reply_waiting ? lastReply?.analysis : undefined;
  const selling = contact.side !== "suppliers";
  const quoteHref = `/app/quotes/new?${new URLSearchParams({
    hs6: contact.hs6,
    market: contact.market,
    buyer: contact.name,
    contact: contact.id,
  })}`;

  const email: Step = {
    key: "email",
    done: !contact.reply_waiting && contact.emails > 0 && contact.stage !== "to_contact",
    title: contact.reply_waiting
      ? t("deals.replyNow", { company: contact.name })
      : contact.emails
        ? t("deals.emailNext")
        : t("deals.emailFirst"),
    hint: t("deals.emailHint"),
    label: t("deals.write"),
    panel: "emails",
  };
  const check: Step = {
    key: "check",
    done: Boolean(contact.check_verdict),
    title: t("deals.check"),
    hint: t("deals.checkHint"),
    label: contact.check_verdict ? t("deals.open") : t("deals.checkNow"),
    panel: "check",
  };
  const quoteStep: Step = {
    key: "quote",
    done: Boolean(quote),
    title: quote ? t("deals.quoteMade", { number: quote.number }) : t("deals.quote"),
    hint: t("deals.quoteHint"),
    label: quote ? t("deals.open") : t("pipeline.makeQuote"),
    href: quote ? `/app/quotes/${quote.id}` : quoteHref,
  };
  const shipStep: Step = {
    key: "ship",
    done: Boolean(shipment),
    title: shipment ? t("deals.shipMade", { number: shipment.invoice_number }) : t("deals.ship"),
    hint: t("deals.shipHint"),
    label: shipment ? t("deals.open") : t("deals.prepare"),
    href: shipment
      ? `/app/shipments/${shipment.id}`
      : quote
        ? `/app/quotes/${quote.id}`
        : quoteHref,
  };
  // A new contact starts with an email; once talking, check them before quoting.
  const steps: Step[] = !contact.emails
    ? [email, check, ...(selling ? [quoteStep] : [])]
    : [check, ...(selling ? [quoteStep] : []), email];
  if (selling && contact.stage === "won") steps.push(shipStep);
  const first = steps.findIndex((s) => !s.done);

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-surface-2 p-4 sm:p-5">
      {reading && (reading.asks.length > 0 || reading.deadline) && (
        <div>
          <p className="label-mono text-muted">{t("deals.theyAsked")}</p>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {reading.asks.map((ask, i) => (
              <li key={i} className="flex gap-3">
                <span className="label-mono w-5 shrink-0 pt-0.5 text-accent-strong">0{i + 1}</span>
                <span dir="auto">
                  <span className="font-semibold">{ask.detail}</span>
                  {ask.quote && <span className="text-muted"> “{ask.quote}”</span>}
                </span>
              </li>
            ))}
            {reading.deadline && (
              <li className="flex gap-3">
                <span className="label-mono w-5 shrink-0 pt-0.5 text-accent-strong">!</span>
                <span className="font-semibold">
                  {t("deals.deadline", { when: reading.deadline })}
                </span>
              </li>
            )}
          </ul>
        </div>
      )}
      <div>
        <p className="label-mono text-muted">{t("deals.doNext")}</p>
        <ol className="mt-3 flex flex-col gap-2">
          {steps.map((step, i) => {
            const primary = i === first;
            const variant = primary ? "primary" : "secondary";
            return (
              <li
                key={step.key}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3"
              >
                <span
                  aria-hidden
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-xs font-semibold ${
                    step.done
                      ? "bg-fg text-canvas"
                      : primary
                        ? "bg-accent text-on-accent"
                        : "border border-line-strong text-muted"
                  }`}
                >
                  {step.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 basis-40">
                  <span className={`block text-sm font-semibold ${step.done ? "text-muted" : ""}`}>
                    {step.title}
                  </span>
                  {!step.done && <span className="block text-xs text-muted">{step.hint}</span>}
                </span>
                {step.panel ? (
                  <Button size="sm" variant={variant} onClick={() => open(step.panel!)}>
                    {step.label}
                  </Button>
                ) : (
                  <ButtonLink href={step.href!} size="sm" variant={variant}>
                    {step.label} <ArrowRight />
                  </ButtonLink>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** One-tap reminders instead of a date box; a picker stays for any other day. */
function FollowUp({
  contact,
  busy,
  onPick,
}: {
  contact: Contact;
  busy: boolean;
  onPick: (date: string | null) => void;
}) {
  const t = useT();
  const id = useId();
  const options = [
    { label: t("deals.tomorrow"), date: inDays(1) },
    { label: t("deals.in3"), date: inDays(3) },
    { label: t("deals.nextWeek"), date: inDays(7) },
  ];
  return (
    <div className="flex flex-col gap-2">
      <p className="label-mono text-muted">{t("deals.followUp")}</p>
      <div className="flex flex-wrap items-center gap-2">
        {options.map((o) => {
          const on = contact.follow_up_on === o.date;
          return (
            <button
              key={o.label}
              type="button"
              disabled={busy}
              aria-pressed={on}
              onClick={() => onPick(o.date)}
              className={`h-9 rounded-lg border px-3 text-sm transition-colors disabled:opacity-60 ${
                on
                  ? "border-fg bg-fg font-semibold text-canvas"
                  : "border-line hover:border-line-strong"
              }`}
            >
              {o.label}
            </button>
          );
        })}
        <label htmlFor={`${id}-date`} className="sr-only">
          {t("pipeline.followUpOn")}
        </label>
        <input
          id={`${id}-date`}
          type="date"
          value={contact.follow_up_on ?? ""}
          disabled={busy}
          onChange={(e) => onPick(e.target.value || null)}
          className="h-9 w-40 rounded-lg border border-line bg-surface px-2.5 text-sm text-fg outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60"
        />
        {contact.follow_up_on && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onPick(null)}
            className="text-xs text-subtle hover:text-fg"
          >
            {t("deals.clear")}
          </button>
        )}
      </div>
      <p className="text-xs text-muted">
        {contact.follow_up_on
          ? t("deals.remindOn", { date: fmtDay(contact.follow_up_on) })
          : t("deals.noReminder")}
      </p>
    </div>
  );
}

/** The papers for this deal in one strip: the check, its quotes, its shipping documents. */
function DealFile({
  contact,
  quotes,
  shipments,
  onCheck,
}: {
  contact: Contact;
  quotes: QuoteSummary[];
  shipments: ShipmentSummary[];
  onCheck: () => void;
}) {
  const t = useT();
  const cell = "flex min-w-0 flex-col gap-1.5 bg-surface p-4";
  return (
    <div>
      <p className="label-mono mb-2 text-muted">{t("deals.file")}</p>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
        <div className={cell}>
          <span className="text-xs text-muted">{t("deals.buyerCheck")}</span>
          {contact.check_verdict ? (
            <span>
              <VerdictBadge verdict={contact.check_verdict} />
            </span>
          ) : (
            <button
              type="button"
              onClick={onCheck}
              className="self-start text-sm font-semibold text-brand hover:underline"
            >
              {t("deals.notRun")}
            </button>
          )}
        </div>
        <div className={cell}>
          <span className="text-xs text-muted">{t("deals.quotes")}</span>
          {quotes.length ? (
            quotes.map((q) => (
              <Link
                key={q.id}
                href={`/app/quotes/${q.id}`}
                className="truncate text-sm font-semibold text-brand hover:underline"
              >
                {q.number} · {money(q.total_usd)}
              </Link>
            ))
          ) : (
            <span className="text-sm text-subtle">{t("deals.noneYet")}</span>
          )}
        </div>
        <div className={cell}>
          <span className="text-xs text-muted">{t("deals.shipping")}</span>
          {shipments.length ? (
            shipments.map((s) => (
              <Link
                key={s.id}
                href={`/app/shipments/${s.id}`}
                className="truncate text-sm font-semibold text-brand hover:underline"
              >
                {s.invoice_number}
              </Link>
            ))
          ) : (
            <span className="text-sm text-subtle">{t("deals.afterQuote")}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** One deal: where it stands, what to do next, its papers, then the emails, check and notes. */
function Detail({
  contact,
  quotes,
  shipments,
  onBack,
}: {
  contact: Contact;
  quotes: QuoteSummary[];
  shipments: ShipmentSummary[];
  onBack: () => void;
}) {
  const t = useT();
  const update = useUpdateContact();
  const remove = useRemoveContact();
  const [panel, setPanel] = useState<Panel>("emails");
  const work = useRef<HTMLDivElement>(null);
  const market = `/app/markets/${contact.hs6}/${contact.market}`;
  const save = (body: Partial<Pick<Contact, "stage" | "follow_up_on">>) =>
    update.mutate({ id: contact.id, version: contact.version, ...body });
  const open = (next: Panel) => {
    setPanel(next);
    requestAnimationFrame(() =>
      work.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const latestQuote = quotes[0];
  const shipment = shipments[0];

  return (
    <section className="flex flex-col rounded-2xl border border-line bg-surface">
      <header className="flex flex-col gap-3 border-b border-line p-5 sm:p-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 self-start text-sm text-muted hover:text-fg lg:hidden"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t("deals.title")}
        </button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 dir="auto" className="font-display text-2xl font-bold sm:text-[1.7rem]">
              {contact.name}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {capitalize(contact.product_name)} · {contact.market_name}
              {contact.city ? ` · ${contact.city}` : ""}
              {contact.side === "suppliers" ? " · supplier" : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <Link
              href={market}
              className="inline-flex items-center gap-1 text-brand hover:underline"
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden /> {t("pipeline.marketAndEmail")}
            </Link>
            {contact.website && (
              <a
                href={contact.website}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 text-muted hover:text-fg"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden /> {t("pipeline.website")}
              </a>
            )}
            {contact.source_url && (
              <a
                href={contact.source_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 text-muted hover:text-fg"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {t("pipeline.foundAt")}
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-6 p-5 sm:p-6">
        <StageLine contact={contact} busy={update.isPending} onPick={(stage) => save({ stage })} />
        {update.isError && (
          <p role="alert" className="text-xs text-negative">
            {update.error.message}
          </p>
        )}
        <NextActions contact={contact} quote={latestQuote} shipment={shipment} open={open} />
        {ACTIVE.includes(contact.stage) && (
          <FollowUp
            contact={contact}
            busy={update.isPending}
            onPick={(date) => save({ follow_up_on: date })}
          />
        )}
        <DealFile
          contact={contact}
          quotes={quotes}
          shipments={shipments}
          onCheck={() => open("check")}
        />

        <div ref={work} className="flex scroll-mt-24 flex-col gap-4">
          <Tabs
            label={contact.name}
            value={panel}
            onChange={setPanel}
            items={[
              {
                value: "emails" as Panel,
                icon: <MessagesSquare />,
                label: contact.emails
                  ? t("outreach.emails", { count: contact.emails })
                  : t("outreach.writeEmail"),
              },
              { value: "check" as Panel, icon: <ShieldCheck />, label: t("checks.cardResult") },
              { value: "notes" as Panel, icon: <History />, label: t("pipeline.notesTab") },
            ]}
          />
          {panel === "emails" && <Conversation contact={contact} />}
          {panel === "check" && <ContactCheck contact={contact} />}
          {panel === "notes" && <Notes key={contact.id} contact={contact} />}
        </div>

        <button
          type="button"
          onClick={() => {
            if (window.confirm(t("pipeline.removeConfirm", { name: contact.name }))) {
              remove.mutate(contact.id);
              onBack();
            }
          }}
          className="inline-flex items-center gap-1 self-end text-xs text-subtle hover:text-negative"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden /> {t("common.remove")}
        </button>
      </div>
    </section>
  );
}

/** Every deal: a list on the left, the chosen one on the right (on phones, the list first;
 * choosing a deal opens it full width). Quotes and shipping papers attach to their deal. */
export function PipelineView() {
  const t = useT();
  const pipeline = usePipeline();
  const quotes = useQuotes();
  const shipments = useShipments();
  const search = useSearchParams();
  const focus = search.get("contact");
  const contacts = useMemo(() => pipeline.data ?? [], [pipeline.data]);
  const count = (f: Filter) => contacts.filter((c) => matches(c, f)).length;
  const asked = search.get("show") as Filter | null;
  const filter: Filter =
    asked && FILTERS.includes(asked) ? asked : count("needs") ? "needs" : "active";
  const shown = contacts
    .filter((c) => matches(c, filter))
    .sort((a, b) =>
      needsYou(a) !== needsYou(b)
        ? Number(needsYou(b)) - Number(needsYou(a))
        : (a.follow_up_on ?? "9999").localeCompare(b.follow_up_on ?? "9999"),
    );
  const selected = contacts.find((c) => c.id === focus) ?? null;
  const open = selected ?? shown[0] ?? null;
  const dealQuotes = open ? (quotes.data ?? []).filter((q) => q.contact_id === open.id) : [];
  // Shipments carry the buyer's name, not the deal: match it like the pipeline matches companies.
  const dealShipments = open
    ? (shipments.data ?? []).filter(
        (s) => s.market === open.market && sameCompany(s.buyer_name, open.name),
      )
    : [];

  return (
    <Page>
      <PageHeader
        title={t("deals.title")}
        description={t("deals.description")}
        actions={
          <ButtonLink href="/app/markets" variant="secondary">
            <Building2 /> {t("pipeline.findCompanies")}
          </ButtonLink>
        }
      />
      {pipeline.isPending ? (
        <Skeleton className="h-96" />
      ) : contacts.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<KanbanSquare />}
            title={t("pipeline.emptyTitle")}
            action={
              <ButtonLink href="/app/markets" variant="primary">
                {t("pipeline.findBuyers")}
              </ButtonLink>
            }
          >
            {t("pipeline.emptyBody")}
          </EmptyState>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
          <section
            aria-label={t("deals.title")}
            className={`flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 lg:sticky lg:top-32 ${selected ? "max-lg:hidden" : ""}`}
          >
            <div
              role="group"
              aria-label={t("pipeline.show")}
              className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1"
            >
              {FILTERS.map((f) => {
                const on = f === filter;
                const key =
                  f === "needs"
                    ? "pipeline.needsYou"
                    : f === "active"
                      ? "pipeline.active"
                      : "pipeline.closed";
                return (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={on}
                    onClick={() => replaceSearchParams({ show: f })}
                    className={`h-8 truncate rounded-[4px] px-1.5 text-xs font-medium transition-colors ${
                      on ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg"
                    }`}
                  >
                    {t(key, { count: count(f) })}
                  </button>
                );
              })}
            </div>
            {shown.length ? (
              <ul className="flex flex-col gap-0.5">
                {shown.map((c) => (
                  <Row key={c.id} contact={c} selected={c.id === open?.id} />
                ))}
              </ul>
            ) : (
              <p className="px-3 py-6 text-center text-sm text-muted">
                {filter === "needs" ? t("pipeline.nothingDue") : t("pipeline.nothingActive")}
              </p>
            )}
          </section>
          {open && (
            <div className={selected ? "" : "max-lg:hidden"}>
              <Detail
                key={open.id}
                contact={open}
                quotes={dealQuotes}
                shipments={dealShipments}
                onBack={() => replaceSearchParams({ contact: null })}
              />
            </div>
          )}
        </div>
      )}
    </Page>
  );
}
