import Link from "next/link";
import type { IconType } from "react-icons";
import { FaGithub, FaXTwitter } from "react-icons/fa6";
import { LuActivity, LuLetterText, LuAperture, LuCpu, LuAudioLines, LuBadgeCheck, LuBookOpen, LuChevronDown, LuCombine, LuFileSearch, LuGalleryVertical, LuHeartHandshake, LuLink, LuKeyRound, LuLandmark, LuLightbulb, LuLayoutDashboard, LuLayoutGrid, LuMap, LuMenu, LuMusic, LuPrinter, LuQrCode, LuPuzzle, LuPyramid, LuRadar, LuReplace, LuScanEye, LuScanLine, LuScissors, LuShapes, LuShirt, LuShieldCheck, LuSmilePlus, LuSparkles, LuTerminal, LuType, LuUsers, LuUsersRound, LuWandSparkles, LuBox, LuCircleDot, LuRoute, LuContrast, LuEye, LuEyeOff, LuGlobe, LuSpline, LuFootprints, LuWind, LuBanknote, LuTicket, LuFlag, LuGalleryHorizontalEnd, LuPartyPopper, LuPlaneTakeoff, LuToyBrick, LuJoystick, LuChurch, LuStamp, LuCog, LuZap, LuIdCard, LuDessert, LuCoffee, LuMailOpen, LuSnowflake, LuTimer, LuDisc3, LuGrab, LuMagnet, LuOrbit, LuEar, LuCirclePause, LuBandage } from "react-icons/lu";
import ContractAddress from "@/components/ContractAddress";
import InstallApp from "@/components/pwa/InstallApp";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { FOOTER_KITS, footerContrast, footerCss, footerGlow } from "@/lib/footer-kits";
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
  { href: "/holders", label: "Holder access", icon: LuKeyRound },
  { href: "/points", label: "Help run Lumeo", icon: LuHeartHandshake },
  { href: "/sound", label: "Brand sound", icon: LuAudioLines },
  { href: "/live", label: "Logo to music", icon: LuMusic },
  { href: "/scope", label: "Logo in sound", icon: LuActivity },
  { href: "/tiny", label: "Logo in a tweet", icon: LuLetterText },
  { href: "/type", label: "Brand type", icon: LuType },
  { href: "/collab", label: "Collab kit", icon: LuCombine },
  { href: "/check", label: "Brand check", icon: LuScanLine },
  { href: "/mark", label: "Invisible mark", icon: LuEyeOff },
  { href: "/twins", label: "Look-alike domains", icon: LuGlobe },
  { href: "/radar", label: "Copycat radar", icon: LuRadar },
  { href: "/audit", label: "Brand audit", icon: LuFileSearch },
  { href: "/hub", label: "Official Hub", icon: LuBadgeCheck },
  { href: "/map", label: "The map", icon: LuMap },
  { href: "/holo", label: "Holo card", icon: LuGalleryVertical },
  { href: "/world", label: "Brand world", icon: LuLandmark },
  { href: "/rebrand", label: "Rebrand all", icon: LuReplace },
  { href: "/look", label: "First look", icon: LuScanEye },
  { href: "/crew", label: "Crew photos", icon: LuUsersRound },
  { href: "/guess", label: "Guess the logo", icon: LuPuzzle },
  { href: "/maze", label: "Logo maze", icon: LuRoute },
  { href: "/thread", label: "String art", icon: LuSpline },
  { href: "/link", label: "Link in bio", icon: LuLink },
  { href: "/drones", label: "Drone show", icon: LuSparkles },
  { href: "/qr", label: "Brand QR", icon: LuQrCode },
  { href: "/morph", label: "Logo morph", icon: LuShapes },
  { href: "/neon", label: "Neon sign", icon: LuLightbulb },
  { href: "/pyramid", label: "Phone hologram", icon: LuPyramid },
  { href: "/stencil", label: "Logo stencil", icon: LuScissors },
  { href: "/marbles", label: "Marble drop", icon: LuCircleDot },
  { href: "/shadow", label: "Two shadows", icon: LuBox },
  { href: "/balloon", label: "Foil balloon", icon: LuWind },
  { href: "/floor", label: "Floor illusion", icon: LuFootprints },
  { href: "/engrave", label: "Engraved note", icon: LuBanknote },
  { href: "/scratch", label: "Scratch card", icon: LuTicket },
  { href: "/stands", label: "Card stunt", icon: LuFlag },
  { href: "/domino", label: "Domino drop", icon: LuGalleryHorizontalEnd },
  { href: "/fireworks", label: "Midnight fireworks", icon: LuPartyPopper },
  { href: "/departures", label: "Departure board", icon: LuPlaneTakeoff },
  { href: "/bricks", label: "Brick build", icon: LuToyBrick },
  { href: "/pinball", label: "Logo pinball", icon: LuJoystick },
  { href: "/glass", label: "Stained glass", icon: LuChurch },
  { href: "/seal", label: "Wax seal", icon: LuStamp },
  { href: "/gears", label: "Gear logo", icon: LuCog },
  { href: "/laser", label: "Laser logo", icon: LuZap },
  { href: "/lanyard", label: "Swinging badge", icon: LuIdCard },
  { href: "/jelly", label: "Jelly logo", icon: LuDessert },
  { href: "/flag", label: "Your flag", icon: LuFlag },
  { href: "/latte", label: "Latte art", icon: LuCoffee },
  { href: "/popup", label: "Pop-up card", icon: LuMailOpen },
  { href: "/globe", label: "Snow globe", icon: LuSnowflake },
  { href: "/ice", label: "Ice countdown", icon: LuTimer },
  { href: "/flipbook", label: "Flipbook", icon: LuBookOpen },
  { href: "/vinyl", label: "Pressed on vinyl", icon: LuDisc3 },
  { href: "/claw", label: "Claw machine", icon: LuGrab },
  { href: "/jigsaw", label: "Logo jigsaw", icon: LuPuzzle },
  { href: "/ferro", label: "Magnetic liquid", icon: LuMagnet },
  { href: "/gravity", label: "Black hole", icon: LuOrbit },
  { href: "/chirp", label: "Send it by sound", icon: LuEar },
  { href: "/noise", label: "Pause and it's gone", icon: LuCirclePause },
  { href: "/heal", label: "Logo that heals", icon: LuBandage },
  { href: "/duo", label: "Two in one picture", icon: LuContrast },
  { href: "/hidden", label: "Hidden logo", icon: LuEye },
  { href: "/t/lumeo", label: "Brand in the terminal", icon: LuTerminal },
  { href: "/snap", label: "Snap a brand", icon: LuAperture },
  { href: "/emotes", label: "Emote pack", icon: LuSmilePlus },
  { href: "/print", label: "Print your logo", icon: LuPrinter },
  { href: "/embroider", label: "Embroider your logo", icon: LuShirt },
  { href: "/idlex", label: "Lumeo × Idlex", icon: LuCpu },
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
          <a href={SITE.xUrl} target="_blank" rel="noopener noreferrer" aria-label={`Lumeo on X, ${SITE.xHandle}`} className="grid size-10 shrink-0 place-items-center rounded-full text-foreground/85 transition-colors hover:bg-white/[0.06] hover:text-foreground md:size-9"><FaXTwitter aria-hidden="true" className="size-4" /></a>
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

