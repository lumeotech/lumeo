import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { Chip, Floor, Scene, Tick, Words } from "./Teaser";
import { DraftStamp, EndCard, Glyph, GlyphTile, Label, Panel, Para, Slot, Ticker, type GlyphName } from "./LaunchKit";

/**
 * "The $LUMEO holder vault", for X, 36 s at 30 fps, 16:9. Mechanism only: what goes in, how it is swapped, who
 * qualifies, the cap, and what cannot happen. No returns are promised. Facts follow contracts/VAULT.md and the
 * contract's POLICY text. The vault is not deployed yet, so every live figure is `null` and renders as a dashed slot
 * with its name, plus a DRAFT stamp, until the owner fills it in. The whitelist weight is always on screen.
 *
 *   npx remotion render src/index.ts LaunchVault out/lumeo-launch-vault.mp4 --props='{"payout":"NVDA","vaultLive":true,…}'
 */

/* ---------- edit here (null = not known yet) ---------- */

/** "NVDA" or "AMD", chosen once at deploy. null shows "NVDA or AMD". */
export const PAYOUT: "NVDA" | "AMD" | null = null;
/** false until LumeoVault is deployed: shows "Not deployed yet". */
export const VAULT_LIVE = false;
/** Payout token held by the vault, as text, e.g. from the explorer. */
export const VAULT_BALANCE: string | null = null;
/** Payout token paid out so far (totalDistributed), as text. */
export const TOTAL_PAID: string | null = null;
/** The holder minimum from the signed rule, as text, in $LUMEO. */
export const MIN_LUMEO: string | null = null;
/** The whitelist multiplier from the signed rule (default 1 in the draft rule). */
export const WHITELIST_MULTIPLIER: string | null = null;
/** maxPayoutBps as a percent. 20 is the contract default; it can never be above 50. */
export const MAX_PAYOUT_PERCENT = "20";

/* ------------------------------------------------------ */

export type VaultProps = {
  payout: "NVDA" | "AMD" | null; vaultLive: boolean; vaultBalance: string | null; totalPaid: string | null;
  minLumeo: string | null; whitelistMultiplier: string | null; maxPayoutPercent: string;
};
export const VAULT_DEFAULTS: VaultProps = {
  payout: PAYOUT, vaultLive: VAULT_LIVE, vaultBalance: VAULT_BALANCE, totalPaid: TOTAL_PAID, minLumeo: MIN_LUMEO,
  whitelistMultiplier: WHITELIST_MULTIPLIER, maxPayoutPercent: MAX_PAYOUT_PERCENT,
};

export const VAULT_FPS = 30;
export const VAULT_FRAMES = 1090;
const S = { title: [0, 112], flow: [102, 228], who: [320, 260], contents: [570, 240], rules: [800, 170], end: [960, 130] } as const;

const stock = (p: VaultProps) => (p.payout ? `tokenized ${p.payout}` : "tokenized NVDA or AMD");

const Status: React.FC<{ p: VaultProps; t: number }> = ({ p, t }) =>
  p.vaultLive
    ? <Chip t={t} tone="green"><Tick s={t} size={24} />Vault live</Chip>
    : <Chip t={t} style={{ color: C.amber, boxShadow: `0 0 0 1px rgba(255,182,39,.45)` }}>Not deployed yet</Chip>;

/* ---------- 1. title ---------- */

const Title: React.FC<{ p: VaultProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.title[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 28, perspective: 800 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 20, opacity: io(frame, 0, 16) }}>
            <Ticker size={60} /><Label t={1} color="#A29D95" size={26}>holder vault</Label>
          </div>
          <Words text={"One vault.\nPaid out every 6 hours."} at={8} size={118} align="center" accent={["6", "hours"]} lh={1} />
          <Para t={io(frame, 44, 62)} align="center" width={1400}>In {stock(p)}, to wallets that held the $LUMEO minimum for the whole epoch.</Para>
          <Status p={p} t={io(frame, 56, 70)} />
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 2. flow ---------- */

