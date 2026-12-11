import Link from "next/link";
import type { IconType } from "react-icons";
import { FaGithub, FaXTwitter } from "react-icons/fa6";
import { LuActivity, LuArrowRight, LuBadgeCheck, LuArrowUpRight, LuBookOpen, LuLayoutDashboard, LuLayoutGrid, LuLock, LuMenu, LuRocket, LuScanLine, LuShieldCheck, LuSparkles, LuUsers, LuWorkflow } from "react-icons/lu";
import ContractAddress from "@/components/ContractAddress";
import InstallApp from "@/components/pwa/InstallApp";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function Wordmark({ className, here }: { className?: string; here?: string }) {
  return (
    <Link href="/" className={cn("group flex items-center gap-2 text-foreground", className)} aria-label="Lumeo home">
      <img src="/lumeo-icon.svg" alt="" className="size-7 transition duration-500 group-hover:drop-shadow-[0_0_10px_rgba(255,107,53,0.6)] motion-safe:group-hover:rotate-90" />
      <span className="font-heading text-[22px] font-extrabold tracking-[-0.04em]">lumeo</span>
      {here && <span className="hidden font-mono text-xs text-muted-foreground sm:inline">/ {here}</span>}
    </Link>
  );
}

/** The X logo, linking to Lumeo's account. */
function XLink({ className }: { className?: string }) {
  return (
    <a href={SITE.xUrl} target="_blank" rel="noopener noreferrer" aria-label={`Lumeo on X (${SITE.xHandle})`} className={cn("grid size-9 place-items-center rounded-full text-muted-foreground transition duration-200 hover:bg-white/[0.07] hover:text-foreground motion-safe:hover:scale-110", className)}>
      <FaXTwitter className="size-4" aria-hidden="true" />
    </a>
  );
}

export type NavLink = { href: string; label: string; icon?: IconType };

