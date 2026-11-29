"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Plus, Sprout } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { VerdictMark } from "@/components/markets/verdict";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { useGrowRange } from "@/lib/api/grow";
import { type Profile, useSaveProfile } from "@/lib/api/queries";
import { capitalize, money, shortProductName } from "@/lib/format";

const MAX_PRODUCTS = 5;

/** "Grow your range": close relatives of what the user sells, one click to add. */
export function GrowRange({ profile }: { profile: Profile }) {
  const ideas = useGrowRange(true);
  const save = useSaveProfile();
  const client = useQueryClient();
  const [all, setAll] = useState(false);
  const full = profile.products.length >= MAX_PRODUCTS;
  if (!ideas.data?.ideas.length) return null;

  function add(hs6: string) {
    save.mutate(
      {
        exporter: profile.exporter.code,
        role: profile.role,
        goal: profile.goal,
        products: [...profile.products.map((p) => p.hs6), hs6],
        current_markets: profile.current_markets.map((c) => c.code),
      },
      { onSuccess: () => void client.invalidateQueries({ queryKey: ["grow"] }) },
    );
  }

  const more = ideas.data.ideas.length - 3;
  return (
    <Card className="rise-in flex flex-col gap-4 p-5 sm:p-6">
      <CardHeader
        icon={<Sprout />}
        action={
          more > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setAll((a) => !a)}>
              {all ? "Show fewer" : `${more} more`}
            </Button>
          ) : undefined
        }
        title="Grow your range"
        description={`Products close to yours that ${profile.exporter.name} already exports competitively, and where they sell best.`}
      />
      <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
        {ideas.data.ideas.slice(0, all ? undefined : 3).map((idea) => (
          <li key={idea.product.hs6} className="flex min-w-0 flex-col gap-3 bg-surface p-4">
            <Link href={`/app/markets/${idea.product.hs6}`} className="group flex flex-col gap-1">
              <span className="font-semibold group-hover:text-brand">
                {capitalize(idea.product.name)}
              </span>
              <span className="line-clamp-2 text-xs text-subtle" title={idea.product.description}>
                {shortProductName(idea.product.description)} · HS {idea.product.hs6}
              </span>
            </Link>
            <dl className="flex flex-col gap-1.5 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="label-mono text-muted">Best market</dt>
                <dd className="truncate font-medium">
                  {idea.top.market.name}{" "}
                  <span className="text-xs font-normal text-muted tabular-nums">
                    {money(idea.top.market_imports_usd)}
                  </span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="label-mono text-muted">Verdict</dt>
                <dd>
                  <VerdictMark verdict={idea.top.verdict} />
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="label-mono text-muted">Strong in</dt>
                <dd className="text-muted tabular-nums">
                  {idea.strong_markets} of {idea.markets} markets
                </dd>
              </div>
            </dl>
            <div className="mt-auto flex items-center justify-between gap-2 pt-1">
              {idea.same_family ? (
                <span className="label-mono text-subtle">Same family as yours</span>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={full || save.isPending}
                title={full ? `You can track up to ${MAX_PRODUCTS} products` : undefined}
                onClick={() => add(idea.product.hs6)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline disabled:text-subtle disabled:no-underline"
              >
                <Plus className="h-4 w-4" /> Add to my products
              </button>
            </div>
          </li>
        ))}
      </ul>
      {save.error && <p className="text-sm text-negative">{save.error.message}</p>}
    </Card>
  );
}
