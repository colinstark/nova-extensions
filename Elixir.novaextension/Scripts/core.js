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

module.exports = {
  SUPPORTED_SYNTAXES,
  PREFERENCE_KEY,
  WORKSPACE_INHERIT,
  WORKSPACE_ENABLE,
  WORKSPACE_DISABLE,
  TIMEOUT_MS,
  isFormatEnabled,
  isSupportedDocument,
  resolveProjectRoot,
  isPathWithin,
  pathsEqual,
  buildMixFormatArgs,
  shouldReplaceBuffer,
};
