/**
 * Pure format-on-save helpers (no Nova APIs).
 * Unit-tested from scripts/test-format-on-save.js.
 */

const SUPPORTED_SYNTAXES = ["go"];

const PREFERENCE_KEY = "go.format-on-save";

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
 * markerGroups: e.g. [["go.mod"]]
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
  const normalize = (p) =>
    p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
  return normalize(a) === normalize(b);
}

/** gofmt ships with the Go toolchain; resolve via PATH, no extra install. */
function buildGofmtArgs() {
  return ["gofmt"];
}

// --- Module detection / argv builders (tasks + commands) ---

/**
 * The module root is what every Go tool here needs as its cwd, including
 * gofmt's. Format-on-save used to keep a private copy of this literal.
 */
const MODULE_MARKER_GROUPS = [["go.mod"]];

/**
 * Resolve the nearest Go module root (directory containing go.mod).
 * Returns null when no go.mod is found within the workspace bound.
 */
function resolveModuleRoot(startDir, workspaceRoot, deps) {
  if (!startDir && !workspaceRoot) {
    return null;
  }
  const from = startDir || workspaceRoot;
  const root = resolveProjectRoot(from, workspaceRoot, MODULE_MARKER_GROUPS, deps);
  if (root && deps.pathExists(deps.join(root, "go.mod"))) {
    return root;
  }
  return null;
}

/** Nearest go.mod file path, or null. */
function resolveModFilePath(startDir, workspaceRoot, deps) {
  const root = resolveModuleRoot(startDir, workspaceRoot, deps);
  return root ? deps.join(root, "go.mod") : null;
}

/**
 * Test/benchmark/fuzz function enclosing or preceding `offset`.
 *
 * Go's convention is that the name is the whole selector: `go test -run` takes
 * a regular expression, so the name is anchored to avoid `TestFoo` also
 * running `TestFooBar`. Returns { name, kind } or null.
 *
 * The suffix after the prefix must not start with a lowercase letter — that is
 * `go test`'s own rule, and without it an ordinary helper such as
 * `TestingHelper` was picked up and handed to -run as if it were a test.
 * TestMain is excluded too: it is the suite entry point, so `-run ^TestMain$`
 * quietly runs everything instead of one test.
 */
function testFunctionAtOffset(text, offset) {
  if (!text) {
    return null;
  }
  const pattern =
    /^func\s+((Test|Benchmark|Fuzz|Example)(?:[A-Z_0-9][A-Za-z0-9_]*)?)\s*\(/gm;
  let match;
  let found = null;
  const limit = Math.max(0, Math.min(offset, text.length));
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > limit) {
      break;
    }
    if (match[1] === "TestMain") {
      continue;
    }
    found = { name: match[1], kind: match[2].toLowerCase() };
  }
  return found;
}

/** Anchored -run/-bench pattern for a single Go test function. */
function buildTestRunPattern(name) {
  return "^" + name + "$";
}

/**
 * `go test` is given -fullpath so failures carry absolute file paths.
 *
 * Without it, `go test ./...` reports a subpackage failure as a bare
 * `sub_test.go:7`, relative to the package rather than the cwd, and the issue
 * matcher resolves it against the module root — the wrong file, or none.
 *
 * Requires Go 1.21 or newer; older toolchains reject the whole command with
 * "flag provided but not defined: -fullpath". That floor is documented in the
 * bundle README rather than probed for, because `go version` is an async call
 * and task actions must be built synchronously.
 */
function buildGoTestArgs(target) {
  const args = ["go", "test", "-fullpath"];
  args.push(target || "./...");
  return args;
}

/**
 * Args for a single Test / Benchmark / Fuzz / Example function.
 *
 * Fuzz targets use `-fuzz` (not just `-run`): `-run ^FuzzX$` only exercises
 * the seed corpus once and never starts the fuzzer. Palette commands have no
 * stop button, so fuzzing is capped with `-fuzztime` rather than left to run
 * until cancelled.
 */
