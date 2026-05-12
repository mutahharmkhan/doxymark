import { describe, it, expect } from "vitest";
import {
  filePathToPagePath,
  globToRegex,
  longestCommonDirPrefix,
  normalizeSlashes,
  pathPassesRootFilter,
  stripSourceRoot,
} from "../../src/parser/utils.js";

describe("filePathToPagePath", () => {
  it("replaces dots with underscores", () => {
    expect(filePathToPagePath("core/lv_obj.h")).toBe("core/lv_obj_h");
  });
});

describe("normalizeSlashes", () => {
  it("converts backslashes to forward slashes", () => {
    expect(normalizeSlashes("C:\\src\\lv_obj.h")).toBe("C:/src/lv_obj.h");
  });
  it("leaves forward slashes untouched", () => {
    expect(normalizeSlashes("/Users/foo/bar.h")).toBe("/Users/foo/bar.h");
  });
});

describe("stripSourceRoot", () => {
  it("strips the matching prefix when given a single unnamed root", () => {
    expect(
      stripSourceRoot("/Users/me/lvgl/src/core/lv_obj.h", [
        { name: "", root: "/Users/me/lvgl/src/" },
      ]),
    ).toBe("core/lv_obj.h");
  });
  it("adds trailing slash if missing", () => {
    expect(
      stripSourceRoot("/Users/me/lvgl/src/core/lv_obj.h", [
        { name: "", root: "/Users/me/lvgl/src" },
      ]),
    ).toBe("core/lv_obj.h");
  });
  it("returns the path unchanged when no roots are given", () => {
    expect(stripSourceRoot("/Users/me/lvgl/src/core/lv_obj.h", [])).toBe(
      "/Users/me/lvgl/src/core/lv_obj.h",
    );
  });
  it("returns the path unchanged when no root matches", () => {
    expect(
      stripSourceRoot("/other/path/lv_obj.h", [
        { name: "", root: "/Users/me/lvgl/src/" },
      ]),
    ).toBe("/other/path/lv_obj.h");
  });
  it("normalizes backslashes before matching", () => {
    expect(
      stripSourceRoot("C:\\src\\core\\lv_obj.h", [{ name: "", root: "C:/src/" }]),
    ).toBe("core/lv_obj.h");
  });
  it("prepends the root name when set", () => {
    expect(
      stripSourceRoot("/repo/lvgl/include/lvgl/widgets/lv_chart.h", [
        { name: "api", root: "/repo/lvgl/include/lvgl/" },
        { name: "api-private", root: "/repo/lvgl/src/" },
      ]),
    ).toBe("api/widgets/lv_chart.h");
  });
  it("picks the longest matching root when multiple match", () => {
    // "/repo/lvgl/include/lvgl/" sits under both candidates; the longer one wins.
    expect(
      stripSourceRoot("/repo/lvgl/include/lvgl/widgets/lv_chart.h", [
        { name: "outer", root: "/repo/lvgl/" },
        { name: "api", root: "/repo/lvgl/include/lvgl/" },
      ]),
    ).toBe("api/widgets/lv_chart.h");
  });
  it("routes private headers to their named root", () => {
    expect(
      stripSourceRoot("/repo/lvgl/src/widgets/chart/lv_chart_private.h", [
        { name: "api", root: "/repo/lvgl/include/lvgl/" },
        { name: "api-private", root: "/repo/lvgl/src/" },
      ]),
    ).toBe("api-private/widgets/chart/lv_chart_private.h");
  });
});

describe("longestCommonDirPrefix", () => {
  it("returns empty string for empty input", () => {
    expect(longestCommonDirPrefix([])).toBe("");
  });
  it("returns the parent directory for a single path", () => {
    expect(longestCommonDirPrefix(["/a/b/c/file.h"])).toBe("/a/b/c/");
  });
  it("computes LCP across multiple paths in the same dir", () => {
    expect(longestCommonDirPrefix(["/a/b/x.h", "/a/b/y.h"])).toBe("/a/b/");
  });
  it("computes LCP across mixed depths under a common root", () => {
    expect(
      longestCommonDirPrefix([
        "/Users/me/lvgl/src/core/lv_obj.h",
        "/Users/me/lvgl/src/misc/lv_anim.h",
        "/Users/me/lvgl/src/widgets/chart/lv_chart.h",
      ]),
    ).toBe("/Users/me/lvgl/src/");
  });
  it("handles the LVGL new layout (include/lvgl)", () => {
    expect(
      longestCommonDirPrefix([
        "/repo/lvgl/include/lvgl/core/lv_obj.h",
        "/repo/lvgl/include/lvgl/lvgl.h",
        "/repo/lvgl/include/lvgl/widgets/lv_chart.h",
      ]),
    ).toBe("/repo/lvgl/include/lvgl/");
  });
  it("normalizes backslashes", () => {
    expect(
      longestCommonDirPrefix(["C:\\src\\a\\x.h", "C:\\src\\b\\y.h"]),
    ).toBe("C:/src/");
  });
  it("returns empty when paths share no directory", () => {
    expect(longestCommonDirPrefix(["/a/x.h", "/b/y.h"])).toBe("/");
  });
});

describe("globToRegex", () => {
  it("matches a suffix glob", () => {
    expect(globToRegex("*_private.h").test("lv_chart_private.h")).toBe(true);
    expect(globToRegex("*_private.h").test("lv_chart.h")).toBe(false);
  });
  it("anchors to the full string", () => {
    expect(globToRegex("lv_*.h").test("lv_chart.h")).toBe(true);
    expect(globToRegex("lv_*.h").test("xlv_chart.h")).toBe(false);
  });
  it("escapes regex specials in the glob", () => {
    expect(globToRegex("v9.4_api.h").test("v9.4_api.h")).toBe(true);
    expect(globToRegex("v9.4_api.h").test("v9x4_api.h")).toBe(false);
  });
});

describe("pathPassesRootFilter", () => {
  const roots = [
    { name: "api", root: "/repo/lvgl/include/lvgl/" },
    { name: "api-private", root: "/repo/lvgl/src/", filter: "*_private.h" },
  ];

  it("keeps files under an unfiltered root", () => {
    expect(pathPassesRootFilter("/repo/lvgl/include/lvgl/widgets/lv_chart.h", roots)).toBe(true);
  });
  it("keeps files matching the filter", () => {
    expect(
      pathPassesRootFilter("/repo/lvgl/src/widgets/chart/lv_chart_private.h", roots),
    ).toBe(true);
  });
  it("drops files that don't match the filter", () => {
    // The 2-line `#warning` shim at src/widgets/chart/lv_chart.h
    expect(pathPassesRootFilter("/repo/lvgl/src/widgets/chart/lv_chart.h", roots)).toBe(false);
  });
  it("keeps files outside any configured root", () => {
    expect(pathPassesRootFilter("/somewhere/else/lv_other.h", roots)).toBe(true);
  });
  it("treats an empty roots array as no filtering", () => {
    expect(pathPassesRootFilter("/anything.h", [])).toBe(true);
  });
});
