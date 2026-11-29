"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect } from "react";

import { Loading } from "@/components/views/states";

/** /markets/[hs6]/[market]/deal → the market page's "Your money", keeping ?price=&n=&ship=. */
export function DealRedirect({ params }: { params: Promise<{ hs6: string; market: string }> }) {
  const { hs6, market } = use(params);
  const search = useSearchParams();
  const router = useRouter();
  const query = new URLSearchParams(search);
  query.set("tab", "prices"); // the market page jumps to "Your money"
  const target = `/app/markets/${hs6}/${market}?${query}`;
  useEffect(() => {
    router.replace(target);
  }, [router, target]);
  return <Loading />;
}
