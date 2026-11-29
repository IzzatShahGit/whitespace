"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { ChatView } from "@/components/chat/chat-view";
import { urduFont } from "@/components/chat/urdu-font";

const OPEN_EVENT = "ws:open-ask";

/** Open the AI guide beside the current page, optionally with a question ready to send. */
export function openAsk(question?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: question ?? "" }));
}

/**
 * Ask AI as a panel on the right of any page (⌘J or the top bar), so a question about a
 * market doesn't lose the market. The conversation stays while it's closed; the full page
 * (/app/ask) is one click away and keeps going from the same conversation.
 */
export function AskPanel() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false); // mount the chat on first use only
  const [question, setQuestion] = useState("");
  const [session, setSession] = useState(0);

  useEffect(() => {
    function onOpen(event: Event) {
      const asked = (event as CustomEvent<string>).detail;
      if (asked) {
        setQuestion(asked);
        setSession((s) => s + 1); // a new question starts a fresh conversation
      }
      setOpened(true);
      setOpen(true);
    }
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setOpened(true);
        setOpen((o) => !o);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (pathname.startsWith("/app/ask")) return null; // the full page is already open
  return (
    <aside
      role="dialog"
      aria-label="Ask AI"
      inert={!open}
      className={`${urduFont.variable} fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-canvas shadow-pop transition-transform duration-200 ease-out motion-reduce:transition-none sm:w-[28rem] ${
        open ? "translate-x-0" : "pointer-events-none translate-x-full"
      }`}
    >
      {opened && (
        <ChatView key={session} mode="panel" initial={question} onClose={() => setOpen(false)} />
      )}
    </aside>
  );
}
