import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { LuChevronRight } from "react-icons/lu";
import { SiteFooter } from "@/components/Chrome";
import DocsHeader from "@/components/docs/DocsHeader";
import { CodeBlock, DocsSidebar, DocsToc, type DocNavGroup } from "@/components/docs/DocsParts";
import { IconChip } from "@/components/IconChip";
import { Badge } from "@/components/ui/badge";
import { DOC_ICONS } from "@/lib/doc-icons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Lumeo docs",
  description: "Technical docs for Lumeo: brand kit, generation pipeline, brand checks, formats, API draft and credits.",
};

const GROUPS: DocNavGroup[] = [
  { title: "Introduction", items: [{ id: "overview", label: "Overview" }, { id: "architecture", label: "Architecture" }] },
  { title: "Product", items: [{ id: "brand-kit", label: "Brand kit" }, { id: "pipeline", label: "Generation pipeline" }, { id: "brand-lock", label: "Brand lock checks" }, { id: "formats", label: "Formats" }] },
  { title: "Platform", items: [{ id: "api", label: "API" }, { id: "compute", label: "Compute layer" }, { id: "credits", label: "Credits and $LUMEO" }, { id: "rewards", label: "Creator rewards" }, { id: "data", label: "Data and privacy" }] },
  { title: "Project", items: [{ id: "status", label: "Status" }] },
];

type State = "In development" | "Planned" | "Not final";

function StateBadge({ state }: { state: State }) {
  const tone = state === "In development" ? "bg-amber-400/15 text-amber-300" : "bg-white/[0.06] text-foreground/75";
  return <Badge variant="secondary" className={`font-mono text-[10px] font-normal tracking-wider uppercase ${tone}`}>{state}</Badge>;
}

