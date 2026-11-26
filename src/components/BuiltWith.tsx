import { siGooglefonts, siNextdotjs, siNodedotjs, siReact, siTypescript, siVercel, type SimpleIcon } from "simple-icons";

/**
 * "Built with": the real tools this site and the studio preview run on, with their official marks from Simple Icons
 * (CC0 icon data; the marks stay their owners' trademarks and are shown only to name the tool). Only tools Lumeo
 * actually uses are listed, and the caption says it is not a partnership or endorsement.
 */
const TOOLS: { icon: SimpleIcon; role: string }[] = [
  { icon: siNextdotjs, role: "web app" },
  { icon: siReact, role: "interface" },
  { icon: siTypescript, role: "layout engine" },
  { icon: siNodedotjs, role: "server routes" },
  { icon: siVercel, role: "hosting" },
  { icon: siGooglefonts, role: "typefaces" },
];

export default function BuiltWith() {
  return (
    <section className="shell section built" aria-labelledby="built-title">
      <h2 id="built-title" className="built-title mono">Built with</h2>
      <ul className="logo-row">
        {TOOLS.map(({ icon, role }) => (
          <li key={icon.slug} className="logo-pill">
            <svg viewBox="0 0 24 24" role="img" aria-label={icon.title} className="logo-mark">
              <path d={icon.path} />
            </svg>
            <span className="logo-name">{icon.title}</span>
            <span className="logo-role mono">{role}</span>
          </li>
        ))}
      </ul>
      <p className="note center">Tools Lumeo is built on. Listing a tool is not a partnership or an endorsement.</p>
    </section>
  );
}
