#!/usr/bin/env node
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");

const elixirCore = require(
  path.join(ROOT, "Elixir.novaextension/Scripts/core.js")
);
const goCore = require(path.join(ROOT, "Go.novaextension/Scripts/core.js"));

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    console.error(error && error.stack ? error.stack : error);
    process.exitCode = 1;
  }
}

function posixDeps(existing) {
  const set = new Set(existing);
  return {
    join: path.posix.join,
    dirname: path.posix.dirname,
    pathExists: (candidate) => set.has(candidate),
  };
}

// --- Preference precedence ---

test("elixir: global false, workspace inherit => disabled", () => {
  assert.strictEqual(
    elixirCore.isFormatEnabled(elixirCore.WORKSPACE_INHERIT, false),
    false
  );
  assert.strictEqual(elixirCore.isFormatEnabled(null, false), false);
  assert.strictEqual(elixirCore.isFormatEnabled(undefined, false), false);
});

test("elixir: global true, workspace inherit => enabled", () => {
  assert.strictEqual(
    elixirCore.isFormatEnabled(elixirCore.WORKSPACE_INHERIT, true),
    true
  );
});

test("elixir: workspace enable overrides global false", () => {
  assert.strictEqual(
    elixirCore.isFormatEnabled(elixirCore.WORKSPACE_ENABLE, false),
    true
  );
});

test("elixir: workspace disable overrides global true", () => {
  assert.strictEqual(
    elixirCore.isFormatEnabled(elixirCore.WORKSPACE_DISABLE, true),
    false
  );
});

test("go: same preference precedence", () => {
  assert.strictEqual(goCore.isFormatEnabled("inherit", false), false);
  assert.strictEqual(goCore.isFormatEnabled("inherit", true), true);
  assert.strictEqual(goCore.isFormatEnabled("enable", false), true);
  assert.strictEqual(goCore.isFormatEnabled("disable", true), false);
});

// --- Supported documents / syntaxes ---

test("elixir: supports local elixir/heex/eex only", () => {
  for (const syntax of ["elixir", "heex", "eex"]) {
    assert.strictEqual(
      elixirCore.isSupportedDocument({
        syntax,
        path: `/project/file.${syntax === "elixir" ? "ex" : syntax}`,
        isRemote: false,
        isUntitled: false,
      }),
      true
    );
  }
  assert.strictEqual(
    elixirCore.isSupportedDocument({
      syntax: "elixir",
      path: "/project/a.ex",
      isRemote: true,
      isUntitled: false,
    }),
    false
  );
  assert.strictEqual(
    elixirCore.isSupportedDocument({
      syntax: "elixir",
      path: null,
      isRemote: false,
      isUntitled: true,
    }),
    false
  );
  assert.strictEqual(
    elixirCore.isSupportedDocument({
      syntax: "javascript",
      path: "/project/a.js",
      isRemote: false,
      isUntitled: false,
    }),
    false
  );
});

test("go: supports local go only", () => {
  assert.strictEqual(
    goCore.isSupportedDocument({
      syntax: "go",
      path: "/project/main.go",
      isRemote: false,
      isUntitled: false,
    }),
    true
  );
  assert.strictEqual(
    goCore.isSupportedDocument({
      syntax: "go-mod",
      path: "/project/go.mod",
      isRemote: false,
      isUntitled: false,
    }),
    false
  );
  assert.strictEqual(
    goCore.isSupportedDocument({
      syntax: "go",
      path: "/project/main.go",
      isRemote: true,
      isUntitled: false,
    }),
    false
  );
});

// --- Project root resolution ---

test("elixir: prefers nearest .formatter.exs over mix.exs", () => {
  const root = "/workspace";
  const nested = "/workspace/apps/web/lib";
  const deps = posixDeps([
    "/workspace/mix.exs",
    "/workspace/.formatter.exs",
    "/workspace/apps/web/mix.exs",
    "/workspace/apps/web/.formatter.exs",
  ]);
  assert.strictEqual(
    elixirCore.resolveProjectRoot(nested, root, [[".formatter.exs"], ["mix.exs"]], deps),
    "/workspace/apps/web"
  );
});

test("elixir: falls back to nearest mix.exs", () => {
  const root = "/workspace";
  const nested = "/workspace/apps/web/lib";
  const deps = posixDeps([
    "/workspace/mix.exs",
    "/workspace/apps/web/mix.exs",
  ]);
  assert.strictEqual(
    elixirCore.resolveProjectRoot(nested, root, [[".formatter.exs"], ["mix.exs"]], deps),
    "/workspace/apps/web"
  );
});

test("elixir: falls back to workspace root", () => {
  const root = "/workspace";
  const nested = "/workspace/lib";
  const deps = posixDeps([]);
  assert.strictEqual(
    elixirCore.resolveProjectRoot(nested, root, [[".formatter.exs"], ["mix.exs"]], deps),
    "/workspace"
  );
});

test("elixir: does not walk above workspace root", () => {
  const root = "/workspace";
  const nested = "/workspace/lib";
  const deps = posixDeps(["/mix.exs", "/.formatter.exs"]);
  assert.strictEqual(
    elixirCore.resolveProjectRoot(nested, root, [[".formatter.exs"], ["mix.exs"]], deps),
    "/workspace"
  );
});

test("go: nearest go.mod within workspace", () => {
  const root = "/workspace";
  const nested = "/workspace/cmd/demo";
  const deps = posixDeps([
    "/workspace/go.mod",
    "/workspace/cmd/demo/go.mod",
  ]);
  assert.strictEqual(
    goCore.resolveProjectRoot(nested, root, [["go.mod"]], deps),
    "/workspace/cmd/demo"
  );
});

test("go: falls back to workspace root", () => {
  const deps = posixDeps([]);
  assert.strictEqual(
    goCore.resolveProjectRoot("/workspace/cmd", "/workspace", [["go.mod"]], deps),
    "/workspace"
  );
});

// --- Argument construction safety ---

test("elixir: mix args pass path as discrete argv (spaces/punctuation)", () => {
  const tricky =
    "/Users/me/My Project/apps/web/lib/foo's bar (1).ex";
  const args = elixirCore.buildMixFormatArgs(tricky);
  assert.deepStrictEqual(args, [
    "mix",
    "format",
    "-",
    "--stdin-filename",
    tricky,
  ]);
  assert.strictEqual(args.length, 5);
  assert.ok(!args.some((part) => part.includes("mix format")));
});

test("go: gofmt args are fixed (no path interpolation)", () => {
  assert.deepStrictEqual(goCore.buildGofmtArgs(), ["gofmt"]);
});

// --- Buffer replacement policy ---

test("shouldReplaceBuffer: success with changed output", () => {
  assert.strictEqual(
    elixirCore.shouldReplaceBuffer("a", "a", "b"),
    true
  );
});

test("shouldReplaceBuffer: unchanged output", () => {
  assert.strictEqual(
    elixirCore.shouldReplaceBuffer("a", "a", "a"),
    false
  );
});

test("shouldReplaceBuffer: stale buffer discarded", () => {
  assert.strictEqual(
    elixirCore.shouldReplaceBuffer("a", "edited", "b"),
    false
  );
});

test("shouldReplaceBuffer: null/undefined output discarded", () => {
  assert.strictEqual(elixirCore.shouldReplaceBuffer("a", "a", null), false);
  assert.strictEqual(goCore.shouldReplaceBuffer("a", "a", undefined), false);
});

