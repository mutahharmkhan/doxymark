import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { parseIndex, parse } from "../../src/parser/index.js";
import { render } from "../../src/renderer/renderer.js";
import { markdownTemplates, sanitizeForTableCell } from "../../src/renderer/templates/markdown.js";
import { fumadocsPreset } from "../../src/renderer/presets/fumadocs.js";
import type { DoxygenTypedef, DoxygenMacro, DoxygenFunction } from "../../src/parser/types.js";
import { resolveDescriptionRefs } from "../../src/parser/symbol-index.js";

const FIXTURES_DIR = join(import.meta.dirname, "../fixtures");

describe("renderer", () => {
  it("should render parsed files to markdown", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, markdownTemplates);

    expect(output.files.length).toBeGreaterThan(0);

    for (const file of output.files) {
      expect(file.path).toMatch(/\.md$/);
      expect(file.content).toBeTruthy();
      expect(file.content).toContain("# ");
    }
  });

  it("should render lv_obj.h with functions section", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, markdownTemplates);

    const objFile = output.files.find((f) => f.path.includes("lv_obj"));
    expect(objFile).toBeDefined();
    expect(objFile!.content).toContain("## Functions");
    expect(objFile!.content).toContain("lv_obj_create");
    expect(objFile!.content).toContain("```c");
  });

  it("should render with Fumadocs preset producing MDX", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, fumadocsPreset);

    expect(output.files.length).toBeGreaterThan(0);

    for (const file of output.files) {
      expect(file.path).toMatch(/\.mdx$/);
      expect(file.content).toContain("---");
      expect(file.content).toContain("title:");
    }
  });

  it("should produce anchor tags in markdown", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, markdownTemplates);

    const objFile = output.files.find((f) => f.path.includes("lv_obj"));
    expect(objFile).toBeDefined();
    expect(objFile!.content).toContain('<a id="lv_obj_create"></a>');
  });

  it("should produce {#id} anchors in Fumadocs preset", async () => {
    const parseResult = await parse(FIXTURES_DIR);
    const output = render(parseResult, fumadocsPreset);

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

describe("typedef rendering", () => {
  const dummyCtx = { index: {} } as any;

  it("should use definition for function pointer typedefs", () => {
    const td: DoxygenTypedef = {
      name: "lv_layout_update_cb_t",
      id: "test",
      type: { text: "void(*", refs: [] },
      definition: "typedef void(* lv_layout_update_cb_t) (lv_obj_t *, void *user_data)",
      argsstring: ")(lv_obj_t *, void *user_data)",
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.typedef(td, dummyCtx);
    expect(result).toContain("typedef void(* lv_layout_update_cb_t) (lv_obj_t *, void *user_data)");
    // Should NOT duplicate the argsstring
    expect(result).not.toContain("user_data))(");
  });

  it("should fall back to type + name when definition is absent", () => {
    const td: DoxygenTypedef = {
      name: "my_int",
      id: "test",
      type: { text: "int", refs: [] },
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.typedef(td, dummyCtx);
    expect(result).toContain("typedef int my_int");
  });
});

describe("macro rendering", () => {
  const dummyCtx = { index: {} } as any;

  it("should render parameterized macro body with backslash continuation", () => {
    const mac: DoxygenMacro = {
      name: "LV_COLOR_MAKE",
      id: "test",
      params: ["r8", "g8", "b8"],
      initializer: "{b8, g8, r8}",
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.macro(mac, dummyCtx);
    expect(result).toContain("#define LV_COLOR_MAKE(r8, g8, b8) \\");
    expect(result).toContain("    {b8, g8, r8}");
    expect(result).not.toContain("//");
  });

  it("should render parameterized macro without body when no initializer", () => {
    const mac: DoxygenMacro = {
      name: "MY_MACRO",
      id: "test",
      params: ["x"],
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.macro(mac, dummyCtx);
    expect(result).toContain("#define MY_MACRO(x)");
    expect(result).not.toContain("\\");
  });
});

describe("sanitizeForTableCell", () => {
  it("should convert fenced code blocks to inline code", () => {
    const input = "Some text\n```c\nlv_label_set_text(label, \"hello\");\n```\nmore text";
    const result = sanitizeForTableCell(input);
    expect(result).not.toContain("```");
    expect(result).toContain('`lv_label_set_text(label, "hello");`');
  });

  it("should replace newlines with <br/>", () => {
    const input = "line one\nline two";
    const result = sanitizeForTableCell(input);
    expect(result).toBe("line one<br/>line two");
  });

  it("should handle multiline code blocks by joining lines", () => {
    const input = "before\n```c\nint a = 1;\nint b = 2;\n```\nafter";
    const result = sanitizeForTableCell(input);
    expect(result).not.toContain("```");
    expect(result).toContain("`int a = 1; int b = 2;`");
  });

  it("should return plain text unchanged", () => {
    const input = "simple description";
    const result = sanitizeForTableCell(input);
    expect(result).toBe("simple description");
  });
});

describe("resolveDescriptionRefs — backtick-wrapped link unwrapping", () => {
  it("should unwrap backtick-enclosed links after resolving dxref", () => {
    // Simulate a file compound with a description containing `[name]({{dxref:id}})`
    const compound: any = {
      kind: "file",
      name: "test.h",
      compoundId: "test_8h",
      path: "test.h",
      brief: "`[lv_obj_flag_t]({{dxref:abc}})`",
      description: "",
      functions: [],
      enums: [],
      structs: [],
      typedefs: [],
      macros: [],
      variables: [],
    };
    const refidMap: Record<string, string> = { abc: "core/lv_obj_h#lv_obj_flag_t" };
    resolveDescriptionRefs([compound], refidMap);
    // Should become [`name`](path) — link with code-styled text, not `[name](path)`
    expect(compound.brief).toBe("[`lv_obj_flag_t`](core/lv_obj_h#lv_obj_flag_t)");
  });

  it("should leave non-backtick-wrapped links alone", () => {
    const compound: any = {
      kind: "file",
      name: "test.h",
      compoundId: "test_8h",
      path: "test.h",
      brief: "See [lv_obj_create]({{dxref:func123}}) for details",
      description: "",
      functions: [],
      enums: [],
      structs: [],
      typedefs: [],
      macros: [],
      variables: [],
    };
    const refidMap: Record<string, string> = { func123: "core/lv_obj_h#lv_obj_create" };
    resolveDescriptionRefs([compound], refidMap);
    expect(compound.brief).toBe("See [lv_obj_create](core/lv_obj_h#lv_obj_create) for details");
  });
});

describe("hasCppAttributes — language tag selection", () => {
  const dummyCtx = { index: {} } as any;

  function makeFn(overrides: Partial<DoxygenFunction> = {}): DoxygenFunction {
    return {
      name: "test_func",
      id: "test",
      returnType: { text: "void", refs: [] },
      params: [],
      brief: "",
      description: "",
      returnDescription: "",
      retvalDescriptions: new Map(),
      exceptions: new Map(),
      notes: [],
      warnings: [],
      seeAlso: [],
      isStatic: false,
      additionalSections: {},
      definition: "void test_func()",
      argsstring: "()",
      ...overrides,
    };
  }

  it("should use ```c for plain C functions", () => {
    const fn = makeFn();
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("```c");
    expect(result).not.toContain("```cpp");
  });

  it("should use ```c for inline functions (inline is valid C99+)", () => {
    const fn = makeFn({ isInline: true });
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("```c");
    expect(result).not.toContain("```cpp");
  });

  it("should use ```c for volatile functions (volatile is valid C)", () => {
    const fn = makeFn({ isVolatile: true });
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("```c");
    expect(result).not.toContain("```cpp");
  });

  it("should use ```cpp for constexpr functions", () => {
    const fn = makeFn({ isConstexpr: true });
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("```cpp");
  });

  it("should use ```cpp for template functions", () => {
    const fn = makeFn({ templateParams: [{ name: "T", type: { text: "typename", refs: [] }, description: "" }] });
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("```cpp");
  });
});

describe("variadic param rendering", () => {
  const dummyCtx = { index: {} } as any;

  it("should render variadic param with name '...' and empty type", () => {
    const fn: DoxygenFunction = {
      name: "printf_like",
      id: "test",
      returnType: { text: "void", refs: [] },
      params: [
        { name: "fmt", type: { text: "const char *", refs: [] }, description: "format string" },
        { name: "...", type: { text: "", refs: [] }, description: "variadic args" },
      ],
      brief: "",
      description: "",
      returnDescription: "",
      retvalDescriptions: new Map(),
      exceptions: new Map(),
      notes: [],
      warnings: [],
      seeAlso: [],
      isStatic: false,
      additionalSections: {},
      definition: "void printf_like(const char *fmt, ...)",
      argsstring: "(const char *fmt, ...)",
    };
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("| `...` | | variadic args |");
  });

  it("should render variadic param when type is '...' and name is empty", () => {
    const fn: DoxygenFunction = {
      name: "test",
      id: "test",
      returnType: { text: "void", refs: [] },
      params: [
        { name: "", type: { text: "...", refs: [] }, description: "" },
      ],
      brief: "",
      description: "",
      returnDescription: "",
      retvalDescriptions: new Map(),
      exceptions: new Map(),
      notes: [],
      warnings: [],
      seeAlso: [],
      isStatic: false,
      additionalSections: {},
      definition: "void test(...)",
      argsstring: "(...)",
    };
    const result = markdownTemplates.function(fn, dummyCtx);
    expect(result).toContain("| `...` | |");
    // Should NOT have empty backticks for name
    expect(result).not.toContain("| `` |");
  });
});

describe("multi-line macro initializer", () => {
  const dummyCtx = { index: {} } as any;

  it("should render multi-line initializer with backslash continuations (with params)", () => {
    const mac: DoxygenMacro = {
      name: "MY_MACRO",
      id: "test",
      params: ["x"],
      initializer: "(x) ?\n(x + 1) :\n(x - 1)",
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.macro(mac, dummyCtx);
    expect(result).toContain("#define MY_MACRO(x) \\");
    expect(result).toContain("    (x) ? \\");
    expect(result).toContain("    (x + 1) : \\");
    expect(result).toContain("    (x - 1)");
    // Last line should NOT have backslash
    expect(result).not.toContain("(x - 1) \\");
  });

  it("should render multi-line initializer without params", () => {
    const mac: DoxygenMacro = {
      name: "BIG_VALUE",
      id: "test",
      initializer: "(a) ?\n(b) :\n(c)",
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.macro(mac, dummyCtx);
    expect(result).toContain("#define BIG_VALUE (a) ? \\");
    expect(result).toContain("    (b) : \\");
    expect(result).toContain("    (c)");
    // Last line should NOT have backslash continuation
    expect(result).not.toContain("(c) \\");
  });

  it("should render single-line initializer without params normally", () => {
    const mac: DoxygenMacro = {
      name: "VALUE",
      id: "test",
      initializer: "42",
      brief: "",
      description: "",
      additionalSections: {},
    };
    const result = markdownTemplates.macro(mac, dummyCtx);
    expect(result).toContain("#define VALUE 42");
    expect(result).not.toContain("\\");
  });
});