function buildGoTestRunArgs(name, target) {
  const pattern = buildTestRunPattern(name);
  const pkg = target || ".";

  if (name && name.indexOf("Benchmark") === 0) {
    // A benchmark still needs -run to suppress the ordinary tests.
    return ["go", "test", "-fullpath", "-bench", pattern, "-run", "^$", pkg];
  }

  if (name && name.indexOf("Fuzz") === 0) {
    return [
      "go",
      "test",
      "-fullpath",
      "-fuzz",
      pattern,
      "-fuzztime",
      "10s",
      pkg,
    ];
  }

  return ["go", "test", "-fullpath", "-run", pattern, pkg];
}

function buildGoBuildArgs() {
  return ["go", "build", "./..."];
}

function buildGoRunArgs(pattern) {
  return ["go", "run", pattern || "."];
}

/** Directories never worth scanning for a main package. */
const SKIPPED_DIRS = new Set([
  "vendor",
  "testdata",
  "node_modules",
  ".git",
  ".build",
  "dist",
]);

const MAIN_SCAN_MAX_DEPTH = 4;

/**
 * Directories under moduleRoot that declare `package main`, as `go run`
 * patterns ("." or "./cmd/app").
 *
 * Go's own `go list` would be authoritative, but task actions must be built
 * synchronously, so this reads one non-test .go file per directory — a
 * directory holds exactly one package, so the first file settles it.
 *
 * deps: { join, listdir, isDirectory, readText }
 */
function findMainPackages(moduleRoot, deps, maxDepth) {
  if (!moduleRoot) {
    return [];
  }
  const limit = typeof maxDepth === "number" ? maxDepth : MAIN_SCAN_MAX_DEPTH;
  const found = [];

  const walk = (dir, relative, depth) => {
    let entries;
    try {
      entries = deps.listdir(dir);
    } catch (error) {
      return;
    }

    let goFile = null;
    const subdirs = [];
    for (const entry of entries) {
      const full = deps.join(dir, entry);
      let isDir = false;
      try {
        isDir = deps.isDirectory(full);
      } catch (error) {
        isDir = false;
      }
      if (isDir) {
        if (
          !SKIPPED_DIRS.has(entry) &&
          entry.charAt(0) !== "." &&
          entry.charAt(0) !== "_"
        ) {
          subdirs.push({ entry, full });
        }
        continue;
      }
      if (
        !goFile &&
        entry.length > 3 &&
        entry.slice(-3) === ".go" &&
        entry.slice(-8) !== "_test.go"
      ) {
        goFile = full;
      }
    }

    if (goFile) {
      let text = "";
      try {
        text = deps.readText(goFile) || "";
      } catch (error) {
        text = "";
      }
      if (/^package\s+main\s*(?:\/\/.*)?$/m.test(text)) {
        found.push(relative === "" ? "." : "./" + relative);
      }
    }

    if (depth >= limit) {
      return;
    }
    for (const sub of subdirs) {
      walk(sub.full, relative === "" ? sub.entry : relative + "/" + sub.entry, depth + 1);
    }
  };

  walk(moduleRoot, "", 0);
  found.sort();
  return found;
}

/**
 * Which package `go run` should target, or null when it cannot be decided.
 *
 * `go run .` only works when the module root itself is package main. The
 * common layout puts the binary in cmd/<name>, where `go run .` fails outright
 * with "no Go files in <root>" — so prefer the package containing the active
 * file, then a lone main package, and otherwise offer no Run action at all
 * rather than a command that is guaranteed to fail.
 */
function resolveRunTarget(moduleRoot, activeDir, deps, maxDepth) {
  return selectRunTarget(
    findMainPackages(moduleRoot, deps, maxDepth),
    moduleRoot,
    activeDir,
    deps
  );
}

/**
 * Choose among already-scanned main packages.
 *
 * Split out from resolveRunTarget because the two halves age at completely
 * different rates: the scan is filesystem I/O whose answer changes only when
 * packages are added or removed, while the choice depends on the active
 * editor and must never be stale. Callers that cache should cache `mains` and
 * re-run this on every resolve.
 */
function selectRunTarget(mains, moduleRoot, activeDir, deps) {
  if (!mains || mains.length === 0) {
    return null;
  }
  if (activeDir) {
    const active = patternForDir(activeDir, moduleRoot);
    if (mains.indexOf(active) !== -1) {
      return active;
    }
  }
  if (mains.length === 1) {
    return mains[0];
  }
  // Several binaries and no active file inside one: "." only if it is a main.
  if (mains.indexOf(".") !== -1) {
    return ".";
  }
  return null;
}

