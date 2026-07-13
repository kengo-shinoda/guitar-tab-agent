import { describe, expect, it } from "vitest";

import { WEB_CORE_VERSION } from "../src/core/version";

describe("web scaffold", () => {
  it("exposes a core version placeholder", () => {
    expect(WEB_CORE_VERSION).toBe("0.0.0");
  });
});
