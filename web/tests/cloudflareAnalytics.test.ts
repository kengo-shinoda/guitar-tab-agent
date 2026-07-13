import { describe, expect, it } from "vitest";

import { cloudflareWebAnalyticsSnippet } from "../vite.config";

describe("cloudflareWebAnalyticsSnippet", () => {
  it("returns no tag when the token is absent", () => {
    expect(cloudflareWebAnalyticsSnippet(undefined)).toBe("");
  });

  it("returns no tag when the token is blank", () => {
    expect(cloudflareWebAnalyticsSnippet("   ")).toBe("");
  });

  it("returns the official Cloudflare Web Analytics snippet shape", () => {
    expect(cloudflareWebAnalyticsSnippet("dummytoken")).toBe(
      `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"dummytoken"}'></script>`
    );
  });
});
