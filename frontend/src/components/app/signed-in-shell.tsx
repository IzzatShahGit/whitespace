"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useState } from "react";

import { AskPanel } from "@/components/chat/ask-panel";
import { CommandPalette } from "@/components/shell/command-palette";
import { MobileTabs, SectionTabs, Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { NotificationsBell } from "@/components/watch/notifications-bell";
import { Loading } from "@/components/views/states";
import { ApiError, useMe } from "@/lib/api/queries";
import { useLocale } from "@/lib/i18n";
import { isLocale } from "@/lib/i18n/locales";

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        // Retry network blips and server errors, never "not found" or "not allowed".
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      },
    },
  });
}

function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  const { locale, setLocale } = useLocale();
  const saved = me.data?.locale;

  // The account's language wins over this device's (set once per sign-in load).
  useEffect(() => {
    if (isLocale(saved) && saved !== locale) setLocale(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the account's value arrives
  }, [saved]);

  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  if (!me.data) {
    return (
      <Loading
        label={me.isError && !signedOut ? "Couldn't reach Whitespace. Please refresh." : undefined}
      />
    );
  }
  // Onboarding is a focused, full-screen flow: no navigation around it.
  if (pathname.startsWith("/onboarding")) return <>{children}</>;
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={me.data} actions={<NotificationsBell />} />
        <SectionTabs />
        <div className="flex flex-1 flex-col pb-20 lg:pb-0">{children}</div>
      </div>
      <MobileTabs />
      <CommandPalette />
      <AskPanel />
    </div>
  );
}

/**
 * Everything behind sign-in: data cache, session check, header.
 * Rendered in the browser; the Suspense boundary lets the URL-reading hooks
 * (pathname, search params) work on routes whose params are only known at request time.
 */
export function SignedInShell({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
  return (
    <QueryClientProvider client={client}>
      <Suspense fallback={<Loading />}>
        <SessionGate>{children}</SessionGate>
      </Suspense>
    </QueryClientProvider>
  );
}
