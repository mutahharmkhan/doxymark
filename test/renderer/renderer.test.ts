import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { parseIndex, parse } from "../../src/parser/index.js";
import { render } from "../../src/renderer/renderer.js";
import { markdownTemplates } from "../../src/renderer/templates/markdown.js";
import { fumadocsPreset } from "../../src/renderer/presets/fumadocs.js";

const FIXTURES_DIR = join(import.meta.dirname, "../fixtures");

describe("renderer", () => {
  it("should render parsed files to markdown", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, markdownTemplates, {
      urlPrefix: "/api",
    });

    expect(output.files.length).toBeGreaterThan(0);

    for (const file of output.files) {
      expect(file.path).toMatch(/\.md$/);
      expect(file.content).toBeTruthy();
      expect(file.content).toContain("# ");
    }
  });

  it("should render lv_obj.h with functions section", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, markdownTemplates, {
      urlPrefix: "/api",
    });

    const objFile = output.files.find((f) => f.path.includes("lv_obj"));
    expect(objFile).toBeDefined();
    expect(objFile!.content).toContain("## Functions");
    expect(objFile!.content).toContain("lv_obj_create");
    expect(objFile!.content).toContain("```c");
  });

  it("should render with Fumadocs preset producing MDX", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, fumadocsPreset, {
      urlPrefix: "/api",
    });

    expect(output.files.length).toBeGreaterThan(0);

    for (const file of output.files) {
      expect(file.path).toMatch(/\.mdx$/);
      expect(file.content).toContain("---");
      expect(file.content).toContain("title:");
    }
  });

  it("should produce anchor tags in markdown", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, markdownTemplates, {
      urlPrefix: "/api",
    });

    const objFile = output.files.find((f) => f.path.includes("lv_obj"));
    expect(objFile).toBeDefined();
    expect(objFile!.content).toContain('<a id="lv_obj_create"></a>');
  });

  it("should produce {#id} anchors in Fumadocs preset", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, fumadocsPreset, {
      urlPrefix: "/api",
    });

    const objFile = output.files.find((f) => f.path.includes("lv_obj"));
    expect(objFile).toBeDefined();
    expect(objFile!.content).toContain("{#lv_obj_create}");
  });
});

describe("markdownTemplates", () => {
  it("should format symbol refs as markdown links when path is available", () => {
    const ref = { name: "lv_obj_t", refid: "test", path: "core/lv_obj_h#lv_obj_t" };
    const result = markdownTemplates.symbolRef(ref);
    expect(result).toBe("[lv_obj_t](core/lv_obj_h#lv_obj_t)");
  });

  it("should format symbol refs as code when path is unavailable", () => {
    const ref = { name: "lv_obj_t", refid: "test" };
    const result = markdownTemplates.symbolRef(ref);
    expect(result).toBe("`lv_obj_t`");
  });

  it("should format section headings", () => {
    expect(markdownTemplates.sectionHeading("Functions", 2)).toBe("## Functions");
    expect(markdownTemplates.sectionHeading("Enums", 3)).toBe("### Enums");
  });
});

describe("fumadocsPreset", () => {
  it("should format symbol refs as ApiLink components", () => {
    const ref = { name: "lv_obj_t", refid: "test", path: "core/lv_obj_h#lv_obj_t" };
    const result = fumadocsPreset.symbolRef(ref);
    expect(result).toBe('<ApiLink name="lv_obj_t" />');
  });

  it("should format anchors as {#id}", () => {
    expect(fumadocsPreset.anchor("test-id")).toBe("{#test-id}");
  });
});
