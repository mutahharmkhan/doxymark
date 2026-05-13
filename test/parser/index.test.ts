import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { parseIndex, parse } from "../../src/parser/index.js";
import type { DoxygenFile } from "../../src/parser/types.js";

const FIXTURES_DIR = join(import.meta.dirname, "../fixtures");

describe("parseIndex", () => {
  it("should parse index.xml and return compound entries", () => {
    const entries = parseIndex(FIXTURES_DIR);
    expect(entries.length).toBeGreaterThan(0);
  });

  it("should only include relevant kinds", () => {
    const entries = parseIndex(FIXTURES_DIR);
    const kinds = new Set(entries.map((e) => e.kind));
    const relevantKinds = ["file", "struct", "union", "class", "namespace", "group", "page", "example"];
    for (const kind of kinds) {
      expect(relevantKinds).toContain(kind);
    }
  });

  it("should include file compounds", () => {
    const entries = parseIndex(FIXTURES_DIR);
    const fileEntries = entries.filter((e) => e.kind === "file");
    expect(fileEntries.length).toBeGreaterThan(0);
  });

  it("should include struct compounds", () => {
    const entries = parseIndex(FIXTURES_DIR);
    const structEntries = entries.filter((e) => e.kind === "struct");
    expect(structEntries.length).toBeGreaterThan(0);
  });

  it("should have refid and name for each entry", () => {
    const entries = parseIndex(FIXTURES_DIR);
    for (const entry of entries) {
      expect(entry.refid).toBeTruthy();
      expect(entry.name).toBeTruthy();
    }
  });

  it("should include known LVGL files", () => {
    const entries = parseIndex(FIXTURES_DIR);
    const names = entries.map((e) => e.name);
    expect(names).toContain("lv_obj.h");
  });
});

describe("parse — dropEmptyFiles", () => {
  it("keeps all file compounds by default", async () => {
    const result = await parse(FIXTURES_DIR);
    const files = result.compounds.filter((c): c is DoxygenFile => c.kind === "file");
    expect(files.length).toBeGreaterThan(0);
    // Sanity: fixtures all declare members, so default and dropEmptyFiles should agree here.
    for (const f of files) {
      const isEmpty =
        f.functions.length === 0 &&
        f.enums.length === 0 &&
        f.structs.length === 0 &&
        f.typedefs.length === 0 &&
        f.macros.length === 0 &&
        f.variables.length === 0;
      expect(isEmpty).toBe(false);
    }
  });

  it("drops file compounds with zero declared members when enabled", async () => {
    const result = await parse(FIXTURES_DIR, { dropEmptyFiles: true });
    const files = result.compounds.filter((c): c is DoxygenFile => c.kind === "file");
    for (const f of files) {
      const total =
        f.functions.length +
        f.enums.length +
        f.structs.length +
        f.typedefs.length +
        f.macros.length +
        f.variables.length;
      expect(total).toBeGreaterThan(0);
    }
  });
});
