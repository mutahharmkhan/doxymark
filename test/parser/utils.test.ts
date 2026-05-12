import { describe, it, expect } from "vitest";
import {
  filePathToPagePath,
  longestCommonDirPrefix,
  normalizeSlashes,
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
  it("strips the matching prefix", () => {
    expect(stripSourceRoot("/Users/me/lvgl/src/core/lv_obj.h", "/Users/me/lvgl/src/")).toBe(
      "core/lv_obj.h",
    );
  });
  it("adds trailing slash if missing", () => {
    expect(stripSourceRoot("/Users/me/lvgl/src/core/lv_obj.h", "/Users/me/lvgl/src")).toBe(
      "core/lv_obj.h",
    );
  });
  it("returns the path unchanged when root is empty", () => {
    expect(stripSourceRoot("/Users/me/lvgl/src/core/lv_obj.h", "")).toBe(
      "/Users/me/lvgl/src/core/lv_obj.h",
    );
  });
  it("returns the path unchanged when prefix doesn't match", () => {
    expect(stripSourceRoot("/other/path/lv_obj.h", "/Users/me/lvgl/src/")).toBe(
      "/other/path/lv_obj.h",
    );
  });
  it("normalizes backslashes before matching", () => {
    expect(stripSourceRoot("C:\\src\\core\\lv_obj.h", "C:/src/")).toBe("core/lv_obj.h");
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