function Section({ id, title, state, children }: { id: string; title: string; state?: State; children: ReactNode }) {
  const Icon = DOC_ICONS[id];
  return (
    <section id={id} className="scroll-mt-24 space-y-4 border-b border-white/10 pb-12 last:border-0">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">
          <a href={`#${id}`} className="group inline-flex items-center gap-3">
            {Icon && <IconChip icon={Icon} size="sm" />}
            <span className="link-sweep">{title}</span>
            <span aria-hidden="true" className="font-mono text-xl text-white/0 transition-colors group-hover:text-white/30">#</span>
          </a>
        </h2>
        {state && <StateBadge state={state} />}
      </div>
      <div className="space-y-4 text-[15.5px] leading-7 text-foreground/70 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-hidden rounded-xl shadow-sm ring-1 ring-white/10">
      <Table className="text-[14.5px]">
        <TableHeader className="bg-white/[0.04]">
          <TableRow className="border-white/10 hover:bg-transparent">
            {head.map((h) => <TableHead key={h} className="font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i} className="border-white/10">
              {r.map((c, j) => <TableCell key={j} className="align-top whitespace-normal text-foreground/75 first:font-medium first:text-foreground">{c}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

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

export default function Docs() {
  const toc = GROUPS.flatMap((g) => g.items);
  return (
    <div className="min-h-screen bg-background">
      <DocsHeader groups={GROUPS} />
      <div className="mx-auto grid max-w-[1400px] gap-10 px-4 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_200px]">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] overflow-y-auto py-8 lg:block">
          <DocsSidebar groups={GROUPS} />
        </aside>

        <main className="min-w-0 py-8 lg:py-10">
          <div className="mx-auto max-w-3xl space-y-12">
            <header className="space-y-4">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-muted-foreground">
                <Link href="/" className="hover:text-foreground">Lumeo</Link>
                <LuChevronRight className="size-3.5" />
                <span className="text-foreground">Docs</span>
              </nav>
              <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Technical docs</h1>
              <p className="text-lg text-muted-foreground">How Lumeo turns a saved brand kit and one sentence into visuals that stay on-brand.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <StateBadge state="In development" /><StateBadge state="Planned" /><StateBadge state="Not final" />
                <span className="text-xs leading-6 text-muted-foreground">Each section carries its current state.</span>
              </div>
            </header>

            <Section id="overview" title="Overview">
              <p>Lumeo generates marketing visuals for token projects from a saved brand kit. The kit holds the logo, colors and type. Every output is composed from that kit, so a banner made today matches a post image made next month.</p>
              <p>These docs describe how the system is designed. Lumeo is in development, and each section is marked with its current state. Sections marked Planned describe intent and may change before release.</p>
            </Section>

            <Section id="architecture" title="Architecture" state="In development">
              <p>Five parts, each with one job.</p>
              <DataTable head={["Part", "What it does"]} rows={[
                ["Studio", "The web app. Edits the kit, takes the announcement text, shows results, handles downloads."],
                ["Kit store", "Stores each project's kit and versions it. Outputs record the kit version they were made from."],
                ["Layout engine", "Places logo, text and color blocks for the chosen format. Deterministic: same input, same layout."],
                ["Generation workers", "Run the image model on a GPU to produce backgrounds and scenes. Stateless, so they can run anywhere."],
                ["Brand check", "Inspects the finished image against the kit and rejects results that break it."],
              ]} />
            </Section>

            <Section id="brand-kit" title="Brand kit" state="In development">
              <p>A kit is a small JSON document plus the uploaded logo files. Colors are stored as exact values and are never re-sampled from an image.</p>
              <CodeBlock label="kit.json" code={json(KIT_EXAMPLE)} />
              <ul>
                <li><strong>logo</strong>: SVG preferred. PNG is accepted at 1024 px or larger on the short side.</li>
                <li><strong>colors</strong>: up to four, each with a role. Roles decide where a color may be used.</li>
                <li><strong>type</strong>: one display face and an optional text face, with allowed weights.</li>
                <li><strong>rules</strong>: clear space around the logo and the minimum contrast for text.</li>
              </ul>
            </Section>

            <Section id="pipeline" title="Generation pipeline" state="In development">
              <p>One request moves through six steps.</p>
              <ol>
                <li><strong>Parse.</strong> The announcement text is split into a headline, supporting line and any figures. Figures are kept exactly as typed.</li>
                <li><strong>Plan.</strong> The layout engine proposes several compositions for the chosen format and its safe area.</li>
                <li><strong>Generate.</strong> A worker produces the background or scene for each composition, guided by the kit colors.</li>
                <li><strong>Compose.</strong> Logo and text are drawn on top as vectors from the kit. The model never draws them.</li>
                <li><strong>Check.</strong> The brand check runs on the composed image.</li>
                <li><strong>Deliver.</strong> Passing results are shown in the studio and can be downloaded as PNG.</li>
              </ol>
            </Section>

            <Section id="brand-lock" title="Brand lock checks" state="In development">
              <p>Because logo and text are composed and not generated, most drift is prevented by construction. The check catches what is left.</p>
              <DataTable head={["Check", "Rule", "On failure"]} rows={[
                ["Logo integrity", "Logo pixels match the source file after scaling. No stretch, no recolor outside allowed variants.", "Result is discarded"],
                ["Clear space", "Nothing enters the clear-space zone set in the kit.", "Layout is re-planned"],
                ["Color accuracy", "Flat brand areas match kit values exactly.", "Result is discarded"],
                ["Text contrast", "Text meets the kit's minimum contrast against what is behind it.", "A scrim is added or the result is discarded"],
                ["Safe area", "Headline and logo sit inside the format's safe area.", "Layout is re-planned"],
              ]} />
            </Section>

            <Section id="formats" title="Formats" state="In development">
              <p>Each format carries a size or ratio, a safe area and text limits. Third-party sites change their requirements, so formats are versioned and updated separately from the app.</p>
              <DataTable head={["Format", "Size or ratio", "Typical use"]} rows={[
                ["X banner", "1500 × 500", "Profile header"],
                ["Post image", "16:9", "Announcements in the feed"],
                ["Square post", "1:1", "Square crops and quote cards"],
                ["DEX page header", "3:1", "Token page on a DEX tracker"],
                ["Token logo", "1:1", "Token lists and trackers"],
                ["Short video", "16:9 and 9:16", "Planned"],
              ]} />
            </Section>

            <Section id="api" title="API" state="Planned">
              <p>An HTTP API will expose the same pipeline to scripts and bots. The shape below is a draft and will change.</p>
              <CodeBlock label="POST /v1/generations" code={json({ kit: "kit_sample", format: "post-16x9", text: "Dev burn 03: 1,000,000 $SMPL", variants: 4 })} />
              <p>The response returns a job id. Results are fetched when the job completes.</p>
              <CodeBlock label="Response" code={json({ id: "gen_example", status: "queued", kitVersion: 3, format: "post-16x9" })} />
            </Section>

            <Section id="compute" title="Compute layer" state="In development">
              <p>Generation workers do not hold state. A job contains everything a worker needs: model reference, prompt, kit colors and output size. The worker returns an image and a hash of its inputs.</p>
              <p>This keeps compute replaceable. Workers are built to run on a decentralized network of idle GPUs. A job carries the model, a prompt built from the palette, size, steps and seed: never the logo, the text or the kit file. The network verifies each job before it is paid. The same job format lets work move between GPU networks without changes to the studio.</p>
              <CodeBlock label="job.json" code={json(JOB_EXAMPLE)} />
            </Section>

            <Section id="credits" title="Credits and $LUMEO" state="Not final">
              <p>Generations are paid for with credits. Credits are bought with $LUMEO from a connected wallet.</p>
              <ul>
                <li>One credit price per format. Video will cost more than a static image.</li>
                <li>Wallets holding $LUMEO receive a free daily allowance. Larger holdings get a larger allowance.</li>
                <li>A result rejected by the brand check is not charged.</li>
              </ul>
              <p>Credit prices and allowance tiers are not final. They will be published here before the studio opens.</p>
            </Section>

            <Section id="rewards" title="Creator rewards" state="Planned">
              <p>Part of what creators spend comes back. Each verified post earns a small $LUMEO reward from a public pool, credited every hour and claimable at any time.</p>
              <ul>
                <li><strong>What counts:</strong> a post paid with credits that passed all six brand checks. Rejected results earn nothing.</li>
                <li><strong>How much:</strong> each format has its own range. Each post draws a reward between its format&apos;s minimum and maximum, from the hour&apos;s public seed, the post id and the format, so anyone can recompute it.</li>
                <li><strong>Rules fixed ahead:</strong> a change to a range or a cap applies from the next hour, never to an hour that is running or done.</li>
                <li><strong>Limits:</strong> a cap per wallet per hour, a cap per hour, and a minimum $LUMEO holding to be credited. In a busy hour every reward is scaled down evenly.</li>
                <li><strong>No withdraw:</strong> tokens enter the pool and only leave as rewards claimed by creators. Every credited reward is already in the pool.</li>
                <li><strong>Farming does not pay:</strong> the most a post can earn is kept below what that post costs in credits.</li>
              </ul>
              <DataTable head={["Step, every hour", "What happens"]} rows={[
                ["1. Receipts", "Each verified post of the hour becomes a receipt: post, wallet, format, output hash."],
                ["2. Seed", "The Merkle root of the hour’s receipts, published on-chain."],
                ["3. Draw", "Each post draws a reward in its format’s range from the seed."],
                ["4. Limits", "Wallet cap, minimum holding, then even scaling to the hourly cap and the pool."],
                ["5. Credit", "One on-chain credit for the hour; the contract re-checks every bound."],
                ["6. Claim", "Each wallet claims whenever it wants, to any address. Nothing expires."],
              ]} />
              <p>The reward contract is drafted and tested, not audited and not deployed. Ranges, caps, the minimum holding and the pool size are not decided; they will be published here before rewards start.</p>
            </Section>

            <Section id="data" title="Data and privacy" state="Planned">
              <ul>
                <li>A kit is private to the wallet that created it.</li>
                <li>Outputs belong to the project that generated them.</li>
                <li>Kits and outputs can be deleted from the studio. Deletion removes the stored files.</li>
                <li>Uploaded logos are used only to compose that project&apos;s outputs. They are not used to train models.</li>
              </ul>
            </Section>

            <Section id="status" title="Status">
              <p>Nothing below is live yet. This table is updated as parts ship.</p>
              <DataTable head={["Area", "State"]} rows={([
                ["Brand kit editor", "In development"],
                ["Layout engine and formats", "In development"],
                ["Static image generation", "In development"],
                ["Brand check", "In development"],
                ["Credits with $LUMEO", "Not final"],
                ["Creator rewards (hourly, claim any time)", "Planned"],
                ["Short video", "Planned"],
                ["API", "Planned"],
                ["Background jobs on a GPU network", "In development"],
                ["Kits for GPU network communities", "Planned"],
              ] as [string, State][]).map(([a, s]) => [a, <StateBadge key={a} state={s} />])} />
            </Section>
          </div>
        </main>

        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] py-10 xl:block">
          <DocsToc items={toc} />
        </aside>
      </div>
      <SiteFooter />
    </div>
  );
}
