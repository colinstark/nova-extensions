/**
 * Pure format-on-save helpers (no Nova APIs).
 * Unit-tested from scripts/test-format-on-save.js.
 */

const SUPPORTED_SYNTAXES = ["elixir", "heex", "eex"];

const PREFERENCE_KEY = "elixir.format-on-save";

const WORKSPACE_INHERIT = "inherit";
const WORKSPACE_ENABLE = "enable";
const WORKSPACE_DISABLE = "disable";

const TIMEOUT_MS = 4000;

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
  const dirname = deps.dirname;
  const pathExists = deps.pathExists;

  if (!startDir) {
    return workspaceRoot || null;
  }

  const ancestors = [];
  let current = startDir;
  const root = workspaceRoot || null;

  while (current) {
    if (root && !isPathWithin(current, root)) {
      break;
    }
    ancestors.push(current);
    if (root && pathsEqual(current, root)) {
      break;
    }
    const parent = dirname(current);
    if (!parent || pathsEqual(parent, current)) {
      break;
    }
    // Without a workspace bound, still walk for markers but stop at FS root.
    current = parent;
  }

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

// --- Mix project detection / argv builders (tasks + commands) ---

const MIX_MARKER_GROUPS = [["mix.exs"]];
const FORMATTER_MARKER_GROUPS = [[".formatter.exs"], ["mix.exs"]];

const TOOL_PATH_PARTS = [
  "~/.local/bin",
  "~/.local/share/mise/shims",
  "~/.asdf/shims",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "~/Library/Application Support/Nova/Tools/bin",
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
];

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
  const from = startDir || workspaceRoot;
  const ancestors = [];
  let current = from;
  const bound = workspaceRoot || null;

  while (current) {
    if (bound && !isPathWithin(current, bound)) {
      break;
    }
    ancestors.push(current);
    if (bound && pathsEqual(current, bound)) {
      break;
    }
    const parent = deps.dirname(current);
    if (!parent || pathsEqual(parent, current)) {
      break;
    }
    current = parent;
  }

  for (let i = 0; i < ancestors.length; i++) {
    const candidate = deps.join(ancestors[i], ".formatter.exs");
    if (deps.pathExists(candidate)) {
      return candidate;
    }
  }
  return null;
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
 * Appends existingPath if provided.
 */
function buildToolPath(expandFn, existingPath) {
  const expand =
    typeof expandFn === "function"
      ? expandFn
      : function (p) {
          return p;
        };
  const parts = TOOL_PATH_PARTS.map(expand);
  if (existingPath && typeof existingPath === "string" && existingPath.length) {
    parts.push(existingPath);
  }
  return parts.join(":");
}

/** Issue-matcher identifiers declared in extension.json */
const MATCHERS_COMPILE = ["elixir-mix-compile"];
const MATCHERS_TEST = ["elixir-mix-test", "elixir-mix-compile"];

module.exports = {
  SUPPORTED_SYNTAXES,
  PREFERENCE_KEY,
  WORKSPACE_INHERIT,
  WORKSPACE_ENABLE,
  WORKSPACE_DISABLE,
  TIMEOUT_MS,
  MIX_MARKER_GROUPS,
  FORMATTER_MARKER_GROUPS,
  TOOL_PATH_PARTS,
  MATCHERS_COMPILE,
  MATCHERS_TEST,
  isFormatEnabled,
  isSupportedDocument,
  resolveProjectRoot,
  isPathWithin,
  pathsEqual,
  buildMixFormatArgs,
  shouldReplaceBuffer,
  resolveMixRoot,
  resolveFormatterPath,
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