// --- Mix detection / argv builders (tasks + commands) ---

function mixDeps(existing, texts) {
  const set = new Set(existing);
  const files = texts || {};
  return {
    join: path.posix.join,
    dirname: path.posix.dirname,
    pathExists: (candidate) => set.has(candidate),
    readText: (candidate) => files[candidate] || "",
  };
}

test("elixir: resolveMixRoot finds nearest mix.exs", () => {
  const deps = mixDeps([
    "/workspace/mix.exs",
    "/workspace/apps/web/mix.exs",
  ]);
  assert.strictEqual(
    elixirCore.resolveMixRoot("/workspace/apps/web/lib", "/workspace", deps),
    "/workspace/apps/web"
  );
  assert.strictEqual(
    elixirCore.resolveMixRoot("/workspace/lib", "/workspace", deps),
    "/workspace"
  );
});

test("elixir: resolveMixRoot returns null without mix.exs", () => {
  const deps = mixDeps([]);
  assert.strictEqual(
    elixirCore.resolveMixRoot("/workspace/lib", "/workspace", deps),
    null
  );
});

test("elixir: detectMixCapabilities via mix.exs text", () => {
  const deps = mixDeps(["/app/mix.exs"], {
    "/app/mix.exs":
      'defp deps do [{:phoenix, "~> 1.7"}, {:ecto_sql, "~> 3.0"}] end',
  });
  const caps = elixirCore.detectMixCapabilities("/app", deps);
  assert.strictEqual(caps.phoenix, true);
  assert.strictEqual(caps.ecto, true);
});

test("elixir: detectMixCapabilities via deps folders", () => {
  const deps = mixDeps([
    "/app/mix.exs",
    "/app/deps/phoenix",
    "/app/deps/ecto",
  ]);
  const caps = elixirCore.detectMixCapabilities("/app", deps);
  assert.strictEqual(caps.phoenix, true);
  assert.strictEqual(caps.ecto, true);
});

test("elixir: detectMixCapabilities plain Mix app", () => {
  const deps = mixDeps(["/app/mix.exs"], {
    "/app/mix.exs": "def project, do: [app: :plain]",
  });
  const caps = elixirCore.detectMixCapabilities("/app", deps);
  assert.strictEqual(caps.phoenix, false);
  assert.strictEqual(caps.ecto, false);
});

test("elixir: buildMixTestTarget relative path:line", () => {
  assert.strictEqual(
    elixirCore.buildMixTestTarget(
      "/app/test/foo_test.exs",
      42,
      "/app"
    ),
    "test/foo_test.exs:42"
  );
  assert.strictEqual(
    elixirCore.buildMixTestTarget("/app/test/foo_test.exs", null, "/app"),
    "test/foo_test.exs"
  );
});

test("elixir: buildMixTestTarget preserves spaces as single argv element", () => {
  const target = elixirCore.buildMixTestTarget(
    "/app/test/my test.exs",
    3,
    "/app"
  );
  assert.strictEqual(target, "test/my test.exs:3");
  const args = elixirCore.buildMixTestArgs(target);
  assert.deepStrictEqual(args, ["mix", "test", "test/my test.exs:3"]);
});

test("elixir: lineNumberAtOffset is 1-based", () => {
  const text = "a\nb\nc\n";
  assert.strictEqual(elixirCore.lineNumberAtOffset(text, 0), 1);
  assert.strictEqual(elixirCore.lineNumberAtOffset(text, 2), 2);
  assert.strictEqual(elixirCore.lineNumberAtOffset(text, 4), 3);
});

test("elixir: argv builders are discrete env args", () => {
  assert.deepStrictEqual(elixirCore.buildMixCompileArgs(), ["mix", "compile"]);
  assert.deepStrictEqual(elixirCore.buildIexArgs(), ["iex", "-S", "mix"]);
  assert.deepStrictEqual(elixirCore.buildIexPhoenixArgs(), [
    "iex",
    "-S",
    "mix",
    "phx.server",
  ]);
  assert.deepStrictEqual(elixirCore.buildObserverArgs(), [
    "elixir",
    "-S",
    "mix",
    "run",
    "--no-halt",
    "-e",
    ":observer.start()",
  ]);
  assert.deepStrictEqual(elixirCore.buildMixFormatCheckArgs(), [
    "mix",
    "format",
    "--check-formatted",
  ]);
});

test("elixir: resolveFormatterPath finds nearest .formatter.exs", () => {
  const deps = mixDeps([
    "/workspace/.formatter.exs",
    "/workspace/apps/web/.formatter.exs",
  ]);
  assert.strictEqual(
    elixirCore.resolveFormatterPath(
      "/workspace/apps/web/lib",
      "/workspace",
      deps
    ),
    "/workspace/apps/web/.formatter.exs"
  );
});

test("elixir: buildToolPath expands and joins", () => {
  const pathStr = elixirCore.buildToolPath(
    (p) => p.replace(/^~/, "/Users/me"),
    "/custom/bin"
  );
  assert.ok(pathStr.includes("/Users/me/.local/bin"));
  assert.ok(pathStr.includes("/Users/me/.local/share/mise/shims"));
  assert.ok(pathStr.endsWith("/custom/bin") || pathStr.includes("/custom/bin"));
});

test("elixir: buildToolPath appends tool-specific extras before the inherited PATH", () => {
  const pathStr = elixirCore.buildToolPath(
    (p) => p.replace(/^~/, "/Users/me"),
    "/inherited/bin",
    ["~/Library/Application Support/Nova/Tools/packages/expert/bin"]
  );
  const parts = pathStr.split(":");
  const extra = parts.indexOf(
    "/Users/me/Library/Application Support/Nova/Tools/packages/expert/bin"
  );
  assert.ok(extra !== -1, "extra part is present");
  assert.strictEqual(parts[parts.length - 1], "/inherited/bin");

  // Expert discovery must inherit every general tool location, not keep a
  // private list. `~/.mix/escripts` is where `mix escript.install` puts Expert,
  // and the private list used to omit it, reporting a working install missing.
  assert.ok(parts.includes("/Users/me/.mix/escripts"));
});

test("elixir: format root prefers a directory that is both Mix project and formatter root", () => {
  // Umbrella: apps/web carries both markers and must win over the root.
  const deps = posixDeps([
    "/workspace/mix.exs",
    "/workspace/.formatter.exs",
    "/workspace/apps/web/mix.exs",
    "/workspace/apps/web/.formatter.exs",
  ]);
  assert.strictEqual(
    elixirCore.resolveFormatRoot("/workspace/apps/web/lib", "/workspace", deps),
    "/workspace/apps/web"
  );
});

test("elixir: format root skips a .formatter.exs that is not a Mix project", () => {
  // A monorepo root holding a .formatter.exs but no mix.exs. Running there
  // fails with "import_deps is not supported outside of a Mix project", so the
  // real project underneath has to win.
  const deps = posixDeps([
    "/workspace/.formatter.exs",
    "/workspace/apps/web/mix.exs",
  ]);
  assert.strictEqual(
    elixirCore.resolveFormatRoot("/workspace/apps/web/lib", "/workspace", deps),
    "/workspace/apps/web"
  );
});