const NODES: { icon: GlyphName; head: string; body: (p: VaultProps) => string }[] = [
  { icon: "coin", head: "In", body: () => "USDG and $LUMEO arrive, from Studio revenue or team buys" },
  { icon: "swap", head: "Swap", body: (p) => `Uniswap turns them into ${p.payout ?? "NVDA or AMD"}, straight back into the vault` },
  { icon: "vault", head: "Vault", body: (p) => `Holds ${stock(p)}. No withdraw, no migration` },
  { icon: "clock", head: "Every 6 h", body: (p) => `At most ${p.maxPayoutPercent}% of the vault per epoch, never above 50%` },
  { icon: "users", head: "Holders", body: () => "Split by $LUMEO balance × time held, plus the public whitelist" },
];

const Flow: React.FC<{ p: VaultProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const W = 280, GAP = 84;
  return (
    <Scene len={S.flow[1]}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", justifyContent: "center", perspective: 800 }}>
        <Words text="How it works" at={4} size={84} align="center" />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 370, display: "flex", justifyContent: "center", alignItems: "stretch", gap: GAP }}>
        {NODES.map((n, i) => {
          const s = spring({ frame: frame - 16 - i * 12, fps, config: { damping: 16, stiffness: 90 } });
          const hot = Math.floor(Math.max(0, frame - 80) / 22) % NODES.length === i && frame > 80;
          return (
            <div key={n.head} style={{ position: "relative", width: W, opacity: Math.min(1, s * 1.3), transform: `translateY(${(1 - s) * 60}px)` }}>
              <Panel glow={hot} style={{ height: 330, padding: 28, display: "flex", flexDirection: "column", gap: 18, background: hot ? "linear-gradient(180deg,#261c18,#151211)" : undefined }}>
                <GlyphTile name={n.icon} size={64} tone={i === 2 ? "amber" : "ember"} />
                <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, letterSpacing: "-0.03em", color: C.cream, lineHeight: 1 }}>{n.head}</span>
                <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 23, lineHeight: 1.4, color: "#A29D95" }}>{n.body(p)}</span>
              </Panel>
              {i < NODES.length - 1 && (
                <div style={{ position: "absolute", left: W + 8, top: 165, width: GAP - 16, height: 2, background: "rgba(244,241,234,.18)", opacity: io(frame, 30 + i * 12, 44 + i * 12) }}>
                  {[0, 1].map((d) => {
                    const u = ((frame + d * 16 + i * 5) % 32) / 32;
                    return <span key={d} style={{ position: "absolute", left: u * (GAP - 26), top: -4, width: 10, height: 10, borderRadius: 99, background: C.ember, boxShadow: `0 0 12px ${C.ember}` }} />;
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------- 3. who qualifies, and the whitelist in the open ---------- */

const Row: React.FC<{ t: number; children: React.ReactNode }> = ({ t, children }) => (
  <div style={{ display: "flex", alignItems: "flex-start", gap: 18, opacity: t, transform: `translateX(${(1 - t) * -20}px)` }}>
    <Tick s={t} size={34} />
    <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 29, lineHeight: 1.35, color: C.cream }}>{children}</span>
  </div>
);

const Who: React.FC<{ p: VaultProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 70, fps, config: { damping: 18, stiffness: 80 } });
  return (
    <Scene len={S.who[1]}>
      <div style={{ position: "absolute", left: 140, top: 0, bottom: 0, width: 800, display: "flex", flexDirection: "column", justifyContent: "center", gap: 30, perspective: 800 }}>
        <Label t={io(frame, 2, 16)}>Who is paid</Label>
        <Words text={"Hold the minimum,\nall epoch."} at={8} size={80} accent={["all", "epoch"]} />
        <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 6 }}>
          <Row t={io(frame, 34, 48)}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>Never under <Slot value={p.minLumeo} name="MIN_LUMEO" size={40} hot={false} /> $LUMEO for the full 6 hours</span>
          </Row>
          <Row t={io(frame, 44, 58)}>Pools, contracts and the burn address are left out</Row>
          <Row t={io(frame, 54, 68)}>At most 500 wallets per epoch</Row>
        </div>
      </div>
      {/* The whitelist: same size and weight as the rules beside it, never small print. */}
      <div style={{ position: "absolute", right: 130, top: "50%", width: 700, transform: `translateY(-50%) translateY(${(1 - s) * 80}px)`, opacity: s }}>
        <Panel glow style={{ padding: 40, display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <GlyphTile name="star" size={60} tone="amber" />
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, letterSpacing: "-0.03em", color: C.cream }}>Whitelist, in the open</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 10 }}>
            {Array.from({ length: 10 }, (_, i) => {
              const t = io(frame, 90 + i * 4, 104 + i * 4);
              return <span key={i} style={{ aspectRatio: "1", borderRadius: 12, background: "rgba(255,182,39,.12)", boxShadow: "inset 0 0 0 1.5px rgba(255,182,39,.5)", opacity: t, transform: `scale(${0.6 + 0.4 * t})` }} />;
            })}
          </div>
          <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, lineHeight: 1.4, color: C.cream, opacity: io(frame, 120, 136) }}>
            Up to 10 whitelisted wallets. Each counts as{" "}
            <span style={{ display: "inline-flex", verticalAlign: "middle" }}><Slot value={p.whitelistMultiplier} name="WHITELIST_MULTIPLIER" size={42} hot={false} /></span>
            {p.whitelistMultiplier !== null ? "×" : " ×"} one minimum holder.
          </div>
          <div style={{ fontFamily: MONO, fontSize: 21, lineHeight: 1.5, color: "#A29D95", opacity: io(frame, 140, 156) }}>
            The multiple is a public signed rule. Every whitelist change is a public on-chain event.
          </div>
        </Panel>
      </div>
    </Scene>
  );
};

