import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://music.missionmike.dev",
  trailingSlash: "never",
  build: {
    format: "file",
  },
});
