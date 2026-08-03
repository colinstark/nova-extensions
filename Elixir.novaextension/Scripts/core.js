/**
 * Pure format-on-save helpers (no Nova APIs).
 * Unit-tested from scripts/test-format-on-save.js.
 */

const SUPPORTED_SYNTAXES = ["elixir", "heex", "eex"];

const PREFERENCE_KEY = "elixir.format-on-save";

const WORKSPACE_INHERIT = "inherit";
const WORKSPACE_ENABLE = "enable";
const WORKSPACE_DISABLE = "disable";

/**
 * Format-on-save timeout. `mix format` boots the BEAM and, when
 * `.formatter.exs` declares `plugins:` or `import_deps:`, loads (and possibly
 * compiles) the project first. 4s was not enough for the first save after a
 * `deps.get` or `mix clean`.
 */
const TIMEOUT_MS = 15000;

function isFormatEnabled(workspaceValue, globalValue) {
  if (workspaceValue === WORKSPACE_ENABLE) {
    return true;
  }
  if (workspaceValue === WORKSPACE_DISABLE) {
    return false;
  }
  return globalValue === true;
}

function isSupportedDocument(document) {
  if (!document) {
    return false;
  }
  if (document.isRemote || document.isUntitled || !document.path) {
    return false;
  }
  return SUPPORTED_SYNTAXES.indexOf(document.syntax) !== -1;
}

/**
 * Walk upward from startDir within workspaceRoot.
 * Prefer the nearest directory containing any marker from the first group,
 * then the next group, and finally workspaceRoot (or startDir).
 *
 * markerGroups: e.g. [[".formatter.exs"], ["mix.exs"]]
 * deps: { join, dirname, pathExists }
 */
function resolveProjectRoot(startDir, workspaceRoot, markerGroups, deps) {
  const join = deps.join;
  const pathExists = deps.pathExists;

  if (!startDir) {
    return workspaceRoot || null;
  }

  const root = workspaceRoot || null;
  const ancestors = ancestorsOf(startDir, root, deps);

  for (let g = 0; g < markerGroups.length; g++) {
    const markers = markerGroups[g];
    for (let i = 0; i < ancestors.length; i++) {
      const dir = ancestors[i];
      for (let m = 0; m < markers.length; m++) {
        if (pathExists(join(dir, markers[m]))) {
          return dir;
        }
      }
    }
  }

  return root || startDir;
}

/**
 * startDir and each of its ancestors, nearest first, bounded by workspaceRoot
 * when one is given and by the filesystem root otherwise.
 */
function ancestorsOf(startDir, workspaceRoot, deps) {
  const ancestors = [];
  const root = workspaceRoot || null;
  let current = startDir;

  while (current) {
    if (root && !isPathWithin(current, root)) {
      break;
    }
    ancestors.push(current);
    if (root && pathsEqual(current, root)) {
      break;
    }
    const parent = deps.dirname(current);
    if (!parent || pathsEqual(parent, current)) {
      break;
    }
    current = parent;
  }

  return ancestors;
}

function isPathWithin(path, root) {
  if (!path || !root) {
    return false;
  }
  if (pathsEqual(path, root)) {
    return true;
  }
  const prefix = root.endsWith("/") ? root : root + "/";
  return path === root || path.startsWith(prefix);
}

function pathsEqual(a, b) {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  const normalize = (p) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
  return normalize(a) === normalize(b);
}

function buildMixFormatArgs(filePath) {
  return ["mix", "format", "-", "--stdin-filename", filePath];
}

function shouldReplaceBuffer(original, current, formatted) {
  if (formatted === null || formatted === undefined) {
    return false;
  }
  if (original !== current) {
    return false;
  }
  return formatted !== original;
}

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Narrow a whole-document rewrite to the region that actually changed, as
 * {start, end, text} in UTF-16 offsets against `original`.
 *
 * Replacing the entire buffer makes Nova rebuild every marker, produces a
 * single all-or-nothing undo entry, and drops the caret wherever the raw
 * offset happens to land after a reflow. A minimal edit lets Nova adjust
 * selections itself. Returns null when nothing changed.
 */
