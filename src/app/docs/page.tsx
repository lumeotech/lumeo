import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Lumeo docs",
  description: "Technical docs for Lumeo: brand kit, generation pipeline, brand checks, formats, API draft and credits.",
};

const NAV = [
  ["overview", "Overview"], ["architecture", "Architecture"], ["brand-kit", "Brand kit"], ["pipeline", "Generation pipeline"],
  ["brand-lock", "Brand lock checks"], ["formats", "Formats"], ["api", "API"], ["compute", "Compute layer"],
  ["credits", "Credits and $LUMEO"], ["data", "Data and privacy"], ["status", "Status"],
] as const;

const Badge = ({ children }: { children: ReactNode }) => <span className="badge">{children}</span>;

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="table-box">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const Code = ({ children }: { children: string }) => <pre className="code">{children}</pre>;
const json = (v: unknown) => JSON.stringify(v, null, 2);

const KIT_EXAMPLE = {
  version: 3,
  name: "Sample Project",
  ticker: "SMPL",
  logo: { primary: "logo.svg", mono: "logo-mono.svg" },
  colors: [{ role: "ground", value: "#3A1D5C" }, { role: "accent", value: "#F2C4E0" }, { role: "text", value: "#FFE9C7" }],
  type: { display: { family: "Bricolage Grotesque", weights: [700] }, text: { family: "Instrument Sans", weights: [400, 600] } },
  rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
};

const JOB_EXAMPLE = {
  job: "job_example",
  model: "image-base",
  prompt: "abstract scene, deep plum ground, pink highlights",
  palette: ["#3A1D5C", "#F2C4E0", "#FFE9C7"],
  size: { width: 1600, height: 900 },
  seed: 1,
};

const s = (t: string) => <strong>{t}</strong>;