/* ---------- 4. vault contents ---------- */

const Stat: React.FC<{ label: string; t: number; children: React.ReactNode; note?: string }> = ({ label, t, children, note }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: 30, borderRadius: 20, background: "rgba(11,10,10,.55)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.07)", opacity: t, transform: `translateY(${(1 - t) * 20}px)` }}>
    <span style={{ fontFamily: MONO, fontSize: 19, letterSpacing: "0.14em", color: "#A29D95", textTransform: "uppercase" }}>{label}</span>
    <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap", minHeight: 70 }}>{children}</div>
    {note && <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 20, color: "#7E7972" }}>{note}</span>}
  </div>
);

/** A 6-hour dial: the hand sweeps, the four epoch ends (00, 06, 12, 18 UTC) are marked. */
const Dial: React.FC<{ size: number }> = ({ size }) => {
  const frame = useCurrentFrame();
  const a = (frame * 1.6) % 360;
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100">
      <circle r="44" fill="none" stroke="rgba(244,241,234,.12)" strokeWidth="5" />
      <circle r="44" fill="none" stroke={C.ember} strokeWidth="5" strokeDasharray={`${(a / 360) * 276.5} 276.5`} transform="rotate(-90)" strokeLinecap="round" />
      {[0, 90, 180, 270].map((d) => <circle key={d} cx={44 * Math.sin((d * Math.PI) / 180)} cy={-44 * Math.cos((d * Math.PI) / 180)} r="4" fill={C.cream} />)}
      <line x1="0" y1="0" x2={30 * Math.sin((a * Math.PI) / 180)} y2={-30 * Math.cos((a * Math.PI) / 180)} stroke={C.cream} strokeWidth="3.5" strokeLinecap="round" />
      <circle r="4" fill={C.cream} />
    </svg>
  );
};

