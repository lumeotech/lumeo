import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function Wordmark({ className, here }: { className?: string; here?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5 text-foreground", className)} aria-label="Lumeo home">
      <span className="grid size-9 place-items-center rounded-xl bg-card shadow-sm ring-1 ring-white/10">
        <img src="/lumeo-icon.svg" alt="" className="size-6" />
      </span>
      <span className="font-heading text-[22px] font-extrabold tracking-[-0.04em]">lumeo</span>
      {here && <span className="hidden font-mono text-xs text-muted-foreground sm:inline">/ {here}</span>}
    </Link>
  );
}

/** The X logo, linking to Lumeo's account. */
function XLink({ className }: { className?: string }) {
  return (
    <a href={SITE.xUrl} target="_blank" rel="noopener noreferrer" aria-label={`Lumeo on X (${SITE.xHandle})`} className={cn("grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground", className)}>
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
    </a>
  );
}

type NavLink = { href: string; label: string };

/** Floating island navbar (after Watermelon UI navigation-5), with a sheet menu on small screens. */
export function SiteHeader({ here, links, cta }: { here?: string; links: NavLink[]; cta: NavLink }) {
  return (
    <header className="sticky top-3 z-50 px-3">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-full bg-card/75 pr-2 pl-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-white/10 backdrop-blur-md">
        <Wordmark here={here} />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {links.map((l) => (
            <Button key={l.href} variant="ghost" size="sm" className="rounded-full text-muted-foreground hover:text-foreground" asChild>
              <Link href={l.href}>{l.label}</Link>
            </Button>
          ))}
          <XLink />
          <Button size="sm" className="ml-1 rounded-full px-4" asChild>
            <Link href={cta.href}>{cta.label}</Link>
          </Button>
        </nav>
        <div className="flex items-center gap-1 md:hidden">
        <XLink />
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full md:hidden" aria-label="Open menu">
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-72">
            <SheetHeader>
              <SheetTitle className="font-heading text-xl font-extrabold tracking-tight">lumeo</SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col gap-1 px-4" aria-label="Mobile">
              {links.map((l) => (
                <Button key={l.href} variant="ghost" className="justify-start" asChild>
                  <Link href={l.href}>{l.label}</Link>
                </Button>
              ))}
              <Button className="mt-2" asChild>
                <Link href={cta.href}>{cta.label}</Link>
              </Button>
            </nav>
          </SheetContent>
        </Sheet>
        </div>
      </div>
    </header>
  );
}

/** Footer with link columns and an oversized muted wordmark (after Watermelon UI footer-16). */
export function SiteFooter() {
  const cols: { title: string; items: { href?: string; label: string }[] }[] = [
    { title: "Product", items: [{ href: "/#how", label: "How it works" }, { href: "/#formats", label: "Formats" }, { href: "/#status", label: "Status" }] },
    { title: "Docs", items: [{ href: "/docs#overview", label: "Overview" }, { href: "/docs#pipeline", label: "Generation pipeline" }, { href: "/docs#credits", label: "Credits and $LUMEO" }] },
    { title: "Contact", items: [{ href: SITE.xUrl, label: `X: ${SITE.xHandle}` }, { label: `Contact: ${SITE.email}` }] },
  ];
  return (
    <footer className="mt-24 overflow-hidden bg-gradient-to-b from-transparent to-white/[0.03]">
      <div className="mx-auto max-w-6xl px-6 pt-16">
        <div className="flex flex-col gap-10 md:flex-row md:justify-between">
          <div className="max-w-xs space-y-3">
            <Wordmark />
            <p className="text-sm text-muted-foreground">One brand. Every visual. A visual studio for token projects, in development.</p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {cols.map((c) => (
              <div key={c.title} className="space-y-3">
                <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{c.title}</p>
                <ul className="space-y-2 text-sm">
                  {c.items.map((it) => (
                    <li key={it.label}>
                      {it.href?.startsWith("http") ? (
                        <a href={it.href} target="_blank" rel="noopener noreferrer" className="text-foreground/80 transition-colors hover:text-foreground">{it.label}</a>
                      ) : it.href ? <Link href={it.href} className="text-foreground/80 transition-colors hover:text-foreground">{it.label}</Link> : <span className="text-foreground/80">{it.label}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <Separator className="my-10" />
        <p className="text-xs text-muted-foreground">Lumeo is in development. Nothing on this site is financial advice or an offer to sell tokens.</p>
      </div>
      <div aria-hidden="true" className="pointer-events-none mt-6 text-center font-heading text-[30vw] leading-[0.72] font-extrabold tracking-[-0.06em] text-white/[0.04] select-none lg:text-[22rem]">
        lumeo
      </div>
    </footer>
  );
}
