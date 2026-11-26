"use client";

import { useState } from "react";
import { FORMATS } from "@/lib/formats";

/** "Formats built in": pick a format to see its frame. Same behaviour as the static site's script. */
export default function FormatPicker() {
  const [picked, setPicked] = useState(0);
  const p = FORMATS[picked];
  return (
    <div className="picker">
      <div className="presets" id="presets">
        {FORMATS.map((f, i) => (
          <button key={f.id} type="button" className="preset" aria-pressed={i === picked} onClick={() => setPicked(i)}>
            <span>{f.name}</span>
            <span className="mono">{f.size}</span>
          </button>
        ))}
      </div>
      <div className="viewer">
        <div className="viewer-stage">
          <div id="frame" className="frame" style={{ aspectRatio: p.ratio, width: p.frameW }}>
            <span aria-hidden="true" className="frame-dot" />
            <span className="frame-logo">S</span>
            <span className="frame-text" id="sample">{p.sample}</span>
          </div>
        </div>
        <div className="viewer-info" aria-live="polite">
          <strong id="picked-name">{p.name} · {p.size}</strong>
          <span id="picked-use">{p.use}</span>
        </div>
      </div>
    </div>
  );
}