const Contents: React.FC<{ p: VaultProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 18, stiffness: 80 } });
  const unit = p.payout ?? "NVDA / AMD";
  return (
    <Scene len={S.contents[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1600 }}>
        <div style={{ width: 1500, transform: `rotateX(${(1 - s) * 20}deg) translateY(${(1 - s) * 100}px)`, opacity: s }}>
          <Panel glow style={{ padding: 44, display: "flex", flexDirection: "column", gap: 30 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <GlyphTile name="vault" size={66} tone="amber" />
                <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.035em", color: C.cream }}>What's in the vault</span>
              </div>
              <Status p={p} t={io(frame, 16, 30)} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1.25fr 1fr 1fr", gap: 22 }}>
              <Stat label={`Held · ${unit}`} t={io(frame, 20, 36)} note="Read it on the explorer at any time">
                <Slot value={p.vaultBalance} name="VAULT_BALANCE" size={72} />
              </Stat>
              <Stat label="Most paid per epoch" t={io(frame, 30, 46)} note="Hard ceiling in the contract: 50%">
                <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 72, letterSpacing: "-0.04em", color: C.cream, lineHeight: 1 }}>{p.maxPayoutPercent}%</span>
                <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 24, color: "#A29D95" }}>of what it holds</span>
              </Stat>
              <Stat label="Paid out so far" t={io(frame, 40, 56)}>
                <Slot value={p.totalPaid} name="TOTAL_PAID" size={64} hot={false} />
              </Stat>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 30, alignItems: "center", padding: "26px 30px", borderRadius: 20, background: "rgba(11,10,10,.55)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.07)", opacity: io(frame, 54, 70) }}>
              <Dial size={120} />
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ fontFamily: MONO, fontSize: 19, letterSpacing: "0.14em", color: "#A29D95", textTransform: "uppercase" }}>Epochs end</span>
                <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 44, color: C.cream }}>00:00 · 06:00 · 12:00 · 18:00 UTC</span>
                <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 22, color: "#7E7972" }}>Once an epoch ends it is paid once, never twice. An empty vault pays nothing.</span>
              </div>
            </div>
          </Panel>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 5. what cannot happen ---------- */

const RULES: { icon: GlyphName; text: (p: VaultProps) => string }[] = [
  { icon: "x", text: () => "No withdraw. No migration. Funds only leave as payouts." },
  { icon: "lock", text: (p) => (p.payout ? `Pays ${p.payout} only. Fixed at deploy, forever.` : "One payout token, fixed at deploy, forever.") },
  { icon: "clock", text: (p) => `At most ${p.maxPayoutPercent}% per epoch. Never above 50%.` },
  { icon: "users", text: () => "At most 500 wallets per epoch." },
  { icon: "eye", text: () => "Every split is published, so anyone can recompute it." },
  { icon: "shield", text: () => "The rules are on-chain, in POLICY." },
];

const Rules: React.FC<{ p: VaultProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.rules[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 46, perspective: 800 }}>
          <Words text="Written into the contract." at={4} size={84} align="center" accent={["contract"]} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 500px)", gap: 22 }}>
            {RULES.map((r, i) => {
              const t = io(frame, 18 + i * 7, 34 + i * 7);
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 20, padding: "24px 26px", borderRadius: 20, background: "rgba(20,18,17,.85)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.1)", opacity: t, transform: `translateY(${(1 - t) * 24}px)` }}>
                  <GlyphTile name={r.icon} size={56} />
                  <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 25, lineHeight: 1.35, color: C.cream }}>{r.text(p)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const LaunchVault: React.FC<VaultProps> = (p) => {
  const missing = [
    p.payout === null && "PAYOUT",
    p.vaultBalance === null && "VAULT_BALANCE",
    p.totalPaid === null && "TOTAL_PAID",
    p.minLumeo === null && "MIN_LUMEO",
    p.whitelistMultiplier === null && "WHITELIST_MULTIPLIER",
  ].filter(Boolean) as string[];
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Backdrop />
      <Floor />
      <Sequence from={S.title[0]} durationInFrames={S.title[1]}><Title p={p} /></Sequence>
      <Sequence from={S.flow[0]} durationInFrames={S.flow[1]}><Flow p={p} /></Sequence>
      <Sequence from={S.who[0]} durationInFrames={S.who[1]}><Who p={p} /></Sequence>
      <Sequence from={S.contents[0]} durationInFrames={S.contents[1]}><Contents p={p} /></Sequence>
      <Sequence from={S.rules[0]} durationInFrames={S.rules[1]}><Rules p={p} /></Sequence>
      <Sequence from={S.end[0]}><EndCard line={"A mechanism, not a promise."} accent={["mechanism"]} note="No returns are promised. Payouts depend on what the vault holds." /></Sequence>
      <DraftStamp missing={missing} />
    </AbsoluteFill>
  );
};
