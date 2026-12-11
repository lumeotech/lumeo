import React from "react";
import { AdFrame, ListCard } from "./AdFrame";

/**
 * Update 46, Lumeo inside AI assistants, as one still in the light ad look. The hero is the real docs section
 * (/docs#mcp, public/ad/u46-docs.jpg); the card lists the six checks a real make_post call returned for "Orbit 2.0 is
 * live: sync is 40% faster" in the midnight kit (square). No chat transcript is drawn.
 */
export const Update46: React.FC = () => (
  <AdFrame
    tags={["Update 46", "MCP", "Claude, ChatGPT"]}
    lines={["Ask your assistant.", "Get an on-brand post."]}
    hero="ad/u46-docs.jpg"
    heroLabel="Docs: AI assistants"
    heroLeft={700}
    card={<ListCard title="MAKE_POST: SIX CHECKS" items={["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"]} scale={1.3} />}
    cta="One URL in your assistant."
    url="lumeo.technology/docs"
  />
);