function computeReplacement(original, formatted) {
  if (formatted === null || formatted === undefined || formatted === original) {
    return null;
  }

  const limit = Math.min(original.length, formatted.length);

  let prefix = 0;
  while (prefix < limit && original.charCodeAt(prefix) === formatted.charCodeAt(prefix)) {
    prefix += 1;
  }
  // Never split a surrogate pair: back off to the start of the character.
  if (prefix > 0 && isHighSurrogate(original.charCodeAt(prefix - 1))) {
    prefix -= 1;
  }

  const maxSuffix = limit - prefix;
  let suffix = 0;
  while (
    suffix < maxSuffix &&
    original.charCodeAt(original.length - 1 - suffix) ===
      formatted.charCodeAt(formatted.length - 1 - suffix)
  ) {
    suffix += 1;
  }
  if (suffix > 0 && isLowSurrogate(original.charCodeAt(original.length - suffix))) {
    suffix -= 1;
  }

  return {
    start: prefix,
    end: original.length - suffix,
    text: formatted.slice(prefix, formatted.length - suffix),
  };
}

/**
 * Map a caret offset across a minimal replacement. Before the edit it is
 * unchanged; after it, shift by the length delta; inside it, clamp to the end
 * of the replaced region.
 */
function mapOffsetThroughReplacement(offset, replacement) {
  if (!replacement) {
    return offset;
  }
  if (offset <= replacement.start) {
    return offset;
  }
  const newEnd = replacement.start + replacement.text.length;
  if (offset >= replacement.end) {
    return offset + (newEnd - replacement.end);
  }
  return newEnd;
}

// --- Mix project detection / argv builders (tasks + commands) ---

const MIX_MARKER_GROUPS = [["mix.exs"]];

const TOOL_PATH_PARTS = [
  "~/.local/bin",
  "~/.local/share/mise/shims",
  "~/.asdf/shims",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "~/Library/Application Support/Nova/Tools/bin",
  "~/.mix/escripts",
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
];

/**
 * `mix format -` writes the formatted file to stdout, but Mix also writes its
 * own progress lines there ("==> dep", "Compiling 1 file (.ex)", "Generated
 * app") whenever it has to load or compile the project — which any
 * `.formatter.exs` with `plugins:` forces. Those lines would land in the user's
 * buffer. MIX_QUIET suppresses them; looksLikeMixNoise below is the backstop.
 */
const FORMAT_ENV_EXTRA = { MIX_QUIET: "1" };

const MIX_NOISE_LINE =
  /^(?:==> [\w.-]+|Compiling \d+ files? \(\.exs?\)|Generated [\w.-]+ app|Resolving Hex dependencies|Dependency resolution completed|\* Getting [\w.-]+)$/;

/**
 * True when formatter output opens with a Mix progress line that the original
 * buffer did not already start with. HEEx and EEx are markup, so such a line
 * can legitimately be file content — comparing against the original keeps us
 * from discarding a real format just because the file looks like Mix output.
 */
function looksLikeMixNoise(formatted, original) {
  if (!formatted) {
    return false;
  }
  const first = formatted.split("\n", 1)[0];
  if (!MIX_NOISE_LINE.test(first)) {
    return false;
  }
  const originalFirst = original ? original.split("\n", 1)[0] : "";
  return first !== originalFirst;
}

/**
 * Resolve nearest Mix project root (directory containing mix.exs).
 * Returns null when no mix.exs is found within the workspace bound.
 */
function resolveMixRoot(startDir, workspaceRoot, deps) {
  if (!startDir && !workspaceRoot) {
    return null;
  }
  const from = startDir || workspaceRoot;
  const root = resolveProjectRoot(from, workspaceRoot, MIX_MARKER_GROUPS, deps);
  if (!root) {
    return null;
  }
  if (deps.pathExists(deps.join(root, "mix.exs"))) {
    return root;
  }
  return null;
}

