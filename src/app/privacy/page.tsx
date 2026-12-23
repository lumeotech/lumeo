import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy · Lumeo",
  description: "What Lumeo Studio keeps, what it never collects, and how the opt-in that improves the layout model works.",
};

const UPDATED = "13 December 2026";

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 border-b border-white/10 pb-8 last:border-0">
      <h2 className="font-heading text-2xl font-extrabold tracking-tight">{title}</h2>
      <div className="space-y-3 text-[15.5px] leading-7 text-foreground/75 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="relative">
      <SiteHeader here="privacy" />
      <main className="mx-auto max-w-3xl space-y-8 px-6 pt-16">
        <div className="space-y-3">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Last updated {UPDATED}</p>
          <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em]">Privacy</h1>
          <p className="text-lg text-muted-foreground">Lumeo works without an account, and then your brand stays on your device. This page says what is kept where, and what changes when you sign in or publish something.</p>
        </div>

        <Block title="What stays on your device">
          <ul>
            <li><strong>Your logo file</strong> is placed by the layout engine in your browser. Lumeo stores it only if you sign in (it is part of your kits) or publish a Hub. It is never sent to the AI provider or to a GPU.</li>
            <li><strong>Your brand kit</strong> (colors, typefaces, the last sentence you typed) is saved in your browser&apos;s local storage so it is there when you come back. Clearing your browser data removes it from this device.</li>
            <li><strong>Your designs</strong>, with their pictures and the kit they use, are saved in your browser&apos;s own database and listed on your dashboard. They are not sent to Lumeo, also not when you sign in. Deleting a design removes it from that list; clearing your browser data removes them all, so save the ones you care about to a file.</li>
            <li><strong>Your exports</strong>, images and short videos, are drawn, encoded and downloaded in your browser.</li>
            <li><strong>Kit files</strong> you export are saved by your browser to your device. They contain the kit, including its logo.</li>
            <li><strong>API requests</strong> to /api/v1 are planned in memory and answered at once. The kit, the words and any logo link are not stored or logged with the content; only a count per address or key is kept for rate limits.</li>
            <li><strong>A kit from your link</strong>: when you paste a website, an X handle, a public GitHub repo or a token&apos;s contract address, Lumeo&apos;s server reads that one page and the files it links to (stylesheets, icons, logo images) and sends what it found back to your browser. It does not store or log the link, the page or the answer (what a public repo says is kept for a minute, so everyone who follows it gets one reading); only a count per address is kept for rate limits. A contract address is looked up on DEX Screener, and only the chain it was found on is counted, per day, with no address, wallet or IP. It sends no cookies or sign-in, reads only public addresses, and an X handle goes to X only. Colors are sampled from the logo in your browser, and only the kit you choose to save is kept, in this browser or in your account when you are signed in.</li>
            <li><strong>Share links</strong> hold the design inside the link itself (colors, typefaces, words and format). Nothing is uploaded, and the logo is never part of a link.</li>
          </ul>
        </Block>

        <Block title="When you sign in">
          <p>Signing in is optional. You sign one short message with a wallet; it moves nothing and costs no gas. While you are signed in, Lumeo stores this in your account so it follows you to another device:</p>
          <ul>
            <li>your wallet address;</li>
            <li>your brand kits, <strong>including their logo files</strong>, colors, typefaces and rules;</li>
            <li>your own templates;</li>
            <li>a list of your recent downloads: file name, format, kit name, the words on the visual and the file&apos;s SHA-256, never the image itself;</li>
            <li>the names of the Hubs you manage.</li>
          </ul>
          <p>A sign-in lasts 24 hours and uses one cookie, only for that. Signing out stops the syncing but does not delete what is stored. To have your account deleted, message us on X (see Contact).</p>
        </Block>

        <Block title="Holder access and votes">
          <p>If you choose to buy $LUMEO, Spice Flow uses Spicenet’s Privy account system. Spicenet and Privy receive your wallet address and the information needed to connect your wallet and process the purchase. The swap and transfers are public onchain. Checking holder access does not start a purchase.</p>
          <p>When a signed-in wallet opens the holder page or the brand board, or goes over the usual AI limit, Lumeo reads its $LUMEO balance from Robinhood Chain. The server may keep it in memory for ten minutes; it is never saved. If you vote, Lumeo stores your wallet address, your choice and the time. Only the totals are shown, never who voted for what.</p>
        </Block>

        <Block title="When you publish a Hub or claim a page">
          <p>A <strong>Hub</strong> is a public page. Publishing one stores and shows what you put on it: your kit with its logo files, your posts and your links. Your owner key stays in your browser, and Lumeo stores only its SHA-256. Taking the Hub down removes the page.</p>
          <p>The <strong>Robinhood Chain Hub</strong> makes pages from public data: the chain, DEX Screener and the project&apos;s own website. A team can claim its page or ask for it to be removed there. If you leave a contact with a removal request, it is stored with that request. If a team connects a Telegram group to <strong>Brand alarm</strong>, Lumeo stores that group&apos;s chat number until the alarm is turned off or the bot is removed. The bot does not store messages.</p>
        </Block>

        <Block title="Community designs">
          <p>When you share a template to the <strong>community gallery</strong>, Lumeo stores its layout: where each layer sits, its effects and which kit role colors it. Your logo, color values, typefaces, words and pictures are taken out in your browser and again on the server, and the page shows you exactly what will be shared first. Stored with it: the title, tags and credit you chose, and your account, so the daily sharing limit holds. Your wallet address is never shown. Taking a design needs no account; it is counted once a day per visitor, and no address is kept with the count.</p>
        </Block>

        <Block title="Background rendering">
          <p>Backgrounds are drawn in your browser. When you press <strong>GPU scene</strong>, a job is sent to a partner GPU network, or to Cloudflare Workers AI when no GPU node can take it. The job carries only what a renderer needs: the size, a seed and the prompt of one of Lumeo&apos;s own scenes. It never carries a logo, a sentence, your colors or a kit file. Your sentence does reach Lumeo&apos;s server, to pick the scene, and is not stored. To count the free renders, Lumeo stores a code made from your IP address and a server secret with each job. The code changes every day, and the address itself is not stored. That network lists each job in its public explorer, without the prompt.</p>
        </Block>

        <Block title="AI features">
          <p>When you use the <strong>AI art director</strong>, the description you type is sent to our AI provider (Anthropic&apos;s Claude, reached directly or through OpenRouter) to write the directions. When you use the <strong>AI assistant</strong> in the editor (review, suggestions or a request), it receives your request, the layout&apos;s geometry (the frame, the safe area and where each layer sits), the results of the brand checks and the words on the canvas. Color roles are named (for example &quot;accent&quot;), never their values. Your logo file, your colors and your kit are never sent.</p>
          <p><strong>With your own OpenRouter account</strong>, the same words go from your browser straight to OpenRouter, and Lumeo&apos;s server sees neither them nor your key. The key is kept in this browser until you disconnect or clear your browser data. Disconnecting removes it here; to end the key itself, delete it on OpenRouter.</p>
          <p>The answers are checked before you see them: a direction that changes or invents a number is dropped, and every AI edit runs through the brand checks again.</p>
          <p><strong>Colors from your logo</strong> are read on your device; nothing is uploaded for that.</p>
        </Block>

        <Block title="Help improve Lumeo (opt-in)">
          <p>The studio has a box labelled <strong>Help improve Lumeo</strong>. It is off until you tick it. If you tick it, each download sends an anonymous record that we use to train the model that orders layouts:</p>
          <ul>
            <li>the format, which layouts were shown (as layout measurements) and which one you downloaded;</li>
            <li>whether you edited it, and by how much each layer moved or was resized;</li>
            <li>how many kit colors and which of the built-in typefaces you used, the length of your sentence and how many figures it held.</li>
            <li>for a kit read from a token&apos;s contract address, the chain it was found on (Robinhood Chain, Base, BNB Chain, Solana or other), never the address.</li>
          </ul>
          <p>These records <strong>never include</strong> your logo, your color values, the words you typed or your name. They are not linked to an account. You can untick the box at any time; nothing is sent after that.</p>
          <p>Records are kept for at most twelve months and are used only to improve Lumeo&apos;s own models. They are not sold or shared for advertising.</p>
        </Block>

        <Block title="Logos and model training">
          <p>Lumeo does not train any model on uploaded logos. Logos belong to their owners, and a model trained on them could learn to reproduce them.</p>
        </Block>

        <Block title="Contact">
          <p>Questions or requests about your data: message <a href={SITE.xUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{SITE.xHandle}</a> on X. Lumeo is operated by Lumeo Technology Global.</p>
        </Block>
      </main>
      <SiteFooter />
    </div>
  );
}
