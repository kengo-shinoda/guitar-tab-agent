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

export default defineConfig({
  base: "./",
  plugins: [react(), basicPitchModelAssets()],
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"]
  }
});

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
