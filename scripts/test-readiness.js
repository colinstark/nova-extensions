#!/usr/bin/env node
"use strict";

const assert = require("assert");
const path = require("path");

const root = path.resolve(__dirname, "..");
const expert = require(
  path.join(root, "Elixir.novaextension/Scripts/expert-check.js")
);
const gopls = require(
  path.join(root, "Go.novaextension/Scripts/gopls-check.js")
);
const blood = require(
  path.join(root, "Blood.novaextension/Scripts/blood-check.js")
);

async function main() {
  const available = new Set(["erl", "mix"]);
  const missing = await expert.checkExpertToolchain(async (name) =>
    available.has(name) ? `/tools/${name}` : null
  );
  assert.deepStrictEqual(missing, ["elixir"]);
  assert.deepStrictEqual(
    await expert.checkExpertToolchain(async (name) => `/tools/${name}`),
    []
  );
  assert.deepStrictEqual(
    await expert.checkExpertToolchain(async () => null),
    ["erl", "elixir", "mix"]
  );
  console.log("ok - Expert readiness requires erl, elixir, and mix");

  assert.strictEqual(
    await gopls.checkGoToolchain(async () => "/tools/go"),
    true
  );
  assert.strictEqual(await gopls.checkGoToolchain(async () => null), false);
  console.log("ok - gopls readiness requires go");

  for (const [status, expected, warnings] of [
    [0, "ready", []],
    [127, "missing", ["missing"]],
    [1, "broken", ["broken"]],
  ]) {
    const warned = [];
    assert.strictEqual(
      await blood.checkBloodReadiness(
        async () => ({ status, output: "blood" }),
        async (key) => warned.push(key)
      ),
      expected
    );
    assert.deepStrictEqual(warned, warnings);
  }
  console.log("ok - Blood readiness requires a blood that runs");
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
