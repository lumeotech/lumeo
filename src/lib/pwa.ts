/**
 * The installed app (update 25): how this browser can install Lumeo, if at all. Chromium browsers (Chrome, Edge,
 * Brave, Opera) fire `beforeinstallprompt` and get a real Install button; Safari on a Mac installs with File > Add to
 * Dock and on iPhone or iPad with Share > Add to Home Screen, so those get short instructions. Firefox on the desktop
 * cannot install sites, so it gets nothing. Once Lumeo runs as an app, nothing is shown.
 */
export type InstallWay = "prompt" | "safari-mac" | "ios" | "none";

export function installWay(ua: string, touchPoints: number, standalone: boolean, hasPrompt: boolean): InstallWay {
  if (standalone) return "none";
  if (hasPrompt) return "prompt";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const otherEngine = /Chrome|Chromium|CriOS|Edg|EdgiOS|Firefox|FxiOS|OPR|OPiOS/.test(ua);
  if (ios && /Safari\//.test(ua) && !otherEngine) return "ios";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !otherEngine) return "safari-mac";
  return "none";
}

export const INSTALL_HELP: Record<Exclude<InstallWay, "prompt" | "none">, { title: string; steps: string[] }> = {
  "safari-mac": { title: "Install Lumeo on your Mac", steps: ["In Safari (17 or later), open the File menu.", "Choose Add to Dock, then Add.", "Lumeo opens in its own window from the Dock."] },
  ios: { title: "Install Lumeo on this device", steps: ["Tap the Share button in Safari.", "Choose Add to Home Screen, then Add.", "Lumeo opens full screen from its icon."] },
};