test("elixir: format root falls back to a lone .formatter.exs, then the workspace", () => {
  const formatterOnly = posixDeps(["/workspace/.formatter.exs"]);
  assert.strictEqual(
    elixirCore.resolveFormatRoot("/workspace/src", "/workspace", formatterOnly),
    "/workspace"
  );

  const nothing = posixDeps([]);
  assert.strictEqual(
    elixirCore.resolveFormatRoot("/workspace/src", "/workspace", nothing),
    "/workspace"
  );
});

// --- Issue matchers, driven by the real manifest and real Mix transcripts ---
//
// These regexes are read straight out of extension.json and replayed line by
// line over transcripts captured from `mix compile` / `mix test`. Nova's own
// validator does not check issueMatcher contents at all (it accepts a bogus
// severity and a string capture index), so this is the only gate on them.
//
// Most matchers are single-line. `elixir-mix-compile` is a multi-pattern array,
// because severity lives on the `warning:`/`error:` header while the location
// lives on the `└─` line a variable number of lines below it; a `loop` pattern
// spans that gap. Nova's docs do not pin down every edge of the array form, so
// docs/LOCAL_ACCEPTANCE.md carries a step that verifies it in Nova 14 itself.

const ELIXIR_MANIFEST = JSON.parse(
  fs.readFileSync(path.join(ROOT, "Elixir.novaextension/extension.json"), "utf8")
);
const GO_MANIFEST = JSON.parse(
  fs.readFileSync(path.join(ROOT, "Go.novaextension/extension.json"), "utf8")
);

function matcherFrom(manifest, name) {
  const matcher = manifest.issueMatchers[name];
  assert.ok(matcher, `missing issueMatcher ${name}`);
  assert.ok(
    !Array.isArray(matcher.pattern),
    `${name}: pattern must stay a single-line object, not an array`
  );
  return matcher.pattern;
}

function goMatcherFor(name) {
  return matcherFrom(GO_MANIFEST, name);
}

function matcherFor(name) {
  const matcher = ELIXIR_MANIFEST.issueMatchers[name];
  assert.ok(matcher, `missing issueMatcher ${name}`);
  assert.ok(
    !Array.isArray(matcher.pattern),
    `${name}: pattern must stay a single-line object, not an array`
  );
  return matcher.pattern;
}

/** Multi-pattern (array) matcher, for matchers that span a diagnostic block. */
function blockMatcherFor(name) {
  const matcher = ELIXIR_MANIFEST.issueMatchers[name];
  assert.ok(matcher, `missing issueMatcher ${name}`);
  assert.ok(
    Array.isArray(matcher.pattern),
    `${name}: expected a multi-pattern array`
  );
  return matcher.pattern;
}

function transcript(name) {
  return fs
    .readFileSync(path.join(ROOT, "fixtures/transcripts", name), "utf8")
    .split("\n");
}

/** Every line of `lines` that `pattern` matches, mapped to its captures. */
function applyMatcher(pattern, lines) {
  const regexp = new RegExp(pattern.regexp);
  const hits = [];
  for (const line of lines) {
    const m = line.match(regexp);
    if (!m) {
      continue;
    }
    hits.push({
      file: m[pattern.file],
      line: m[pattern.line],
      column: pattern.column ? m[pattern.column] : undefined,
      message: m[pattern.message],
      code: pattern.code ? m[pattern.code] : undefined,
    });
  }
  return hits;
}

/**
 * Apply a multi-pattern matcher, following Nova's documented semantics: each
 * pattern matches successive lines, and a `loop` pattern consumes lines until
 * it stops matching. Captures from every pattern combine into one issue.
 *
 * Nova does not document whether a zero-iteration loop aborts the match, so
 * this permits it (the lenient reading). LOCAL_ACCEPTANCE.md carries the step
 * that settles it against the real implementation.
 */
function applyBlockMatcher(patterns, lines) {
  const hits = [];

  for (let start = 0; start < lines.length; start++) {
    let cursor = start;
    const captures = {};
    let ok = true;

    for (const pattern of patterns) {
      const regexp = new RegExp(pattern.regexp);
      if (pattern.loop) {
        while (cursor < lines.length && regexp.test(lines[cursor])) {
          cursor += 1;
        }
        continue;
      }
      const m = cursor < lines.length ? lines[cursor].match(regexp) : null;
      if (!m) {
        ok = false;
        break;
      }
      for (const field of ["file", "line", "column", "message", "code"]) {
        if (typeof pattern[field] === "number") {
          captures[field] = m[pattern[field]];
        }
      }
      if (typeof pattern.severity === "number") {
        captures.severity = m[pattern.severity];
      } else if (typeof pattern.severity === "string") {
        captures.severity = pattern.severity;
      }
      cursor += 1;
    }

    if (ok) {
      hits.push(captures);
      start = cursor - 1;
    }
  }

  return hits;
}

test("elixir: compile matcher locates modern diagnostics (Elixir 1.15+ block form)", () => {
  const hits = applyBlockMatcher(
    blockMatcherFor("elixir-mix-compile"),
    transcript("mix-compile-diagnostics.txt")
  );
  assert.strictEqual(hits.length, 2, "expected the warning and the error");

  assert.deepStrictEqual(
    { file: hits[0].file, line: hits[0].line, column: hits[0].column },
    { file: "lib/demo.ex", line: "5", column: "14" }
  );
  assert.deepStrictEqual(
    { file: hits[1].file, line: hits[1].line, column: hits[1].column },
    { file: "lib/demo.ex", line: "3", column: "5" }
  );
  // The whole point of the block form: a warning must not be reported as an
  // error. The single-line matcher this replaced hardcoded severity "error",
  // so every ordinary `mix compile` warning showed up red.
  assert.strictEqual(hits[0].severity, "warning");
  assert.strictEqual(hits[1].severity, "error");

  // Every issue needs a non-empty message; an earlier matcher reused the file
  // capture and rendered issues labelled with nothing but a path.
  for (const hit of hits) {
    assert.ok(hit.message && hit.message.length > 0);
    assert.notStrictEqual(hit.message, hit.file);
  }
  assert.ok(hits[0].message.includes('variable "x" is unused'));
  assert.ok(hits[1].message.includes("undefined function nope/0"));
});

test("elixir: compile matcher handles a location line with no trailing symbol", () => {
  const hits = applyBlockMatcher(
    blockMatcherFor("elixir-mix-compile"),
    transcript("mix-compile-syntax-error.txt")
  );
  assert.strictEqual(hits.length, 1);
  assert.deepStrictEqual(
    { file: hits[0].file, line: hits[0].line, column: hits[0].column },
    { file: "lib/bad.ex", line: "4", column: "1" }
  );
  assert.strictEqual(hits[0].severity, "error");
});

test("elixir: compile matcher does not run a block past its own location line", () => {
  // The loop pattern must stop at the `└─` line. If it swallowed it, the
  // warning below would be paired with the *next* block's location.
  const hits = applyBlockMatcher(blockMatcherFor("elixir-mix-compile"), [
    "    warning: first problem",
    "    │",
    "    └─ lib/a.ex:1:1: A.f/0",
    "    error: second problem",
    "    └─ lib/b.ex:2:2: B.g/0",
  ]);
  assert.strictEqual(hits.length, 2);
  assert.deepStrictEqual(
    hits.map((h) => `${h.severity} ${h.file}:${h.line}`),
    ["warning lib/a.ex:1", "error lib/b.ex:2"]
  );
});