const FOOTER_LINKS: { label: string; links: NavLink[] }[] = [
  { label: "Product", links: [{ href: "/studio", label: "Studio" }, { href: "/use-cases", label: "Use cases" }, { href: "/try", label: "Try a transaction" }, { href: "/check", label: "Brand check" }, { href: "/hub", label: "Official Hub" }, { href: "/dashboard", label: "Dashboard" }] },
  { label: "About Lumeo", links: [{ href: "/docs", label: "Docs" }, { href: SITE.openapiUrl, label: "API (OpenAPI)" }, { href: SITE.releasesUrl, label: "Releases" }, { href: SITE.githubUrl, label: "GitHub" }, { href: SITE.xUrl, label: "X" }, { href: "/privacy", label: "Privacy" }] },
];

/** The logo on its construction grid. Units: the icon is 280 high, and 0.5 of that stays clear on every side. */
function LogoSheet() {
  const H = 280, C = H / 2, x = C, y = C, W = 628, w = x + H + 80 + W + C, h = H + 2 * C, cx = x + H / 2, cy = y + H / 2, k = H / 1024;
  const base = cy + 77, xh = base - 117, top = base - 158;
  const line = { stroke: "currentColor", strokeOpacity: 0.28, strokeWidth: 1, vectorEffect: "non-scaling-stroke" as const };
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block w-full max-w-[600px]" role="img" aria-label="The Lumeo logo on its construction grid, with its clear space marked">
      <g fill="none">
        {Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 6, R = 200; return <line key={i} {...line} x1={cx - Math.cos(a) * R} y1={cy - Math.sin(a) * R} x2={cx + Math.cos(a) * R} y2={cy + Math.sin(a) * R} />; })}
        <circle {...line} cx={cx} cy={cy} r={406.4 * k} /><circle {...line} cx={cx} cy={cy} r={135.4 * k} />
        {[base, xh, top].map((v) => <line key={v} {...line} x1={x + H} x2={w} y1={v} y2={v} />)}
        {[x, x + H, x + H + 80, w - C].map((v) => <line key={v} {...line} y1={0} y2={h} x1={v} x2={v} />)}
        {[y, y + H].map((v) => <line key={v} {...line} x1={0} x2={w} y1={v} y2={v} />)}
        <rect {...line} strokeOpacity={0.7} strokeDasharray="5 5" x={0.5} y={0.5} width={w - 1} height={h - 1} />
      </g>
      <image href="/lumeo-icon.svg" x={x} y={y} width={H} height={H} />
      <text x={x + H + 80} y={base} fontSize={220} textLength={W} fill="currentColor" className="font-heading font-extrabold" style={{ fontVariationSettings: "'opsz' 22" }}>lumeo</text>
    </svg>
  );
}

