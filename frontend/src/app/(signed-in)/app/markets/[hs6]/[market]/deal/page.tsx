import type { Metadata } from "next";
import { Suspense } from "react";

import { DealRedirect } from "@/components/markets/deal-redirect";
import { Loading } from "@/components/views/states";

// Renders after the session check: see (signed-in)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Deal sheet · Whitespace" };

/** The deal sheet now lives on the market page; old and shared links still land on it. */
export default function DealSheetPage({ params }: PageProps<"/app/markets/[hs6]/[market]/deal">) {
  return (
    <Suspense fallback={<Loading />}>
      <DealRedirect params={params} />
    </Suspense>
  );
}
