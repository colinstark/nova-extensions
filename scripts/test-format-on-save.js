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

if (process.exitCode) {
  process.exit(process.exitCode);
}
console.log("All format-on-save tests passed.");
