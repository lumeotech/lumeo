import type { IconType } from "react-icons";
import { LuActivity, LuBookOpen, LuBox, LuCode, LuCoins, LuCpu, LuDatabase, LuLayoutGrid, LuPalette, LuPlug, LuShieldCheck, LuWorkflow } from "react-icons/lu";

/** One icon per docs section, shared by the sidebar (client) and the section titles (server). */
export const DOC_ICONS: Record<string, IconType> = {
  overview: LuBookOpen,
  architecture: LuBox,
  "brand-kit": LuPalette,
  pipeline: LuWorkflow,
  "brand-lock": LuShieldCheck,
  formats: LuLayoutGrid,
  studio: LuPalette,
  api: LuCode,
  mcp: LuPlug,
  compute: LuCpu,
  credits: LuCoins,
  data: LuDatabase,
  status: LuActivity,
};