export default function Docs() {
  return (
    <div className="docs">
      <header className="docs-header">
        <div className="bar">
          <Link href="/" className="docs-brand">
            {/* Logo icon from the kit */}
            <img src="/lumeo-icon.svg" alt="" width={26} height={26} />
            lumeo <span className="mono">/ docs</span>
          </Link>
          <Link href="/" className="docs-back">Back to site</Link>
        </div>
      </header>
      <div className="docs-body">
        <nav aria-label="Docs sections" className="docs-nav">
          <span className="label">On this page</span>
          {NAV.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>
        <main className="docs-main">
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h1 className="grad">Technical docs</h1>
            <p className="intro">How Lumeo turns a saved brand kit and one sentence into visuals that stay on-brand.</p>
          </div>

          <section id="overview" className="doc-sec">
            <h2>Overview</h2>
            <p>Lumeo generates marketing visuals for token projects from a saved brand kit. The kit holds the logo, colors and type. Every output is composed from that kit, so a banner made today matches a post image made next month.</p>
            <p>These docs describe how the system is designed. Lumeo is in development, and each section is marked with its current state. Sections marked Planned describe intent and may change before release.</p>
          </section>

          <section id="architecture" className="doc-sec">
            <Badge>In development</Badge>
            <h2>Architecture</h2>
            <p>Five parts, each with one job.</p>
            <Table head={["Part", "What it does"]} rows={[
              [s("Studio"), "The web app. Edits the kit, takes the announcement text, shows results, handles downloads."],
              [s("Kit store"), "Stores each project's kit and versions it. Outputs record the kit version they were made from."],
              [s("Layout engine"), "Places logo, text and color blocks for the chosen format. Deterministic: same input, same layout."],
              [s("Generation workers"), "Run the image model on a GPU to produce backgrounds and scenes. Stateless, so they can run anywhere."],
              [s("Brand check"), "Inspects the finished image against the kit and rejects results that break it."],
            ]} />
          </section>

          <section id="brand-kit" className="doc-sec">
            <Badge>In development</Badge>
            <h2>Brand kit</h2>
            <p>A kit is a small JSON document plus the uploaded logo files. Colors are stored as exact values and are never re-sampled from an image.</p>
            <Code>{json(KIT_EXAMPLE)}</Code>
            <ul>
              <li><strong>logo</strong>: SVG preferred. PNG is accepted at 1024 px or larger on the short side.</li>
              <li><strong>colors</strong>: up to four, each with a role. Roles decide where a color may be used.</li>
              <li><strong>type</strong>: one display face and an optional text face, with allowed weights.</li>
              <li><strong>rules</strong>: clear space around the logo and the minimum contrast for text.</li>
            </ul>
          </section>

          <section id="pipeline" className="doc-sec">
            <Badge>In development</Badge>
            <h2>Generation pipeline</h2>
            <p>One request moves through six steps.</p>
            <ol>
              <li><strong>Parse.</strong> The announcement text is split into a headline, supporting line and any figures. Figures are kept exactly as typed.</li>
              <li><strong>Plan.</strong> The layout engine proposes several compositions for the chosen format and its safe area.</li>
              <li><strong>Generate.</strong> A worker produces the background or scene for each composition, guided by the kit colors.</li>
              <li><strong>Compose.</strong> Logo and text are drawn on top as vectors from the kit. The model never draws them.</li>
              <li><strong>Check.</strong> The brand check runs on the composed image.</li>
              <li><strong>Deliver.</strong> Passing results are shown in the studio and can be downloaded as PNG.</li>
            </ol>
          </section>

          <section id="brand-lock" className="doc-sec">
            <Badge>In development</Badge>
            <h2>Brand lock checks</h2>
            <p>Because logo and text are composed and not generated, most drift is prevented by construction. The check catches what is left.</p>
            <Table head={["Check", "Rule", "On failure"]} rows={[
              ["Logo integrity", "Logo pixels match the source file after scaling. No stretch, no recolor outside allowed variants.", "Result is discarded"],
              ["Clear space", "Nothing enters the clear-space zone set in the kit.", "Layout is re-planned"],
              ["Color accuracy", "Flat brand areas match kit values exactly.", "Result is discarded"],
              ["Text contrast", "Text meets the kit's minimum contrast against what is behind it.", "A scrim is added or the result is discarded"],
              ["Safe area", "Headline and logo sit inside the format's safe area.", "Layout is re-planned"],
            ]} />
          </section>

          <section id="formats" className="doc-sec">
            <Badge>In development</Badge>
            <h2>Formats</h2>
            <p>Each format carries a size or ratio, a safe area and text limits. Third-party sites change their requirements, so formats are versioned and updated separately from the app.</p>
            <Table head={["Format", "Size or ratio", "Typical use"]} rows={[
              ["X banner", "1500 × 500", "Profile header"],
              ["Post image", "16:9", "Announcements in the feed"],
              ["Square post", "1:1", "Square crops and quote cards"],
              ["DEX page header", "3:1", "Token page on a DEX tracker"],
              ["Token logo", "1:1", "Token lists and trackers"],
              ["Short video", "16:9 and 9:16", "Planned"],
            ]} />
          </section>

          <section id="api" className="doc-sec">
            <Badge>Planned</Badge>
            <h2>API</h2>
            <p>An HTTP API will expose the same pipeline to scripts and bots. The shape below is a draft and will change.</p>
            <Code>{`POST /v1/generations\n${json({ kit: "kit_sample", format: "post-16x9", text: "Dev burn 03: 1,000,000 $SMPL", variants: 4 })}`}</Code>
            <p>The response returns a job id. Results are fetched when the job completes.</p>
            <Code>{json({ id: "gen_example", status: "queued", kitVersion: 3, format: "post-16x9" })}</Code>
          </section>

          <section id="compute" className="doc-sec">
            <Badge>In development</Badge>
            <h2>Compute layer</h2>
            <p>Generation workers do not hold state. A job contains everything a worker needs: model reference, prompt, kit colors and output size. The worker returns an image and a hash of its inputs.</p>
            <p>This keeps compute replaceable. Workers run on Lumeo&apos;s own GPUs first. The same job format lets work move to external GPU networks later without changes to the studio.</p>
            <Code>{json(JOB_EXAMPLE)}</Code>
          </section>

          <section id="credits" className="doc-sec">
            <Badge>Not final</Badge>
            <h2>Credits and $LUMEO</h2>
            <p>Generations are paid for with credits. Credits are bought with $LUMEO from a connected wallet.</p>
            <ul>
              <li>One credit price per format. Video will cost more than a static image.</li>
              <li>Wallets holding $LUMEO receive a free daily allowance. Larger holdings get a larger allowance.</li>
              <li>A result rejected by the brand check is not charged.</li>
            </ul>
            <p>Credit prices and allowance tiers are not final. They will be published here before the studio opens.</p>
          </section>

          <section id="data" className="doc-sec">
            <Badge>Planned</Badge>
            <h2>Data and privacy</h2>
            <ul>
              <li>A kit is private to the wallet that created it.</li>
              <li>Outputs belong to the project that generated them.</li>
              <li>Kits and outputs can be deleted from the studio. Deletion removes the stored files.</li>
              <li>Uploaded logos are used only to compose that project&apos;s outputs. They are not used to train models.</li>
            </ul>
          </section>

          <section id="status" className="doc-sec last">
            <h2>Status</h2>
            <p>Nothing below is live yet. This table is updated as parts ship.</p>
            <Table head={["Area", "State"]} rows={[
              ["Brand kit editor", "In development"],
              ["Layout engine and formats", "In development"],
              ["Static image generation", "In development"],
              ["Brand check", "In development"],
              ["Credits with $LUMEO", "Not final"],
              ["Short video", "Planned"],
              ["API", "Planned"],
              ["External compute", "Planned"],
            ]} />
          </section>
        </main>
      </div>
    </div>
  );
}