function buildGoVetArgs() {
  return ["go", "vet", "./..."];
}

function buildGoModTidyArgs() {
  return ["go", "mod", "tidy"];
}

function buildGoModDownloadArgs() {
  return ["go", "mod", "download"];
}

function buildGoGenerateArgs() {
  return ["go", "generate", "./..."];
}

/**
 * A directory, relative to the module root, as a `./`-prefixed package pattern
 * that `go test` and `go run` accept. Falls back to "." at the module root.
 */
function patternForDir(dir, moduleRoot) {
  if (!dir || !moduleRoot) {
    return ".";
  }
  if (pathsEqual(dir, moduleRoot)) {
    return ".";
  }
  const prefix = moduleRoot.endsWith("/") ? moduleRoot : moduleRoot + "/";
  if (dir.startsWith(prefix)) {
    return "./" + dir.slice(prefix.length);
  }
  return ".";
}

/**
 * Package pattern for the directory containing `filePath`.
 */
function packagePatternFor(filePath, moduleRoot, dirname) {
  if (!filePath || !moduleRoot) {
    return ".";
  }
  return patternForDir(dirname(filePath), moduleRoot);
}

/**
 * Split `go env GOBIN GOPATH` output into its two values.
 *
 * `go env` answers positionally, one line per requested variable, and prints an
 * *empty* line for an unset variable — GOBIN is unset by default. Discarding
 * blank lines therefore shifts GOPATH into GOBIN's slot, which is how this
 * previously ended up probing `$GOPATH/gopls` (never a real location) while
 * never probing `$GOPATH/bin/gopls` (the actual default install target).
 * Either value may be absent; only their position is meaningful.
 */
function parseGoEnvPaths(stdout) {
  const lines = String(stdout === null || stdout === undefined ? "" : stdout)
    .split("\n")
    .map((line) => line.trim());
  return {
    gobin: lines[0] || null,
    gopath: lines[1] || null,
  };
}

/** Issue-matcher identifiers declared in extension.json */
const MATCHERS_BUILD = ["go-compile"];
const MATCHERS_TEST = ["go-test", "go-compile"];

function shouldReplaceBuffer(original, current, formatted) {
  if (formatted === null || formatted === undefined) {
    return false;
  }
  if (original !== current) {
    return false;
  }
  return formatted !== original;
}

/**
 * Directories searched for `gofmt`.
 *
 * Nova is a GUI app, so a spawned process inherits `/usr/bin:/bin:/usr/sbin:
 * /sbin` unless the launchd PATH has been extended — and no Go toolchain
 * installs there. `/usr/local/go/bin` covers the official package installer,
 * the mise/asdf shims cover version managers, and `~/go/bin` covers GOPATH.
 */
const TOOL_PATH_PARTS = [
  "~/.local/bin",
  "~/.local/share/mise/shims",
  "~/.asdf/shims",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/usr/local/go/bin",
  "~/go/bin",
  "~/Library/Application Support/Nova/Tools/bin",
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
];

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

module.exports = {
  SUPPORTED_SYNTAXES,
  PREFERENCE_KEY,
  WORKSPACE_INHERIT,
  WORKSPACE_ENABLE,
  WORKSPACE_DISABLE,
  TIMEOUT_MS,
  TOOL_PATH_PARTS,
  MODULE_MARKER_GROUPS,
  MATCHERS_BUILD,
  MATCHERS_TEST,
  isFormatEnabled,
  isSupportedDocument,
  resolveProjectRoot,
  isPathWithin,
  pathsEqual,
  buildGofmtArgs,
  buildToolPath,
  shouldReplaceBuffer,
  computeReplacement,
  mapOffsetThroughReplacement,
  resolveModuleRoot,
  resolveModFilePath,
  testFunctionAtOffset,
  buildTestRunPattern,
  buildGoTestArgs,
  buildGoTestRunArgs,
  buildGoBuildArgs,
  buildGoRunArgs,
  findMainPackages,
  resolveRunTarget,
  selectRunTarget,
  buildGoVetArgs,
  buildGoModTidyArgs,
  buildGoModDownloadArgs,
  buildGoGenerateArgs,
  packagePatternFor,
  patternForDir,
  parseGoEnvPaths,
};
