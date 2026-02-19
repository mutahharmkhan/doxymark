import { describe, it, expect } from "vitest";
import { parseTypeRef } from "../../src/parser/type-ref.js";

describe("parseTypeRef", () => {
  it("should handle a simple string type", () => {
    const result = parseTypeRef("void");
    expect(result.text).toBe("void");
    expect(result.refs).toHaveLength(0);
  });

  it("should handle undefined/null", () => {
    expect(parseTypeRef(undefined).text).toBe("");
    expect(parseTypeRef(null).text).toBe("");
  });

  it("should handle a number", () => {
    const result = parseTypeRef(42);
    expect(result.text).toBe("42");
  });

  it("should handle an object with only #text", () => {
    const result = parseTypeRef({ "#text": "int" });
    expect(result.text).toBe("int");
    expect(result.refs).toHaveLength(0);
  });

  it("should handle an object with a single ref", () => {
    const result = parseTypeRef({
      "#text": "const  *",
      ref: { "#text": "lv_obj_t", "@_refid": "structlv__obj__t" },
    });
    expect(result.text).toBe("const lv_obj_t *");
    expect(result.refs).toHaveLength(1);
    expect(result.refs[0].name).toBe("lv_obj_t");
    expect(result.refs[0].refid).toBe("structlv__obj__t");
  });

  it("should handle an object with multiple refs", () => {
    const result = parseTypeRef({
      "#text": "  *",
      ref: [
        { "#text": "lv_color_t", "@_refid": "structlv__color__t" },
        { "#text": "lv_opa_t", "@_refid": "lv__opa__t" },
      ],
    });
    expect(result.refs).toHaveLength(2);
    expect(result.refs[0].name).toBe("lv_color_t");
    expect(result.refs[1].name).toBe("lv_opa_t");
  });

  it("should handle an object with no #text but with ref", () => {
    const result = parseTypeRef({
      ref: { "#text": "lv_obj_t", "@_refid": "structlv__obj__t" },
    });
    expect(result.text).toBe("lv_obj_t");
    expect(result.refs).toHaveLength(1);
  });
});
