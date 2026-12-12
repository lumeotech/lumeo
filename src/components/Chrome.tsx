import Link from "next/link";
import type { IconType } from "react-icons";
import { FaGithub, FaXTwitter } from "react-icons/fa6";
import { LuActivity, LuArrowRight, LuBadgeCheck, LuArrowUpRight, LuBookOpen, LuChevronDown, LuLayoutDashboard, LuLayoutGrid, LuLock, LuMenu, LuRocket, LuScanLine, LuShieldCheck, LuSparkles, LuUsers, LuWandSparkles, LuWorkflow } from "react-icons/lu";
import ContractAddress from "@/components/ContractAddress";
import InstallApp from "@/components/pwa/InstallApp";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function Wordmark({ className, here }: { className?: string; here?: string }) {
  return (
    <Link href="/" className={cn("group flex items-center gap-2 text-foreground", className)} aria-label="Lumeo home">
      <img src="/lumeo-icon.svg" alt="" className="size-7 transition duration-500 group-hover:drop-shadow-[0_0_10px_rgba(255,107,53,0.6)] motion-safe:group-hover:rotate-90" />
      <span className="font-heading text-[22px] font-extrabold tracking-[-0.04em]">lumeo</span>
      {here && <span className="hidden font-mono text-xs text-muted-foreground lg:inline">/ {here}</span>}
    </Link>
  );
}

export type NavLink = { href: string; label: string; icon?: IconType };

// One navbar for every content page: three links people need, the rest under More, one CA, one button.
const PRIMARY: (NavLink & { here: string })[] = [
  { href: "/use-cases", label: "Use cases", icon: LuLayoutGrid, here: "use cases" },
  { href: "/try", label: "Try a transaction", icon: LuShieldCheck, here: "try" },
  { href: "/docs", label: "Docs", icon: LuBookOpen, here: "docs" },
];
const MORE: NavLink[] = [
  { href: "/dashboard", label: "Dashboard", icon: LuLayoutDashboard },
  { href: "/community", label: "Community designs", icon: LuUsers },
  { href: "/check", label: "Check an image", icon: LuScanLine },
  { href: "/hub", label: "Official Hub", icon: LuBadgeCheck },
  { href: SITE.xUrl, label: `X ${SITE.xHandle}`, icon: FaXTwitter },
  { href: SITE.githubUrl, label: "GitHub", icon: FaGithub },
];
const STUDIO: NavLink = { href: "/studio", label: "Open Studio", icon: LuWandSparkles };

function MenuLink({ l, className }: { l: NavLink; className?: string }) {
  const inner = <>{l.icon && <l.icon aria-hidden="true" className="size-4 text-muted-foreground transition-colors group-hover:text-orange-300" />}{l.label}</>;
  const cls = cn("group flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm text-foreground/85 transition-colors hover:bg-white/[0.05] hover:text-foreground", className);
  return l.href.startsWith("http")
    ? <a href={l.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
    : <Link href={l.href} className={cls}>{inner}</Link>;
}

/** Every link of the site in a side sheet: the navbar's on phones, and the Studio's at every width. */
export function SiteMenu({ cta = null, className }: { cta?: NavLink | null; className?: string }) {
  const CtaIcon = cta?.icon;
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("size-10 rounded-full", className)} aria-label="Open menu">
          <LuMenu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-72">
        <SheetHeader>
          <SheetTitle className="font-heading text-xl font-extrabold tracking-tight">lumeo</SheetTitle>
        </SheetHeader>
        <nav className="flex flex-1 flex-col gap-0.5 px-4 pb-6" aria-label="Site">
          {PRIMARY.map((l) => <MenuLink key={l.href} l={l} className="text-base" />)}
          {MORE.map((l) => <MenuLink key={l.href} l={l} className="text-base" />)}
          <InstallApp full className="h-10 justify-start rounded-lg px-2.5" />
          <ContractAddress variant="menu" className="mt-3" />
          {cta && (
            <Button className="mt-auto h-11 rounded-full" asChild>
              <Link href={cta.href}>{CtaIcon && <CtaIcon aria-hidden="true" />}{cta.label}</Link>
            </Button>
          )}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

/** A thin full-width bar with a hairline under it; on phones the links move into a sheet. */
export function SiteHeader({ here, cta = STUDIO }: { here?: string; cta?: NavLink | null }) {
  const CtaIcon = cta?.icon;
  const link = "rounded-md px-3 py-2 text-sm transition-colors hover:text-foreground";
  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-background/70 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Wordmark here={here} />
        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
          {PRIMARY.map((l) => (
            <Link key={l.href} href={l.href} aria-current={here === l.here ? "page" : undefined} className={cn(link, here === l.here ? "text-foreground" : "text-muted-foreground")}>{l.label}</Link>
          ))}
          <Popover>
            <PopoverTrigger className={cn(link, "group inline-flex items-center gap-1 text-muted-foreground data-[state=open]:text-foreground")}>
              More<LuChevronDown aria-hidden="true" className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={10} className="w-60 p-1.5">
              {MORE.map((l) => <MenuLink key={l.href} l={l} />)}
              <InstallApp full className="h-10 w-full justify-start rounded-lg px-2.5" />
            </PopoverContent>
          </Popover>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ContractAddress variant="nav" />
          {cta && (
            <Button size="sm" className="hidden h-9 rounded-full px-4 md:inline-flex" asChild>
              <Link href={cta.href}>{CtaIcon && <CtaIcon aria-hidden="true" />}{cta.label}</Link>
            </Button>
          )}
          <SiteMenu cta={cta} className="md:hidden" />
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
