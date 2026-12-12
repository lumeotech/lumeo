import path from "node:path";
import { Config } from "@remotion/cli/config";

/**
 * For videos that draw with the site's own components (src/components), such as the share cards video: the site's
 * "@/..." paths, and one React (the video's) for both. Pass it with --config=remotion.site.config.ts; other videos do
 * not need it.
 */
Config.overrideWebpackConfig((c) => ({
  ...c,
  resolve: {
    ...c.resolve,
    alias: {
      ...(c.resolve?.alias ?? {}),
      "@": path.resolve(process.cwd(), "../src"),
      react: path.resolve(process.cwd(), "node_modules/react"),
      "react-dom": path.resolve(process.cwd(), "node_modules/react-dom"),
      // one Remotion too: the brand video templates in src/components/brand-video import it from the site
      remotion: path.resolve(process.cwd(), "node_modules/remotion"),
    },
  },
}));
