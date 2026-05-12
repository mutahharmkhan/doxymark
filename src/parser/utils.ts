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
 * A named source root. When a path is matched against this root, the matching
 * prefix is stripped and `name` is prepended (separated by "/") so different
 * INPUT trees (e.g. "api" vs "api-private") end up under distinct top-level
 * sections in the output. An empty `name` strips without prepending — used by
 * auto-detect when only one root is involved.
 *
 * `filter`, when set, is a basename glob (e.g. "*_private.h") that limits
 * which files from this root are kept. Compounds whose basename doesn't match
 * are dropped entirely. This is how the LVGL src/ tree can be scanned for
 * `*_private.h` headers without dragging in the legacy `#warning` shim stubs
 * that share filenames with publics.
 */
export interface SourceRoot {
  name: string;
  root: string;
  filter?: string;
}

/**
 * Translate a basename glob (supports `*`, `?`) into an anchored RegExp. Other
 * characters are escaped so the glob behaves like a shell-style match against
 * a single basename — no path separators.
 */
export function globToRegex(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}

/**
 * Decide whether a Doxygen-emitted absolute path should be carried into the
 * output. Compounds that don't sit under any configured root are always kept
 * (auto-detect / unfiltered roots see everything). Compounds that DO sit under
 * a root with a `filter` are kept only when their basename matches.
 */
export function pathPassesRootFilter(path: string, roots: SourceRoot[]): boolean {
  if (!path || !roots || roots.length === 0) return true;
  const normalized = normalizeSlashes(path);

  let best: SourceRoot | undefined;
  let bestLen = -1;
  for (const r of roots) {
    const rootWithSlash = normalizeRoot(r.root);
    if (!rootWithSlash) continue;
    if (normalized.startsWith(rootWithSlash) && rootWithSlash.length > bestLen) {
      best = r;
      bestLen = rootWithSlash.length;
    }
  }
  if (!best || !best.filter) return true;

  const basename = normalized.slice(normalized.lastIndexOf("/") + 1);
  return globToRegex(best.filter).test(basename);
}

function normalizeRoot(root: string): string {
  if (!root) return "";
  const normalized = normalizeSlashes(root);
  return normalized.endsWith("/") ? normalized : normalized + "/";
}

/**
 * Strip the matching source root from an absolute path emitted by Doxygen's
 * <location file="...">. With multiple roots, the longest matching one wins —
 * so finer-grained mappings (e.g. "include/lvgl") beat coarser ones ("include").
 * When no root matches, the path is returned unchanged.
 */
export function stripSourceRoot(path: string, roots: SourceRoot[]): string {
  if (!path) return path;
  const normalized = normalizeSlashes(path);
  if (!roots || roots.length === 0) return normalized;

  let best: SourceRoot | undefined;
  let bestLen = -1;
  for (const r of roots) {
    const rootWithSlash = normalizeRoot(r.root);
    if (!rootWithSlash) continue;
    if (normalized.startsWith(rootWithSlash) && rootWithSlash.length > bestLen) {
      best = r;
      bestLen = rootWithSlash.length;
    }
  }
  if (!best) return normalized;

  const rootWithSlash = normalizeRoot(best.root);
  const remainder = normalized.slice(rootWithSlash.length);
  return best.name ? `${best.name}/${remainder}` : remainder;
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
