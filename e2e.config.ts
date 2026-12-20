import { defineConfig } from "e2e";
import { web } from "@e2e-dev/web";

export default defineConfig({
  tests: "e2e/**/*.e2e.ts",
  timeout: 60_000,
  targets: [
    {
      name: "web",
      engine: web({ viewport: { width: 1440, height: 900 } }),
      app: {
        url: "http://127.0.0.1:0/ascii-galaxy/",
        command: {
          executable: "sh",
          args: [
            "-c",
            "sh scripts/stage-pages.sh pages/ascii-galaxy && npx vite pages --host 127.0.0.1 --port {port} --strictPort",
          ],
        },
      },
    },
  ],
});
