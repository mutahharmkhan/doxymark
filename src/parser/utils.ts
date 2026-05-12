/**
 * Normalize a value to an array. If already an array, return as-is.
 * If undefined/null, return empty array. Otherwise, wrap in array.
 */
export function ensureArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Convert a file path like "core/lv_obj.h" to a page path like "core/lv_obj_h".
 */
export function filePathToPagePath(filePath: string): string {
  return filePath.replace(/\./g, "_");
}

/**
 * Normalize backslashes to forward slashes so LCP and prefix comparisons
 * behave consistently regardless of platform.
 */
export function normalizeSlashes(path: string): string {
  return path.replace(/\\/g, "/");
}

/**
 * Strip the auto-detected source root prefix from an absolute path emitted by
 * Doxygen's <location file="...">. When root is empty or the path doesn't sit
 * under it, the original path is returned unchanged.
 */
export function stripSourceRoot(path: string, root: string): string {
  if (!path) return path;
  const normalized = normalizeSlashes(path);
  if (!root) return normalized;
  const rootWithSlash = root.endsWith("/") ? root : root + "/";
  return normalized.startsWith(rootWithSlash)
    ? normalized.slice(rootWithSlash.length)
    : normalized;
}

/**
 * Compute the longest common directory prefix across the given absolute paths.
 * Returns a string ending in "/" (or "" if there is no useful prefix). A single
 * path collapses to its containing directory, matching the expected behavior
 * when only one file compound has a location.
 */
export function longestCommonDirPrefix(paths: string[]): string {
  const cleaned = paths
    .map(normalizeSlashes)
    .filter((p) => p.length > 0);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1) {
    const idx = cleaned[0].lastIndexOf("/");
    return idx >= 0 ? cleaned[0].slice(0, idx + 1) : "";
  }
  const split = cleaned.map((p) => p.split("/"));
  const minLen = Math.min(...split.map((s) => s.length));
  let common = 0;
  for (let i = 0; i < minLen; i++) {
    const seg = split[0][i];
    if (split.every((s) => s[i] === seg)) common++;
    else break;
  }
  // Drop the last segment if any path used it as a filename rather than a
  // directory — i.e., when the common prefix would consume the whole path.
  if (split.some((s) => s.length === common)) common = Math.max(0, common - 1);
  if (common === 0) return "";
  return split[0].slice(0, common).join("/") + "/";
}
