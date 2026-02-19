import { describe, it, expect } from "vitest";
import { parseDescription, parseBriefDescription } from "../../src/parser/description.js";
import { createWarningCollector } from "../../src/parser/warnings.js";

describe("parseDescription", () => {
  describe("simplesect kinds", () => {
    it("should handle pre simplesect", () => {
      const node = {
        para: {
          simplesect: { para: "Must call init first" },
          "@_kind": "pre",
        },
      };
      const result = parseDescription(node);
      expect(result.additionalSections["pre"]).toContain("Must call init first");
    });

    it("should handle post simplesect", () => {
      const node = {
        para: {
          simplesect: { para: "Object is initialized" },
          "@_kind": "post",
        },
      };
      const result = parseDescription(node);
      expect(result.additionalSections["post"]).toContain("Object is initialized");
    });

    it("should handle invariant simplesect", () => {
      const node = {
        para: {
          simplesect: { para: "Size > 0" },
          "@_kind": "invariant",
        },
      };
      const result = parseDescription(node);
      expect(result.additionalSections["invariant"]).toContain("Size > 0");
    });

    it("should handle par simplesect with title", () => {
      const node = {
        para: {
          simplesect: { title: "Custom Section", para: "Custom content" },
          "@_kind": "par",
        },
      };
      const result = parseDescription(node);
      expect(result.additionalSections["Custom Section"]).toBeDefined();
    });

    it("should handle copyright simplesect", () => {
      const node = {
        para: {
          simplesect: { para: "2024 ACME Corp" },
          "@_kind": "copyright",
        },
      };
      const result = parseDescription(node);
      expect(result.additionalSections["copyright"]).toContain("2024 ACME Corp");
    });

    it("should handle date simplesect", () => {
      const node = {
        para: {
          simplesect: { para: "2024-01-01" },
          "@_kind": "date",
        },
      };
      const result = parseDescription(node);
      expect(result.additionalSections["date"]).toContain("2024-01-01");
    });

    it("should warn on unknown simplesect kind", () => {
      const collector = createWarningCollector();
      const node = {
        para: {
          simplesect: { para: "content" },
          "@_kind": "unknownkind",
        },
      };
      parseDescription(node, collector);
      expect(collector.getWarnings().some((w) => w.includes("Unknown simplesect kind"))).toBe(true);
    });
  });

  describe("parameterlist kinds", () => {
    it("should handle retval parameterlist", () => {
      const node = {
        para: {
          parameterlist: {
            "@_kind": "retval",
            parameteritem: [
              {
                parameternamelist: { parametername: "0" },
                parameterdescription: { para: "Success" },
              },
            ],
          },
        },
      };
      const result = parseDescription(node);
      expect(result.retvalDescriptions.get("0")).toBe("Success");
    });

    it("should handle exception parameterlist", () => {
      const node = {
        para: {
          parameterlist: {
            "@_kind": "exception",
            parameteritem: [
              {
                parameternamelist: { parametername: "std::runtime_error" },
                parameterdescription: { para: "If init fails" },
              },
            ],
          },
        },
      };
      const result = parseDescription(node);
      expect(result.exceptionDescriptions.get("std::runtime_error")).toBe("If init fails");
    });

    it("should handle templateparam parameterlist", () => {
      const node = {
        para: {
          parameterlist: {
            "@_kind": "templateparam",
            parameteritem: [
              {
                parameternamelist: { parametername: "T" },
                parameterdescription: { para: "The value type" },
              },
            ],
          },
        },
      };
      const result = parseDescription(node);
      expect(result.templateParamDescriptions.get("T")).toBe("The value type");
    });

    it("should handle param direction attribute", () => {
      const node = {
        para: {
          parameterlist: {
            "@_kind": "param",
            parameteritem: [
              {
                parameternamelist: {
                  parametername: { "#text": "parent", "@_direction": "in" },
                },
                parameterdescription: { para: "The parent object" },
              },
            ],
          },
        },
      };
      const result = parseDescription(node);
      expect(result.paramDirections.get("parent")).toBe("in");
      expect(result.paramDescriptions.get("parent")).toBe("The parent object");
    });

    it("should warn on unknown parameterlist kind", () => {
      const collector = createWarningCollector();
      const node = {
        para: {
          parameterlist: {
            "@_kind": "unknown_kind",
            parameteritem: [
              {
                parameternamelist: { parametername: "x" },
                parameterdescription: { para: "value" },
              },
            ],
          },
        },
      };
      parseDescription(node, collector);
      expect(collector.getWarnings().some((w) => w.includes("Unknown parameterlist kind"))).toBe(true);
    });
  });

  describe("sect1-sect6", () => {
    it("should render sect1 as ##", () => {
      const node = {
        para: "intro text",
        sect1: [
          {
            title: "Section One",
            para: "Section one content",
          },
        ],
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("## Section One");
      expect(result.markdown).toContain("Section one content");
    });

    it("should render nested sect2 as ###", () => {
      const node = {
        sect1: [
          {
            title: "Outer",
            para: "Outer content",
            sect2: [
              {
                title: "Inner",
                para: "Inner content",
              },
            ],
          },
        ],
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("## Outer");
      expect(result.markdown).toContain("### Inner");
    });
  });

  describe("xrefsect", () => {
    it("should render xrefsect as blockquote", () => {
      const node = {
        para: {
          xrefsect: [
            {
              xreftitle: "Todo",
              xrefdescription: { para: "Fix this later" },
            },
          ],
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("> **Todo:** Fix this later");
    });
  });

  describe("block-level elements", () => {
    it("should render blockquote", () => {
      const node = {
        para: {
          blockquote: { para: "Quoted text" },
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("> ");
    });

    it("should render verbatim as fenced code block", () => {
      const node = {
        para: {
          verbatim: "raw text here",
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("```");
      expect(result.markdown).toContain("raw text here");
    });

    it("should render image with alt text", () => {
      const node = {
        para: {
          image: { "#text": "alt text", "@_name": "diagram.png" },
          "@_type": "html",
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("![alt text](diagram.png)");
    });

    it("should render anchor as HTML", () => {
      const node = {
        para: {
          anchor: { "@_id": "my-anchor" },
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain('<a id="my-anchor"></a>');
    });

    it("should render hruler as ---", () => {
      const node = {
        para: "before",
        hruler: "",
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("---");
    });

    it("should render preformatted as code block", () => {
      const node = {
        para: {
          preformatted: "preformatted content",
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("```");
      expect(result.markdown).toContain("preformatted content");
    });

    it("should handle variablelist", () => {
      const node = {
        para: {
          variablelist: {
            varlistentry: [{ term: "key" }],
            listitem: [{ para: "value" }],
          },
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("**key**");
      expect(result.markdown).toContain("value");
    });

    it("should handle details element", () => {
      const node = {
        para: {
          details: {
            summary: "Click to expand",
            para: "Hidden content",
          },
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toContain("<details>");
      expect(result.markdown).toContain("<summary>");
      expect(result.markdown).toContain("</details>");
    });
  });

  describe("inline markup", () => {
    it("should render strikethrough with s", () => {
      const node = { para: { s: "deleted" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("~~deleted~~");
    });

    it("should render strikethrough with strike", () => {
      const node = { para: { strike: "deleted" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("~~deleted~~");
    });

    it("should render strikethrough with del", () => {
      const node = { para: { del: "deleted" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("~~deleted~~");
    });

    it("should render underline", () => {
      const node = { para: { underline: "underlined" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("<u>underlined</u>");
    });

    it("should render subscript", () => {
      const node = { para: { subscript: "2" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("<sub>2</sub>");
    });

    it("should render superscript", () => {
      const node = { para: { superscript: "2" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("<sup>2</sup>");
    });

    it("should render nonbreakablespace", () => {
      // NBSP between two text segments so it doesn't get trimmed
      const node = { para: [{ "#text": "a", nonbreakablespace: "" }, "b"] };
      const result = parseDescription(node);
      expect(result.markdown).toContain("a\u00A0");
      expect(result.markdown).toContain("b");
    });
  });

  describe("entity rendering", () => {
    it("should render copy entity", () => {
      const node = { para: { copy: "" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("\u00A9");
    });

    it("should render ndash entity", () => {
      const node = { para: { ndash: "" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("\u2013");
    });

    it("should render Alpha entity", () => {
      const node = { para: { Alpha: "" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("\u0391");
    });

    it("should render le entity", () => {
      const node = { para: { le: "" } };
      const result = parseDescription(node);
      expect(result.markdown).toContain("\u2264");
    });
  });

  describe("ulink", () => {
    it("should render ulink with url and text", () => {
      // fast-xml-parser non-preserveOrder puts @_url on the same object as the ulink key
      const node = {
        para: {
          ulink: "click here",
          "@_url": "https://example.com",
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toBe("[click here](https://example.com)");
    });

    it("should render ulink with object text node", () => {
      const node = {
        para: {
          ulink: { "#text": "Example Site" },
          "@_url": "https://example.com",
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toBe("[Example Site](https://example.com)");
    });

    it("should fall back to url when ulink is not a string or object", () => {
      // When fast-xml-parser produces a non-string/non-object ulink (e.g. empty element)
      const node = {
        para: {
          ulink: true,
          "@_url": "https://example.com",
        },
      };
      const result = parseDescription(node);
      expect(result.markdown).toBe("[https://example.com](https://example.com)");
    });
  });

  describe("unknown elements", () => {
    it("should warn on unknown description elements", () => {
      const collector = createWarningCollector();
      const node = { para: { totallyunknownelement: "data" } };
      parseDescription(node, collector);
      expect(
        collector.getWarnings().some((w) => w.includes("Unknown description element: <totallyunknownelement>")),
      ).toBe(true);
    });
  });
});

describe("parseBriefDescription", () => {
  it("should return plain text from brief", () => {
    const result = parseBriefDescription({ para: "A brief description" });
    expect(result).toBe("A brief description");
  });

  it("should handle string input", () => {
    const result = parseBriefDescription("Simple string");
    expect(result).toBe("Simple string");
  });

  it("should handle null input", () => {
    const result = parseBriefDescription(null);
    expect(result).toBe("");
  });
});
