"use client";

import { useState } from "react";
import { LuImagePlus } from "react-icons/lu";
import { deviceKey, deviceName, DEVICE_ANGLES, DEVICES, FINISHES, refit } from "@/lib/design/devices";
import { kitPalette } from "@/lib/design/flatten";
import { paintHex, type DeviceAngle, type DeviceKind, type DeviceNode, type Node } from "@/lib/design/model";
import type { Patch } from "@/lib/design/ops";
import type { Kit } from "@/lib/kit";
import { canDraw, Thumb } from "./MaterialsPanel";
import { Section, Seg, Swatches } from "./Panels";

/**
 * Devices (left rail): the phone, the laptop and the browser window, each tile the real render of what lands, on the
 * kit's ground, with the screenshot at hand already on its screen. A tile puts a device on the frame, puts the selected picture in one, or
 * changes the selected device.
 */

const line = "flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium transition-colors hover:bg-white/[0.12] disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4";
const TILES: [DeviceKind, DeviceAngle, string][] = [["phone", "left", "Phone"], ["phone", "front", "Phone, front"], ["laptop", "left", "Laptop"], ["laptop", "front", "Laptop, front"], ["browser", "left", "Browser"], ["browser", "front", "Browser, front"]];

export type DevicePick = { device: DeviceKind; angle: DeviceAngle };

export default function DevicesPanel({ kit, tries, frame, selected, onPick, onScreenshot }: { kit: Kit; tries: number; frame: boolean; selected: Node | null; onPick: (p: DevicePick) => void; onScreenshot: () => void }) {
  const device = selected?.type === "device" ? selected : null, image = selected?.type === "image" ? selected : null;
  const [can] = useState(canDraw);
  const ready = can && (frame || !!device || !!image);
  const look = { finish: device?.finish ?? "chrome", src: device?.src ?? image?.src ?? null, fit: "fill", scroll: 0 } as const;
  return (
    <div className="grid grid-cols-1 gap-4 px-4 pt-1 pb-6">
      <p className="text-[13px] leading-snug text-muted-foreground">
        {device ? "Pick a device to change this one." : image ? `Pick a device for ${image.name}.` : frame ? "Add a screenshot, or drop one on the canvas. It goes on the device's screen, in your kit's colors." : "Select a frame first. The device lands on it as a layer."}
      </p>
      <button type="button" onClick={onScreenshot} className={line}><LuImagePlus aria-hidden="true" />{device?.src ? "Replace the screenshot" : "Add a screenshot"}</button>
      <fieldset disabled={!ready} className="grid grid-cols-2 gap-x-2.5 gap-y-3 disabled:opacity-50">
        <legend className="sr-only">Devices</legend>
        {TILES.map(([id, angle, name]) => {
          const on = device?.device === id && device.angle === angle;
          return (
            <button key={name} type="button" aria-pressed={device ? on : undefined} onClick={() => onPick({ device: id, angle })}
              className={`group/pick grid content-start gap-1.5 rounded-lg text-left text-[13px] outline-none ${on ? "text-orange-300" : "text-muted-foreground hover:text-foreground"}`}>
              <span className={`block rounded-md ring-offset-2 ring-offset-card group-focus-visible/pick:ring-2 group-focus-visible/pick:ring-orange-400 ${on ? "ring-2 ring-orange-400" : "ring-white/25 group-hover/pick:ring-1"}`}>
                <Thumb key={tries} can={can} k={deviceKey({ ...look, device: id, angle }, paintHex(kit, device?.paint ?? "text"), kitPalette(kit), kit.logo.src)} logo={kit.logo.src} label="" ground={paintHex(kit, "ground")} />
              </span>
              <span className="truncate">{name}</span>
            </button>
          );
        })}
      </fieldset>
    </div>
  );
}

/** The selected device's own settings (right panel). */
export function DeviceProps({ kit, n, onPatch, onScreenshot }: { kit: Kit; n: DeviceNode; onPatch: (p: Patch, group?: string) => void; onScreenshot: () => void }) {
  const fits = (to: Partial<DevicePick>) => onPatch({ ...refit(n, to), ...(to.device && n.name === deviceName(n.device) ? { name: deviceName(to.device) } : {}) } as Patch);
  return (
    <>
      <Section title="Device">
        <Seg label="Device" value={n.device} onChange={(device) => fits({ device })} options={DEVICES.map((d) => [d.id, d.name] as const)} />
        <Seg label="Angle" value={n.angle} onChange={(angle) => fits({ angle })} options={DEVICE_ANGLES.map((a) => [a.id, a.name] as const)} />
        <Seg label="Finish" value={n.finish} onChange={(finish) => onPatch({ finish } as Patch)} options={FINISHES.map((f) => [f.id, f.name] as const)} />
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Body · kit only</span>
          <Swatches kit={kit} value={n.paint} onPick={(p) => p && onPatch({ paint: p } as Patch)} />
        </div>
      </Section>
      <Section title="Screen">
        <button type="button" onClick={onScreenshot} className={line}><LuImagePlus aria-hidden="true" />{n.src ? "Replace the screenshot" : "Add a screenshot"}</button>
        {n.src && <Seg label="Fit" value={n.fit} onChange={(fit) => onPatch({ fit } as Patch)} options={[["fill", "Fill the screen"], ["fit", "Show all of it"]] as const} />}
        {n.src && n.fit === "fill" && (
          <label className="flex min-h-8 items-center gap-2 text-xs text-muted-foreground max-md:min-h-11"><span className="w-12 shrink-0">Scroll</span>
            <input type="range" min={0} max={100} value={Math.round(n.scroll * 100)} onChange={(e) => onPatch({ scroll: Number(e.target.value) / 100 } as Patch, `scroll-${n.id}`)}
              aria-valuetext={`${Math.round(n.scroll * 100)}% down the screenshot`} className="min-w-0 flex-1 accent-orange-400 max-md:h-11" />
          </label>
        )}
        <p className="text-xs text-muted-foreground">{n.src ? "The screenshot stays in this browser and in your .lumeo file." : "Without a screenshot the screen shows your kit's logo."} SVG export keeps the device as a picture.</p>
      </Section>
    </>
  );
}