test("elixir: error matcher locates ** (SomeError) forms", () => {
  const pattern = matcherFor("elixir-mix-error");

  const syntax = applyMatcher(pattern, transcript("mix-compile-syntax-error.txt"));
  assert.strictEqual(syntax.length, 1);
  assert.strictEqual(syntax[0].file, "lib/bad.ex");
  assert.strictEqual(syntax[0].line, "4");
  assert.strictEqual(syntax[0].column, "1");
  assert.strictEqual(syntax[0].code, "MismatchedDelimiterError");
  assert.ok(syntax[0].message.includes("mismatched delimiter"));

  // Legacy trailing-message form stays supported.
  const legacy = applyMatcher(pattern, [
    "** (CompileError) lib/demo.ex:10: undefined function",
  ]);
  assert.strictEqual(legacy.length, 1);
  assert.strictEqual(legacy[0].file, "lib/demo.ex");
  assert.strictEqual(legacy[0].line, "10");
  assert.ok(legacy[0].message.includes("undefined function"));

  // A `** (CompileError) file: msg` line with no line number is not locatable
  // and must not produce an issue pointing at line "undefined".
  const noLine = applyMatcher(pattern, [
    "** (CompileError) lib/demo.ex: cannot compile module Demo (errors have been logged)",
  ]);
  assert.strictEqual(noLine.length, 0);
});

test("elixir: error matcher ignores indented runtime exception lines", () => {
  // ExUnit prints "     ** (RuntimeError) boom" inside a failure body; it has
  // no location and must not be picked up.
  const hits = applyMatcher(matcherFor("elixir-mix-error"), [
    "     ** (RuntimeError) boom",
  ]);
  assert.strictEqual(hits.length, 0);
});

test("elixir: test matcher locates ExUnit failures, not stacktrace or type-warning noise", () => {
  const hits = applyMatcher(
    matcherFor("elixir-mix-test"),
    transcript("mix-test-failures.txt")
  );
  assert.strictEqual(hits.length, 2, "one location per reported failure");
  assert.deepStrictEqual(
    hits.map((h) => `${h.file}:${h.line}`),
    ["test/demo_test.exs:3", "test/demo_test.exs:6"]
  );

  // Must not also match "       test/demo_test.exs:4: (test)" (stacktrace) or
  // "        # from: test/demo_test.exs:4" (type warning body).
  const noise = applyMatcher(matcherFor("elixir-mix-test"), [
    "       test/demo_test.exs:4: (test)",
    "        # from: test/demo_test.exs:4",
  ]);
  assert.strictEqual(noise.length, 0);
});

test("elixir: test matcher locates umbrella and deps failure paths", () => {
  // When Mix Test runs from an umbrella root, ExUnit prints
  // `apps/<app>/test/...`. The old `(?:test|lib)/` prefix dropped those
  // issues entirely.
  const hits = applyMatcher(matcherFor("elixir-mix-test"), [
    "     apps/my_app/test/demo_test.exs:3",
    "     apps/my_app/test/nested/other_test.exs:12",
    "     deps/some_dep/test/dep_test.exs:8",
    "     test/plain_test.exs:1",
  ]);
  assert.deepStrictEqual(
    hits.map((h) => `${h.file}:${h.line}`),
    [
      "apps/my_app/test/demo_test.exs:3",
      "apps/my_app/test/nested/other_test.exs:12",
      "deps/some_dep/test/dep_test.exs:8",
      "test/plain_test.exs:1",
    ]
  );
});

test("elixir: core matcher lists reference matchers the manifest declares", () => {
  const declared = Object.keys(ELIXIR_MANIFEST.issueMatchers);
  for (const name of elixirCore.MATCHERS_COMPILE.concat(
    elixirCore.MATCHERS_TEST
  )) {
    assert.ok(declared.includes(name), `core references undeclared ${name}`);
  }
});

// --- Go issue matchers, against real `go build` / `go vet` / `go test` output ---

test("go: compile matcher locates build errors in root and sub packages", () => {
  const hits = applyMatcher(
    goMatcherFor("go-compile"),
    transcript("go-build-errors.txt")
  );
  assert.strictEqual(hits.length, 3);

  // Subpackage paths arrive relative to the module root, which is the task cwd.
  assert.deepStrictEqual(
    { file: hits[0].file, line: hits[0].line, column: hits[0].column },
    { file: "sub/sub.go", line: "4", column: "9" }
  );
  // Root-package paths arrive with a `./` prefix that must be stripped.
  assert.strictEqual(hits[1].file, "main.go");
  assert.strictEqual(hits[1].line, "6");
  assert.strictEqual(hits[2].file, "main.go");

  for (const hit of hits) {
    assert.ok(hit.message && hit.message.length > 0);
    assert.notStrictEqual(hit.message, hit.file);
  }
  assert.ok(hits[1].message.includes("declared and not used"));
});

test("go: compile matcher handles vet diagnostics and the `vet:` prefix", () => {
  const hits = applyMatcher(
    goMatcherFor("go-compile"),
    transcript("go-vet-diagnostics.txt")
  );
  assert.strictEqual(hits.length, 2);
  assert.strictEqual(hits[0].file, "main.go");
  assert.strictEqual(hits[0].line, "6");
  assert.ok(hits[0].message.includes("Printf format %d"));
  assert.strictEqual(hits[1].file, "sub/sub.go");

  // `go vet` sometimes prefixes the first diagnostic with "vet: ".
  const prefixed = applyMatcher(goMatcherFor("go-compile"), [
    "vet: sub/deep/deep.go:5:9: cannot use \"string\" as int value",
  ]);
  assert.strictEqual(prefixed.length, 1);
  assert.strictEqual(prefixed[0].file, "sub/deep/deep.go");
  assert.strictEqual(prefixed[0].line, "5");
  assert.strictEqual(prefixed[0].column, "9");
});

test("go: compile matcher ignores package header lines", () => {
  // `# example.com/goerr` and `# [example.com/goerr]` precede each group.
  const hits = applyMatcher(goMatcherFor("go-compile"), [
    "# example.com/goerr",
    "# [example.com/goerr]",
    "FAIL\texample.com/goerr\t0.405s",
    "ok  \texample.com/goerr\t0.112s",
  ]);
  assert.strictEqual(hits.length, 0);
});

test("go: test matcher locates failures with absolute -fullpath paths", () => {
  const hits = applyMatcher(
    goMatcherFor("go-test"),
    transcript("go-test-failures.txt")
  );
  assert.strictEqual(hits.length, 2);
  assert.deepStrictEqual(
    hits.map((h) => `${h.file}:${h.line}`),
    [
      "/workspace/gofixture/main_test.go:7",
      "/workspace/gofixture/sub/sub_test.go:7",
    ]
  );
  assert.ok(hits[0].message.includes("want 4"));
});

test("go: test argv always passes -fullpath", () => {
  // Without -fullpath a subpackage failure prints a bare `sub_test.go:7`,
  // which resolves against the module root — the wrong file, or none.
  assert.deepStrictEqual(goCore.buildGoTestArgs(), [
    "go",
    "test",
    "-fullpath",
    "./...",
  ]);
  assert.deepStrictEqual(goCore.buildGoTestArgs("./sub"), [
    "go",
    "test",
    "-fullpath",
    "./sub",
  ]);
  assert.ok(goCore.buildGoTestRunArgs("TestFoo", ".").includes("-fullpath"));
});

