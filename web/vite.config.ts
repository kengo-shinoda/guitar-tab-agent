import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve } from "node:path";
import type { Plugin } from "vite";

const basicPitchModelDir = resolve(
  "node_modules/@spotify/basic-pitch/model"
);
const basicPitchModelFiles = ["model.json", "group1-shard1of1.bin"] as const;
const cloudflareBeaconSrc =
  "https://static.cloudflareinsights.com/beacon.min.js";

export default defineConfig(({ command, mode }) => {
  const analyticsToken =
    command === "build" && mode === "production"
      ? process.env.VITE_CF_ANALYTICS_TOKEN
      : undefined;

  return {
    base: "./",
    plugins: [
      react(),
      basicPitchModelAssets(),
      cloudflareWebAnalytics(analyticsToken)
    ],
    test: {
      include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"]
    }
  };
});

export function cloudflareWebAnalyticsSnippet(
  token: string | undefined
): string {
  const trimmedToken = token?.trim();
  if (!trimmedToken) {
    return "";
  }

  return `<script defer src="${cloudflareBeaconSrc}" data-cf-beacon='${JSON.stringify({ token: trimmedToken })}'></script>`;
}

function cloudflareWebAnalytics(token: string | undefined): Plugin {
  return {
    name: "cloudflare-web-analytics",
    transformIndexHtml(html) {
      const snippet = cloudflareWebAnalyticsSnippet(token);
      if (!snippet) {
        return html;
      }

      return html.replace("</head>", `  ${snippet}\n  </head>`);
    }
  };
}

function basicPitchModelAssets(): Plugin {
  return {
    name: "basic-pitch-model-assets",
    configureServer(server) {
      server.middlewares.use(
        "/model",
        (request: IncomingMessage, response: ServerResponse, next) => {
          const fileName = request.url?.replace(/^\//, "");
          if (
            fileName == null ||
            !basicPitchModelFiles.includes(
              fileName as (typeof basicPitchModelFiles)[number]
            )
          ) {
            next();
            return;
          }
          response.setHeader("Content-Type", contentType(fileName));
          response.end(readFileSync(resolve(basicPitchModelDir, fileName)));
        }
      );
    },
    generateBundle() {
      for (const fileName of basicPitchModelFiles) {
        this.emitFile({
          type: "asset",
          fileName: `model/${fileName}`,
          source: readFileSync(resolve(basicPitchModelDir, fileName))
        });
      }
    }
  };
}

function contentType(fileName: string): string {
  switch (extname(fileName)) {
    case ".json":
      return "application/json";
    case ".bin":
      return "application/octet-stream";
    default:
      return "application/octet-stream";
  }
}