/**
 * Nearest .formatter.exs (or null).
 */
function resolveFormatterPath(startDir, workspaceRoot, deps) {
  if (!startDir && !workspaceRoot) {
    return null;
  }
  const ancestors = ancestorsOf(startDir || workspaceRoot, workspaceRoot, deps);

  for (let i = 0; i < ancestors.length; i++) {
    const candidate = deps.join(ancestors[i], ".formatter.exs");
    if (deps.pathExists(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Directory to run `mix format -` in.
 *
 * Prefer the nearest ancestor that is *both* a Mix project and carries its own
 * `.formatter.exs`, since that is the only place `import_deps:` and `plugins:`
 * can actually be resolved. Preferring the nearest `.formatter.exs` outright
 * used to pick a bare monorepo root — one holding a `.formatter.exs` but no
 * `mix.exs` — over the real project directly underneath it, where `mix format`
 * then fails with "import_deps is not supported outside of a Mix project".
 *
 * Umbrellas keep working: `apps/foo` carries both markers, so it still wins
 * over the umbrella root.
 */
function resolveFormatRoot(startDir, workspaceRoot, deps) {
  if (!startDir && !workspaceRoot) {
    return null;
  }
  const ancestors = ancestorsOf(startDir || workspaceRoot, workspaceRoot, deps);
  const has = (dir, marker) => deps.pathExists(deps.join(dir, marker));

  for (let i = 0; i < ancestors.length; i++) {
    if (has(ancestors[i], ".formatter.exs") && has(ancestors[i], "mix.exs")) {
      return ancestors[i];
    }
  }
  for (let i = 0; i < ancestors.length; i++) {
    if (has(ancestors[i], "mix.exs")) {
      return ancestors[i];
    }
  }
  // No Mix project at all: a lone .formatter.exs still configures `mix format`
  // as long as it does not reach for deps.
  for (let i = 0; i < ancestors.length; i++) {
    if (has(ancestors[i], ".formatter.exs")) {
      return ancestors[i];
    }
  }
  return workspaceRoot || startDir || null;
}

/**
 * Cheap Phoenix / Ecto capability flags. False negatives are fine.
 * deps: { join, pathExists, readText? }
 */
function detectMixCapabilities(mixRoot, deps) {
  const result = { phoenix: false, ecto: false };
  if (!mixRoot) {
    return result;
  }

  const mixExs = deps.join(mixRoot, "mix.exs");
  let text = "";
  if (typeof deps.readText === "function") {
    try {
      text = deps.readText(mixExs) || "";
    } catch (error) {
      text = "";
    }
  }

  if (
    /:phoenix\b/.test(text) ||
    deps.pathExists(deps.join(mixRoot, "deps", "phoenix"))
  ) {
    result.phoenix = true;
  }

  if (
    /:ecto(?:_sql)?\b/.test(text) ||
    deps.pathExists(deps.join(mixRoot, "deps", "ecto")) ||
    deps.pathExists(deps.join(mixRoot, "deps", "ecto_sql"))
  ) {
    result.ecto = true;
  }

  return result;
}

/**
 * Relative path under mix root when possible; otherwise absolute.
 */
function relativeToMixRoot(filePath, mixRoot) {
  if (!filePath || !mixRoot) {
    return filePath || null;
  }
  if (pathsEqual(filePath, mixRoot)) {
    return ".";
  }
  const prefix = mixRoot.endsWith("/") ? mixRoot : mixRoot + "/";
  if (filePath.startsWith(prefix)) {
    return filePath.slice(prefix.length);
  }
  return filePath;
}

/**
 * mix test path:line argument (1-based line). Path relative to mix root when possible.
 */
function buildMixTestTarget(filePath, line, mixRoot) {
  const rel = relativeToMixRoot(filePath, mixRoot);
  if (!rel) {
    return null;
  }
  if (line === null || line === undefined || line < 1) {
    return rel;
  }
  return rel + ":" + String(line);
}

function lineNumberAtOffset(text, offset) {
  if (!text || offset <= 0) {
    return 1;
  }
  const clamped = Math.min(offset, text.length);
  let line = 1;
  for (let i = 0; i < clamped; i++) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function buildMixCompileArgs() {
  return ["mix", "compile"];
}

function buildMixTestArgs(target) {
  if (target) {
    return ["mix", "test", target];
  }
  return ["mix", "test"];
}

function buildMixDepsGetArgs() {
  return ["mix", "deps.get"];
}

function buildMixFormatCheckArgs() {
  return ["mix", "format", "--check-formatted"];
}

function buildIexArgs() {
  return ["iex", "-S", "mix"];
}

function buildIexPhoenixArgs() {
  return ["iex", "-S", "mix", "phx.server"];
}

function buildPhxServerArgs() {
  return ["mix", "phx.server"];
}

function buildObserverArgs() {
  return ["elixir", "-S", "mix", "run", "--no-halt", "-e", ":observer.start()"];
}

function buildEctoCreateArgs() {
  return ["mix", "ecto.create"];
}

function buildEctoMigrateArgs() {
  return ["mix", "ecto.migrate"];
}

function buildEctoRollbackArgs() {
  return ["mix", "ecto.rollback"];
}

/**
 * Expand tool search PATH parts with expandFn (e.g. nova.path.expanduser).
 * Appends extraParts (tool-specific directories) and then existingPath.
 *
 * Everything that searches for an Elixir tool must build its PATH here.
 * Expert discovery used to keep a private list that omitted `~/.mix/escripts`,
 * so an escript-installed Expert was invisible to the readiness check even
 * though every `mix` this extension spawned would have found it.
 */
function buildToolPath(expandFn, existingPath, extraParts) {
  const expand =
    typeof expandFn === "function"
      ? expandFn
      : function (p) {
          return p;
        };
  const parts = TOOL_PATH_PARTS.concat(extraParts || []).map(expand);
  if (existingPath && typeof existingPath === "string" && existingPath.length) {
    parts.push(existingPath);
  }
  return parts.join(":");
}

/** Issue-matcher identifiers declared in extension.json */
const MATCHERS_COMPILE = ["elixir-mix-compile", "elixir-mix-error"];
const MATCHERS_TEST = [
  "elixir-mix-test",
  "elixir-mix-compile",
  "elixir-mix-error",
];

module.exports = {
  SUPPORTED_SYNTAXES,
  PREFERENCE_KEY,
  WORKSPACE_INHERIT,
  WORKSPACE_ENABLE,
  WORKSPACE_DISABLE,
  TIMEOUT_MS,
  MIX_MARKER_GROUPS,
  TOOL_PATH_PARTS,
  FORMAT_ENV_EXTRA,
  MATCHERS_COMPILE,
  MATCHERS_TEST,
  isFormatEnabled,
  isSupportedDocument,
  resolveProjectRoot,
  isPathWithin,
  pathsEqual,
  buildMixFormatArgs,
  shouldReplaceBuffer,
  looksLikeMixNoise,
  computeReplacement,
  mapOffsetThroughReplacement,
  resolveMixRoot,
  resolveFormatterPath,
  resolveFormatRoot,
  ancestorsOf,
  detectMixCapabilities,
  relativeToMixRoot,
  buildMixTestTarget,
  lineNumberAtOffset,
  buildMixCompileArgs,
  buildMixTestArgs,
  buildMixDepsGetArgs,
  buildMixFormatCheckArgs,
  buildIexArgs,
  buildIexPhoenixArgs,
  buildPhxServerArgs,
  buildObserverArgs,
  buildEctoCreateArgs,
  buildEctoMigrateArgs,
  buildEctoRollbackArgs,
  buildToolPath,
};
