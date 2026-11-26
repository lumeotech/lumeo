import Link from "next/link";

/** The ray icon on a white rounded tile, used in the nav, inline in big headings and in the footer. */
export function IconTile({ size = "md" }: { size?: "sm" | "md" | "inline" }) {
  return (
    <span className={`icon-tile icon-tile-${size}`} aria-hidden="true">
      <img src="/lumeo-icon.svg" alt="" />
    </span>
  );
}

type NavLink = { href: string; label: string };

/** Floating nav: two islands, brand on the left, links and one dark pill on the right. */
export function SiteNav({ here, links, cta }: { here?: string; links: NavLink[]; cta: NavLink }) {
  return (
    <div className="nav-float">
      <Link href="/" className="island island-brand" aria-label="Lumeo home">
        <IconTile size="sm" />
        <span className="island-word">lumeo</span>
        {here && <span className="island-here mono">/ {here}</span>}
      </Link>
      <nav className="island island-links" aria-label="Main">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="island-link">{l.label}</Link>
        ))}
        <Link href={cta.href} className="pill pill-dark">{cta.label}</Link>
      </nav>
    </div>
  );
}

const DOTS = ["#FFB627", "#FF6B35", "#E0348C", "#7B3FE4"];

/** Footer: a big statement line with the icon tile, link columns, the legal line and a giant wordmark. */
export function SiteFooter() {
  const cols: { title: string; items: { href?: string; label: string }[] }[] = [
    { title: "Lumeo", items: [{ href: "/#how", label: "How it works" }, { href: "/#outputs", label: "Formats" }, { href: "/#status", label: "Status" }] },
    { title: "Docs", items: [{ href: "/docs#overview", label: "Overview" }, { href: "/docs#pipeline", label: "Generation pipeline" }, { href: "/docs#credits", label: "Credits and $LUMEO" }] },
    { title: "Contact", items: [{ label: "X: [YOUR X HANDLE]" }, { label: "Contact: [YOUR EMAIL]" }] },
  ];
  return (
    <footer className="site-footer">
      <p className="footer-statement">
        One brand. <IconTile size="inline" /> <span className="grad">Every visual.</span>
      </p>
      <div className="footer-cols">
        {cols.map((c, i) => (
          <div key={c.title} className="footer-col">
            <span className="footer-title">{c.title}</span>
            <ul>
              {c.items.map((it, j) => (
                <li key={it.label}>
                  <span className="dot" style={{ background: DOTS[(i + j) % DOTS.length] }} aria-hidden="true" />
                  {it.href ? <Link href={it.href}>{it.label}</Link> : <span>{it.label}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="footer-legal">Lumeo is in development. Nothing on this site is financial advice or an offer to sell tokens.</p>
      <div className="footer-giant" aria-hidden="true">lumeo</div>
    </footer>
  );
}