test("go: core matcher lists reference matchers the manifest declares", () => {
  const declared = Object.keys(GO_MANIFEST.issueMatchers);
  for (const name of goCore.MATCHERS_BUILD.concat(goCore.MATCHERS_TEST)) {
    assert.ok(declared.includes(name), `core references undeclared ${name}`);
  }
});

// --- Go module detection, test-function scanning, argv ---

test("go: resolveModuleRoot finds the nearest go.mod", () => {
  const deps = posixDeps(["/ws/go.mod", "/ws/sub/go.mod"]);
  assert.strictEqual(
    goCore.resolveModuleRoot("/ws/sub/pkg", "/ws", deps),
    "/ws/sub"
  );
  assert.strictEqual(goCore.resolveModuleRoot("/ws/other", "/ws", deps), "/ws");
});

test("go: resolveModuleRoot returns null without a go.mod", () => {
  const deps = posixDeps(["/ws/README.md"]);
  assert.strictEqual(goCore.resolveModuleRoot("/ws/pkg", "/ws", deps), null);
});

test("go: packagePatternFor maps a file to a go test target", () => {
  const dirname = path.posix.dirname;
  assert.strictEqual(
    goCore.packagePatternFor("/ws/main.go", "/ws", dirname),
    "."
  );
  assert.strictEqual(
    goCore.packagePatternFor("/ws/sub/deep/x.go", "/ws", dirname),
    "./sub/deep"
  );
  // A file outside the module falls back to the module itself.
  assert.strictEqual(
    goCore.packagePatternFor("/elsewhere/x.go", "/ws", dirname),
    "."
  );
});

test("go: testFunctionAtOffset ignores helpers that merely start with Test", () => {
  // `go test` requires the character after the prefix to be non-lowercase, so
  // TestingHelper is an ordinary function, not a test.
  const source = [
    "package demo",
    "",
    "func TestingHelper(t *testing.T) {}",
    "",
  ].join("\n");
  assert.strictEqual(goCore.testFunctionAtOffset(source, source.length), null);

  const exported = "package demo\n\nfunc Test_Alpha(t *testing.T) {}\n";
  assert.strictEqual(
    goCore.testFunctionAtOffset(exported, exported.length).name,
    "Test_Alpha"
  );
});

test("go: testFunctionAtOffset skips TestMain", () => {
  // -run ^TestMain$ runs the whole suite, so TestMain is never a useful target.
  const source = [
    "package demo",
    "",
    "func TestAlpha(t *testing.T) {}",
    "",
    "func TestMain(m *testing.M) {}",
    "",
  ].join("\n");
  const found = goCore.testFunctionAtOffset(source, source.length);
  assert.strictEqual(found.name, "TestAlpha");
});

test("go: patternForDir maps a directory to a package pattern", () => {
  assert.strictEqual(goCore.patternForDir("/ws", "/ws"), ".");
  assert.strictEqual(goCore.patternForDir("/ws/cmd/api", "/ws"), "./cmd/api");
  assert.strictEqual(goCore.patternForDir("/elsewhere", "/ws"), ".");
});

test("go: testFunctionAtOffset finds the enclosing test function", () => {
  const source = [
    "package main", // 0
    "", // 1
    "import \"testing\"", // 2
    "", // 3
    "func TestAlpha(t *testing.T) {", // 4
    "\tt.Log(\"a\")", // 5
    "}", // 6
    "", // 7
    "func TestBeta(t *testing.T) {", // 8
    "\tt.Log(\"b\")", // 9
    "}", // 10
    "", // 11
    "func BenchmarkGamma(b *testing.B) {", // 12
    "}", // 13
  ].join("\n");

  const inAlpha = source.indexOf("t.Log(\"a\")");
  assert.deepStrictEqual(goCore.testFunctionAtOffset(source, inAlpha), {
    name: "TestAlpha",
    kind: "test",
  });

  const inBeta = source.indexOf("t.Log(\"b\")");
  assert.strictEqual(goCore.testFunctionAtOffset(source, inBeta).name, "TestBeta");

  const inBench = source.indexOf("BenchmarkGamma");
  assert.deepStrictEqual(goCore.testFunctionAtOffset(source, inBench), {
    name: "BenchmarkGamma",
    kind: "benchmark",
  });

  // Above every test function there is nothing to run.
  assert.strictEqual(goCore.testFunctionAtOffset(source, 5), null);
});

test("go: test run patterns are anchored", () => {
  // Unanchored, `-run TestFoo` would also run TestFooBar.
  assert.strictEqual(goCore.buildTestRunPattern("TestFoo"), "^TestFoo$");
  const args = goCore.buildGoTestRunArgs("TestFoo", "./sub");
  assert.deepStrictEqual(args, [
    "go",
    "test",
    "-fullpath",
    "-run",
    "^TestFoo$",
    "./sub",
  ]);
});

test("go: benchmarks use -bench and suppress ordinary tests", () => {
  const args = goCore.buildGoTestRunArgs("BenchmarkAdd", ".");
  assert.deepStrictEqual(args, [
    "go",
    "test",
    "-fullpath",
    "-bench",
    "^BenchmarkAdd$",
    "-run",
    "^$",
    ".",
  ]);
});

test("go: fuzz targets use -fuzz with a bounded -fuzztime", () => {
  // `-run ^FuzzX$` only exercises the seed corpus once. Palette commands have
  // no stop button, so the fuzzer is capped rather than left unbounded.
  const args = goCore.buildGoTestRunArgs("FuzzParse", "./pkg");
  assert.deepStrictEqual(args, [
    "go",
    "test",
    "-fullpath",
    "-fuzz",
    "^FuzzParse$",
    "-fuzztime",
    "10s",
    "./pkg",
  ]);
});

// --- Task kinds carry the matchers their output actually produces ---
//
// tasks.js touches no Nova API at module load or inside kindToArgs, so the
// mapping can be asserted directly.

const elixirTasks = require(
  path.join(ROOT, "Elixir.novaextension/Scripts/tasks.js")
);
const goTasks = require(path.join(ROOT, "Go.novaextension/Scripts/tasks.js"));

test("elixir: boot-compiling tasks attach the compile matchers", () => {
  // iex -S mix, phx.server and Observer all compile on boot and print the same
  // diagnostics `mix compile` does; without matchers an identical error is
  // clickable from Build and silent from Run.
  for (const kind of ["iex", "iex-phoenix", "phx-server", "observer"]) {
    const mapped = elixirTasks.kindToArgs(kind);
    assert.ok(mapped, `unknown kind ${kind}`);
    assert.deepStrictEqual(
      mapped.matchers,
      elixirCore.MATCHERS_COMPILE,
      `${kind} must attach the compile matchers`
    );
  }
});

test("elixir: format-check stays deliberately matcher-less", () => {
  // Its paths are ANSI-coloured and carry no line numbers; see tasks.js.
  assert.deepStrictEqual(elixirTasks.kindToArgs("format-check").matchers, []);
});