/** A page from Lumeo's brand sheet: the logo stays as it is, and everything around it follows the kit you pick. */
export function SiteFooter() {
  return (
    <footer className="kit-footer mt-24 overflow-hidden">
      <style dangerouslySetInnerHTML={{ __html: footerCss() }} />
      <div className="mx-auto max-w-6xl px-4 pt-7 pb-5 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[600px_1fr] lg:gap-20">
          <LogoSheet />
          <div className="grid grid-cols-2 content-center gap-x-6 lg:grid-cols-[auto_auto] lg:justify-between">
            {FOOTER_LINKS.map((g) => (
              <nav key={g.label} aria-label={g.label}>
                <ul>
                  {g.links.map((l) => {
                    const cls = "flex min-h-11 items-center text-[17px] font-medium underline-offset-4 hover:underline lg:min-h-9";
                    return <li key={l.href}>{l.href.startsWith("http") ? <a href={l.href} target="_blank" rel="noopener noreferrer" className={cls}>{l.label}</a> : <Link href={l.href} className={cls}>{l.label}</Link>}</li>;
                  })}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
          <fieldset className="-ml-2 flex items-center">
            <legend className="sr-only">See this footer in another brand kit</legend>
            {FOOTER_KITS.map((k, i) => (
              <label key={k.id} title={k.name} className="grid size-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-current">
                <input type="radio" name="footer-kit" value={k.id} defaultChecked={i === 0} aria-label={k.name} className="peer sr-only" />
                <span aria-hidden="true" className="size-7 rounded-full ring-1 ring-current/40 ring-offset-2 ring-offset-[var(--kit-ground)] peer-checked:ring-2 peer-checked:ring-current" style={{ background: `linear-gradient(135deg,${k.colors[0]} 50%,${k.colors[1]} 50%)` }} />
              </label>
            ))}
          </fieldset>
          <p>{FOOTER_KITS.map((k) => <span key={k.id} data-kit={k.id}>{k.name} kit. Text contrast here: at least {(Math.floor(footerContrast(k.colors, footerGlow(k.colors)) * 10) / 10).toFixed(1)}:1.</span>)}</p>
          <p className="lg:ml-auto">Lumeo is in development.</p>
          <ContractAddress variant="footer" />
          <a href={SITE.heyUrl} target="_blank" rel="noopener noreferrer" className="rounded-full focus-visible:outline-2 focus-visible:outline-current">
            {/* eslint-disable-next-line @next/next/no-img-element -- HEY's own live badge, served from its host */}
            <img src={SITE.heyBadge} alt="Lumeo on HEY Research Lab" width={439} height={36} loading="lazy" className="h-9 w-auto" />
          </a>
        </div>
      </div>
    </footer>
  );
}
