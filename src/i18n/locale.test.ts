import { describe, expect, it } from "vitest";
import { isSpanishOnly, localeFromPath, localizedPath, pickLocalized } from "@/i18n/locale";

describe("localeFromPath", () => {
  it("uses English only under /en", () => {
    expect(localeFromPath("/en")).toBe("en");
    expect(localeFromPath("/en/about")).toBe("en");
  });

  it("uses Spanish everywhere else", () => {
    expect(localeFromPath("/")).toBe("es");
    expect(localeFromPath("/about")).toBe("es");
    expect(localeFromPath("/energia")).toBe("es");
  });
});

describe("localizedPath", () => {
  it("prefixes English paths and leaves Spanish ones alone", () => {
    expect(localizedPath("en", "/")).toBe("/en");
    expect(localizedPath("en", "/blog/github")).toBe("/en/blog/github");
    expect(localizedPath("es", "/blog/github")).toBe("/blog/github");
  });

  it("never prefixes the Spanish-only sections", () => {
    expect(localizedPath("en", "/liquidacionagpe/metodologia")).toBe("/liquidacionagpe/metodologia");
    expect(isSpanishOnly("/admin/login")).toBe(true);
    expect(isSpanishOnly("/portfolio/liquidacion-agpe")).toBe(false);
  });
});

describe("pickLocalized", () => {
  it("falls back to the other language when the field is empty", () => {
    expect(pickLocalized("es", "", "English")).toBe("English");
    expect(pickLocalized("en", "Español", "  ")).toBe("Español");
    expect(pickLocalized("es", "Hola", "Hello")).toBe("Hola");
  });
});