test("go: build, run, vet and test kinds attach matchers", () => {
  assert.deepStrictEqual(
    goTasks.kindToArgs("build").matchers,
    goCore.MATCHERS_BUILD
  );
  assert.deepStrictEqual(
    goTasks.kindToArgs("run", "./cmd/app").matchers,
    goCore.MATCHERS_BUILD
  );
  assert.deepStrictEqual(
    goTasks.kindToArgs("vet").matchers,
    goCore.MATCHERS_BUILD
  );
  assert.deepStrictEqual(
    goTasks.kindToArgs("test").matchers,
    goCore.MATCHERS_TEST
  );
});

test("go: the run kind targets the resolved main package", () => {
  assert.deepStrictEqual(goTasks.kindToArgs("run", "./cmd/app").args, [
    "go",
    "run",
    "./cmd/app",
  ]);
});

// --- `go run` main-package resolution ---

/** Filesystem stub over a { path: contents } map, for findMainPackages. */
function goFsDeps(files) {
  const dirs = new Set();
  for (const p of Object.keys(files)) {
    let d = path.posix.dirname(p);
    while (d && d !== "/" && d !== ".") {
      dirs.add(d);
      d = path.posix.dirname(d);
    }
  }
  return {
    join: path.posix.join,
    dirname: path.posix.dirname,
    isDirectory: (p) => dirs.has(p),
    readText: (p) => files[p],
    listdir: (p) => {
      const out = new Set();
      for (const f of Object.keys(files)) {
        if (f.startsWith(p === "/" ? "/" : p + "/")) {
          out.add(f.slice((p === "/" ? 1 : p.length + 1)).split("/")[0]);
        }
      }
      for (const d of dirs) {
        if (d.startsWith(p === "/" ? "/" : p + "/")) {
          out.add(d.slice((p === "/" ? 1 : p.length + 1)).split("/")[0]);
        }
      }
      return [...out];
    },
  };
}

test("go: findMainPackages locates a cmd/ layout binary", () => {
  const deps = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/internal/svc/svc.go": "package svc\n",
    "/m/cmd/app/main.go": "package main\n\nfunc main() {}\n",
  });
  assert.deepStrictEqual(goCore.findMainPackages("/m", deps), ["./cmd/app"]);
});

test("go: findMainPackages finds a root main package", () => {
  const deps = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/main.go": "package main\n",
  });
  assert.deepStrictEqual(goCore.findMainPackages("/m", deps), ["."]);
});

test("go: findMainPackages ignores vendor, testdata, and dotted dirs", () => {
  const deps = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/vendor/x/main.go": "package main\n",
    "/m/testdata/y/main.go": "package main\n",
    "/m/.hidden/z/main.go": "package main\n",
    "/m/_ignored/w/main.go": "package main\n",
    "/m/cmd/real/main.go": "package main\n",
  });
  assert.deepStrictEqual(goCore.findMainPackages("/m", deps), ["./cmd/real"]);
});

test("go: findMainPackages ignores _test.go files when deciding a package", () => {
  const deps = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    // A library package whose only main-looking file is a test helper.
    "/m/lib/lib_test.go": "package main\n",
    "/m/lib/lib.go": "package lib\n",
  });
  assert.deepStrictEqual(goCore.findMainPackages("/m", deps), []);
});

test("go: resolveRunTarget prefers the package holding the active file", () => {
  const deps = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/cmd/api/main.go": "package main\n",
    "/m/cmd/worker/main.go": "package main\n",
  });
  assert.strictEqual(
    goCore.resolveRunTarget("/m", "/m/cmd/worker", deps),
    "./cmd/worker"
  );
  assert.strictEqual(
    goCore.resolveRunTarget("/m", "/m/cmd/api", deps),
    "./cmd/api"
  );
});

test("go: resolveRunTarget picks a lone binary regardless of the active file", () => {
  const deps = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/cmd/app/main.go": "package main\n",
    "/m/internal/svc/svc.go": "package svc\n",
  });
  assert.strictEqual(
    goCore.resolveRunTarget("/m", "/m/internal/svc", deps),
    "./cmd/app"
  );
});

test("go: resolveRunTarget declines when it cannot decide", () => {
  // Two binaries, active file in neither: guessing would run the wrong one.
  const ambiguous = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/cmd/api/main.go": "package main\n",
    "/m/cmd/worker/main.go": "package main\n",
    "/m/internal/svc/svc.go": "package svc\n",
  });
  assert.strictEqual(
    goCore.resolveRunTarget("/m", "/m/internal/svc", ambiguous),
    null
  );

  // A library-only module has nothing to run at all.
  const libOnly = goFsDeps({
    "/m/go.mod": "module example.com/m\n",
    "/m/lib.go": "package lib\n",
  });
  assert.strictEqual(goCore.resolveRunTarget("/m", "/m", libOnly), null);
});

test("go: buildGoRunArgs targets the resolved package", () => {
  assert.deepStrictEqual(goCore.buildGoRunArgs("./cmd/app"), [
    "go",
    "run",
    "./cmd/app",
  ]);
  assert.deepStrictEqual(goCore.buildGoRunArgs(), ["go", "run", "."]);
});

test("go: argv builders are discrete env args", () => {
  for (const args of [
    goCore.buildGoBuildArgs(),
    goCore.buildGoRunArgs(),
    goCore.buildGoVetArgs(),
    goCore.buildGoModTidyArgs(),
    goCore.buildGoModDownloadArgs(),
    goCore.buildGoGenerateArgs(),
    goCore.buildGoTestArgs(),
  ]) {
    assert.ok(Array.isArray(args) && args.length > 0);
    assert.strictEqual(args[0], "go");
    for (const arg of args) {
      assert.strictEqual(typeof arg, "string");
      // No shell involved, so nothing may be pre-joined with spaces.
      assert.ok(!/\s/.test(arg), `argument must not contain spaces: ${arg}`);
    }
  }
});

// --- Live formatter smoke tests (optional if tools missing) ---

function runStdin(command, args, input, cwd) {
  return spawnSync(command, args, {
    input,
    encoding: "utf8",
    cwd,
    env: process.env,
  });
}

