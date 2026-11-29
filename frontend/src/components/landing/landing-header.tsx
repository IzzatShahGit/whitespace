import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

const LINKS = [
  // "/#…" so the anchors also work from other public pages (e.g. the FBA calculator).
  { href: "/#gap", label: "Why" },
  { href: "/#product", label: "Product" },
  { href: "/#data", label: "The data" },
  { href: "/amazon-best-sellers", label: "Amazon sellers" },
];

/** Signed-out header on the dark frame: the brand, four links, and the two ways in. */
export function LandingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-side-line bg-side text-side-fg">
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-10"
      >
        <Logo inverse />
        <div className="hidden items-center gap-7 md:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="label-mono text-side-muted transition-colors hover:text-side-fg focus-visible:outline-2 focus-visible:outline-accent"
            >
              {link.label}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <a
            href="/login"
            className="label-mono px-2 text-side-fg transition-colors hover:text-accent"
          >
            Sign in
          </a>
          <ButtonLink href="/signup" className="px-3 sm:px-4">
            Start free
          </ButtonLink>
        </div>
      </nav>
    </header>
  );
}