/** Floating island navbar (after Watermelon UI navigation-5), with a sheet menu on small screens. */
export function SiteHeader({ here, links, cta }: { here?: string; links: NavLink[]; cta: NavLink }) {
  const CtaIcon = cta.icon ?? LuBookOpen;
  return (
    <header className="sticky top-3 z-50 px-3">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-full bg-card/75 pr-2 pl-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-white/10 backdrop-blur-md">
        <Wordmark here={here} />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {links.map((l) => (
            <Button key={l.href} variant="ghost" size="sm" className="group rounded-full text-muted-foreground hover:text-foreground" asChild>
              <Link href={l.href}>
                {l.icon && <l.icon aria-hidden="true" className="transition-colors group-hover:text-orange-300" />}
                {l.label}
              </Link>
            </Button>
          ))}
          {here !== "dashboard" && (
            <Button variant="ghost" size="sm" className="group rounded-full text-muted-foreground hover:text-foreground" asChild>
              <Link href="/dashboard"><LuLayoutDashboard aria-hidden="true" className="transition-colors group-hover:text-orange-300" />Dashboard</Link>
            </Button>
          )}
          <InstallApp />
          <ContractAddress variant="nav" className="ml-1" />
          <XLink />
          <Button size="sm" className="ml-1 rounded-full px-4" asChild>
            <Link href={cta.href}><CtaIcon aria-hidden="true" />{cta.label}</Link>
          </Button>
        </nav>
        <div className="flex items-center gap-1 md:hidden">
          <ContractAddress variant="nav" />
          <XLink />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-full md:hidden" aria-label="Open menu">
                <LuMenu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="font-heading text-xl font-extrabold tracking-tight">lumeo</SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 px-4" aria-label="Mobile">
                {links.map((l) => (
                  <Button key={l.href} variant="ghost" className="group justify-start" asChild>
                    <Link href={l.href}>
                      {l.icon && <l.icon aria-hidden="true" className="text-muted-foreground transition-colors group-hover:text-orange-300" />}
                      {l.label}
                    </Link>
                  </Button>
                ))}
                <a href={SITE.xUrl} target="_blank" rel="noopener noreferrer" className="group flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-muted/50">
                  <FaXTwitter aria-hidden="true" className="size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
                  {SITE.xHandle}
                </a>
                <Button variant="ghost" className="group justify-start" asChild>
                  <Link href="/dashboard"><LuLayoutDashboard aria-hidden="true" className="text-muted-foreground transition-colors group-hover:text-orange-300" />Dashboard</Link>
                </Button>
                <InstallApp full className="justify-start" />
                <ContractAddress variant="menu" className="mt-2" />
                <Button className="mt-2" asChild>
                  <Link href={cta.href}><CtaIcon aria-hidden="true" />{cta.label}</Link>
                </Button>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

type FooterItem = { href?: string; label: string; icon: IconType };

/** Footer with link columns and an oversized muted wordmark (after Watermelon UI footer-16). */
export function SiteFooter() {
  const cols: { title: string; items: FooterItem[] }[] = [
    { title: "Product", items: [{ href: "/#how", label: "How it works", icon: LuWorkflow }, { href: "/use-cases", label: "Use cases", icon: LuLayoutGrid }, { href: "/dashboard", label: "Dashboard", icon: LuLayoutDashboard }, { href: "/community", label: "Community designs", icon: LuUsers }, { href: "/hub", label: "Official Hub", icon: LuBadgeCheck }, { href: "/#status", label: "Status", icon: LuActivity }, { href: "/try", label: "Try a transaction", icon: LuSparkles }, { href: "/check", label: "Check an image", icon: LuScanLine }, { href: "/audit", label: "Brand audit", icon: LuShieldCheck }] },
    { title: "Docs", items: [{ href: "/docs#overview", label: "Overview", icon: LuBookOpen }, { href: "/docs#pipeline", label: "Generation pipeline", icon: LuSparkles }, { href: "/docs#brand-lock", label: "Brand lock checks", icon: LuShieldCheck }, { href: SITE.releasesUrl, label: "Releases", icon: LuRocket }] },
    { title: "Contact", items: [{ href: SITE.xUrl, label: SITE.xHandle, icon: FaXTwitter }, { href: SITE.githubUrl, label: "GitHub", icon: FaGithub }, { href: "/privacy", label: "Privacy", icon: LuLock }] },
  ];
  const row = "group inline-flex items-center gap-2 text-foreground/80 transition-colors hover:text-foreground";
  const icon = "size-4 shrink-0 text-muted-foreground transition duration-200 group-hover:text-orange-300 motion-safe:group-hover:-translate-y-px";
  return (
    <footer className="mt-24 overflow-hidden bg-gradient-to-b from-transparent to-white/[0.03]">
      <div className="mx-auto max-w-6xl px-6 pt-16">
        <div className="flex flex-col gap-10 md:flex-row md:justify-between">
          <div className="max-w-xs space-y-3">
            <Wordmark />
            <p className="text-sm text-muted-foreground">Everything your project shows the world, on-brand and provable. In development.</p>
            <ContractAddress variant="footer" />
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {cols.map((c) => (
              <div key={c.title} className="space-y-3">
                <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{c.title}</p>
                <ul className="space-y-2.5 text-sm">
                  {c.items.map((it) => (
                    <li key={it.label}>
                      {it.href?.startsWith("http") ? (
                        <a href={it.href} target="_blank" rel="noopener noreferrer" className={row}>
                          <it.icon aria-hidden="true" className={icon} /><span className="link-sweep">{it.label}</span>
                          <LuArrowUpRight aria-hidden="true" className="size-3.5 opacity-0 transition duration-200 group-hover:opacity-100 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" />
                        </a>
                      ) : it.href ? (
                        <Link href={it.href} className={row}>
                          <it.icon aria-hidden="true" className={icon} /><span className="link-sweep">{it.label}</span>
                          <LuArrowRight aria-hidden="true" className="size-3.5 opacity-0 transition duration-200 group-hover:opacity-100 motion-safe:group-hover:translate-x-0.5" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-foreground/80"><it.icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />{it.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <Separator className="my-10" />
        <p className="text-xs text-muted-foreground">Lumeo is in development. Features and dates on this site may change.</p>
      </div>
      <div aria-hidden="true" className="pointer-events-none mt-6 text-center font-heading text-[30vw] leading-[0.72] font-extrabold tracking-[-0.06em] text-white/[0.04] select-none lg:text-[22rem]">
        lumeo
      </div>
    </footer>
  );
}