test("mix format stdin smoke (when mix available)", () => {
  const which = spawnSync("which", ["mix"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.log("skip - mix not on PATH");
    return;
  }
  const fixture = path.join(ROOT, "fixtures/elixir");
  const result = runStdin(
    "mix",
    ["format", "-", "--stdin-filename", path.join(fixture, "lib/demo.ex")],
    "def foo, do: 1\n",
    fixture
  );
  assert.strictEqual(result.status, 0, result.stderr || result.stdout);
  assert.ok(result.stdout.includes("def foo"));
});

test("mix format fails on syntax error without writing junk", () => {
  const which = spawnSync("which", ["mix"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.log("skip - mix not on PATH");
    return;
  }
  const fixture = path.join(ROOT, "fixtures/elixir");
  const result = runStdin(
    "mix",
    ["format", "-", "--stdin-filename", path.join(fixture, "lib/demo.ex")],
    "def foo( do\n",
    fixture
  );
  assert.notStrictEqual(result.status, 0);
});

test("gofmt stdin smoke (when gofmt available)", () => {
  const which = spawnSync("which", ["gofmt"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.log("skip - gofmt not on PATH");
    return;
  }
  const input = "package main\nfunc main(){x:=1;_ = x}\n";
  const result = runStdin("gofmt", [], input, path.join(ROOT, "fixtures/go"));
  assert.strictEqual(result.status, 0, result.stderr || result.stdout);
  assert.ok(result.stdout.includes("func main()"));
  assert.ok(result.stdout.includes("x := 1"));
});

test("gofmt fails on syntax error", () => {
  const which = spawnSync("which", ["gofmt"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.log("skip - gofmt not on PATH");
    return;
  }
  const result = runStdin("gofmt", [], "package main\nfunc {\n", null);
  assert.notStrictEqual(result.status, 0);
});

test("path with spaces is safe as discrete mix argv", () => {
  const which = spawnSync("which", ["mix"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.log("skip - mix not on PATH");
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nova-format-"));
  try {
    const project = path.join(tmp, "My Project");
    fs.mkdirSync(project, { recursive: true });
    fs.writeFileSync(
      path.join(project, "mix.exs"),
      `defmodule NovaTmp.MixProject do
  use Mix.Project
  def project, do: [app: :nova_tmp, version: "0.1.0"]
  def application, do: []
end
`
    );
    const filePath = path.join(project, "foo's bar.ex");
    const result = runStdin(
      "mix",
      ["format", "-", "--stdin-filename", filePath],
      "def foo, do: :ok\n",
      project
    );
    assert.strictEqual(result.status, 0, result.stderr || result.stdout);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Mix progress output must never reach the buffer ---

test("elixir: looksLikeMixNoise flags Mix progress lines", () => {
  const original = "def foo, do: 1\n";
  assert.strictEqual(
    elixirCore.looksLikeMixNoise(
      "==> plug1\nCompiling 1 file (.ex)\nGenerated plug1 app\ndef foo, do: 1\n",
      original
    ),
    true
  );
  assert.strictEqual(
    elixirCore.looksLikeMixNoise("Compiling 12 files (.ex)\ndef foo\n", original),
    true
  );
  assert.strictEqual(
    elixirCore.looksLikeMixNoise("def foo, do: 1\n", original),
    false
  );
});

test("elixir: looksLikeMixNoise keeps markup that legitimately looks like Mix output", () => {
  // A .heex or .eex buffer may genuinely start with such a line; when the
  // original started the same way it is content, not noise.
  const original = "==> plug1\n<p>hi</p>\n";
  assert.strictEqual(
    elixirCore.looksLikeMixNoise("==> plug1\n<p>hi</p>\n", original),
    false
  );
});

test("elixir: MIX_QUIET keeps formatter-plugin compile output off stdout", () => {
  const which = spawnSync("which", ["mix"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.log("skip - mix not on PATH");
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nova-quiet-"));
  try {
    // A formatter plugin forces `mix format` to load and compile the project,
    // which is what pushes "==> dep / Compiling ..." onto stdout.
    const plugin = path.join(tmp, "plugin");
    fs.mkdirSync(path.join(plugin, "lib"), { recursive: true });
    fs.writeFileSync(
      path.join(plugin, "mix.exs"),
      `defmodule NovaPlugin.MixProject do
  use Mix.Project
  def project, do: [app: :nova_plugin, version: "0.1.0"]
end
`
    );
    fs.writeFileSync(
      path.join(plugin, "lib/plugin.ex"),
      `defmodule NovaNoopFormatter do
  @behaviour Mix.Tasks.Format
  def features(_opts), do: [extensions: [".ex", ".exs"]]
  def format(contents, _opts), do: contents
end
`
    );
    fs.writeFileSync(
      path.join(tmp, "mix.exs"),
      `defmodule NovaHost.MixProject do
  use Mix.Project
  def project,
    do: [
      app: :nova_host,
      version: "0.1.0",
      deps: [{:nova_plugin, path: "plugin"}]
    ]
end
`
    );
    fs.writeFileSync(
      path.join(tmp, ".formatter.exs"),
      `[plugins: [NovaNoopFormatter], inputs: ["lib/**/*.ex"]]\n`
    );
    fs.mkdirSync(path.join(tmp, "lib"), { recursive: true });

    const args = elixirCore.buildMixFormatArgs(path.join(tmp, "lib/demo.ex"));
    const run = (env) =>
      spawnSync(args[0], args.slice(1), {
        input: "def foo, do: 1\n",
        encoding: "utf8",
        cwd: tmp,
        env: Object.assign({}, process.env, env),
      });

    const noisy = run({});
    if (noisy.status !== 0) {
      console.log("skip - could not build the plugin fixture");
      return;
    }
    // Sanity check: without MIX_QUIET this really does corrupt the output.
    assert.strictEqual(
      elixirCore.looksLikeMixNoise(noisy.stdout, "def foo, do: 1\n"),
      true,
      "fixture no longer reproduces Mix stdout noise; the guard is untested"
    );

    fs.rmSync(path.join(tmp, "_build"), { recursive: true, force: true });
    const quiet = run(elixirCore.FORMAT_ENV_EXTRA);
    assert.strictEqual(quiet.status, 0, quiet.stderr);
    assert.strictEqual(
      elixirCore.looksLikeMixNoise(quiet.stdout, "def foo, do: 1\n"),
      false,
      `MIX_QUIET did not suppress Mix output: ${JSON.stringify(quiet.stdout)}`
    );
    assert.strictEqual(quiet.stdout, "def foo, do: 1\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// --- Minimal replacement range / caret mapping ---

for (const [label, core] of [
  ["elixir", elixirCore],
  ["go", goCore],
]) {
  test(`${label}: computeReplacement narrows to the changed region`, () => {
    const original = "alpha\nbravo\ncharlie\n";
    const formatted = "alpha\nBRAVO\ncharlie\n";
    const replacement = core.computeReplacement(original, formatted);
    assert.deepStrictEqual(replacement, {
      start: 6,
      end: 11,
      text: "BRAVO",
    });
    // Applying it must reproduce the formatter output exactly.
    assert.strictEqual(
      original.slice(0, replacement.start) +
        replacement.text +
        original.slice(replacement.end),
      formatted
    );
  });

  test(`${label}: computeReplacement returns null when nothing changed`, () => {
    assert.strictEqual(core.computeReplacement("same\n", "same\n"), null);
    assert.strictEqual(core.computeReplacement("same\n", null), null);
  });

  test(`${label}: computeReplacement never splits a surrogate pair`, () => {
    // Emoji share a leading high surrogate, so a naive prefix scan stops
    // between the two code units and slices a broken character.
    const original = "x = \u{1F600}\n";
    const formatted = "x = \u{1F601}\n";
    const replacement = core.computeReplacement(original, formatted);
    assert.strictEqual(
      original.slice(0, replacement.start) +
        replacement.text +
        original.slice(replacement.end),
      formatted
    );
    assert.ok(
      !/[\uD800-\uDBFF]$/.test(original.slice(0, replacement.start)),
      "prefix ended on a lone high surrogate"
    );
  });

  test(`${label}: caret maps across a replacement`, () => {
    const replacement = { start: 6, end: 11, text: "BR" };
    // Before the edit: untouched.
    assert.strictEqual(core.mapOffsetThroughReplacement(3, replacement), 3);
    // After the edit: shifted by the length delta.
    assert.strictEqual(core.mapOffsetThroughReplacement(15, replacement), 12);
    // Inside the edit: clamped to the end of the new text.
    assert.strictEqual(core.mapOffsetThroughReplacement(9, replacement), 8);
  });
}

test("go: buildToolPath covers toolchain locations Nova cannot see", () => {
  const expanded = goCore.buildToolPath((p) => p.replace("~", "/Users/x"), null);
  const parts = expanded.split(":");
  for (const required of [
    "/usr/local/go/bin",
    "/Users/x/go/bin",
    "/Users/x/.local/share/mise/shims",
    "/opt/homebrew/bin",
  ]) {
    assert.ok(parts.includes(required), `missing ${required}`);
  }
});

test("elixir: format env carries both PATH parts and MIX_QUIET", () => {
  assert.strictEqual(elixirCore.FORMAT_ENV_EXTRA.MIX_QUIET, "1");
  const parts = elixirCore
    .buildToolPath((p) => p.replace("~", "/Users/x"), null)
    .split(":");
  assert.ok(parts.includes("/Users/x/.local/share/mise/shims"));
  assert.ok(parts.includes("/opt/homebrew/bin"));
});

// env.js touches the `nova` global, so stub just enough of the host to load it.
function withNovaStub(environment, fn) {
  const previous = global.nova;
  global.nova = {
    environment,
    path: {
      expanduser: (p) => (p.startsWith("~") ? p.replace("~", "/Users/x") : p),
    },
  };
  try {
    return fn();
  } finally {
    global.nova = previous;
  }
}

test("env: HOME and toolchain vars survive into the spawned environment", () => {
  // Nova's `env` option is not documented as merging with the parent
  // environment. If it replaces, dropping HOME would cost Mix ~/.mix and
  // ~/.hex, and gofmt its GOROOT — so both extensions must pass them through.
  const source = {
    PATH: "/usr/bin:/bin",
    HOME: "/Users/x",
    LANG: "en_US.UTF-8",
    MIX_HOME: "/Users/x/.mix",
    GOROOT: "/usr/local/go",
    SECRET_TOKEN: "should-not-be-forwarded",
  };

  withNovaStub(source, () => {
    delete require.cache[
      require.resolve(path.join(ROOT, "Elixir.novaextension/Scripts/env.js"))
    ];
    const elixirEnv = require(
      path.join(ROOT, "Elixir.novaextension/Scripts/env.js")
    );
    const tool = elixirEnv.toolEnv();
    assert.strictEqual(tool.HOME, "/Users/x");
    assert.strictEqual(tool.LANG, "en_US.UTF-8");
    assert.strictEqual(tool.MIX_HOME, "/Users/x/.mix");
    assert.ok(tool.PATH.includes("/Users/x/.local/share/mise/shims"));
    // The allowlist is deliberate: unrelated variables are not forwarded.
    assert.strictEqual(tool.SECRET_TOKEN, undefined);

    const format = elixirEnv.formatEnv();
    assert.strictEqual(format.MIX_QUIET, "1");
    assert.strictEqual(format.HOME, "/Users/x");
  });

  withNovaStub(source, () => {
    delete require.cache[
      require.resolve(path.join(ROOT, "Go.novaextension/Scripts/env.js"))
    ];
    const goEnv = require(path.join(ROOT, "Go.novaextension/Scripts/env.js"));
    const tool = goEnv.toolEnv();
    assert.strictEqual(tool.HOME, "/Users/x");
    assert.strictEqual(tool.GOROOT, "/usr/local/go");
    assert.ok(tool.PATH.includes("/usr/local/go/bin"));
    assert.strictEqual(tool.SECRET_TOKEN, undefined);
  });
});

test("env: survives a host with no environment at all", () => {
  withNovaStub(undefined, () => {
    delete require.cache[
      require.resolve(path.join(ROOT, "Go.novaextension/Scripts/env.js"))
    ];
    const goEnv = require(path.join(ROOT, "Go.novaextension/Scripts/env.js"));
    const tool = goEnv.toolEnv();
    assert.ok(tool.PATH.length > 0);
  });
});

// --- Run target: the expensive scan is cacheable, the choice is not ---

test("go: selectRunTarget re-decides from an already-scanned list", () => {
  const deps = { join: path.posix.join, dirname: path.posix.dirname };
  const mains = ["./cmd/api", "./cmd/worker"];
  // Same scan result, different active file: the answer must follow the editor.
  assert.strictEqual(
    goCore.selectRunTarget(mains, "/m", "/m/cmd/worker", deps),
    "./cmd/worker"
  );
  assert.strictEqual(
    goCore.selectRunTarget(mains, "/m", "/m/cmd/api", deps),
    "./cmd/api"
  );
});

test("go: selectRunTarget agrees with resolveRunTarget on the same module", () => {
  const files = {
    "/m/go.mod": "module m\n",
    "/m/cmd/api/main.go": "package main\n",
    "/m/internal/svc/svc.go": "package svc\n",
  };
  const fs = goFsDeps(files);
  const plain = { join: path.posix.join, dirname: path.posix.dirname };
  const mains = goCore.findMainPackages("/m", fs);
  for (const active of ["/m/cmd/api", "/m/internal/svc", null]) {
    assert.strictEqual(
      goCore.selectRunTarget(mains, "/m", active, plain),
      goCore.resolveRunTarget("/m", active, fs),
      `active=${active}`
    );
  }
});

test("go: selectRunTarget declines on an empty scan", () => {
  const deps = { join: path.posix.join, dirname: path.posix.dirname };
  assert.strictEqual(goCore.selectRunTarget([], "/m", "/m", deps), null);
  assert.strictEqual(goCore.selectRunTarget(null, "/m", "/m", deps), null);
});

// --- gopls discovery: `go env GOBIN GOPATH` is positional ---

test("go: parseGoEnvPaths keeps GOBIN and GOPATH in their own slots", () => {
  assert.deepStrictEqual(goCore.parseGoEnvPaths("/custom/bin\n/Users/x/go\n"), {
    gobin: "/custom/bin",
    gopath: "/Users/x/go",
  });
});

test("go: parseGoEnvPaths reads an unset GOBIN as absent, not as GOPATH", () => {
  // `go env GOBIN GOPATH` with GOBIN unset really does emit a leading blank
  // line. Collapsing it would make GOPATH masquerade as GOBIN, and the only
  // probed path would be $GOPATH/gopls instead of $GOPATH/bin/gopls.
  assert.deepStrictEqual(goCore.parseGoEnvPaths("\n/Users/x/go\n"), {
    gobin: null,
    gopath: "/Users/x/go",
  });
});

test("go: parseGoEnvPaths tolerates empty or missing output", () => {
  assert.deepStrictEqual(goCore.parseGoEnvPaths(""), {
    gobin: null,
    gopath: null,
  });
  assert.deepStrictEqual(goCore.parseGoEnvPaths(undefined), {
    gobin: null,
    gopath: null,
  });
});

test("go: gopls is looked for under GOPATH/bin when GOBIN is unset", () => {
  const { gobin, gopath } = goCore.parseGoEnvPaths("\n/Users/x/go\n");
  const candidates = [];
  if (gobin) {
    candidates.push(`${gobin}/gopls`);
  }
  if (gopath) {
    candidates.push(`${gopath}/bin/gopls`);
  }
  assert.deepStrictEqual(candidates, ["/Users/x/go/bin/gopls"]);
});

if (process.exitCode) {
  process.exit(process.exitCode);
}
console.log("All format-on-save tests passed.");
