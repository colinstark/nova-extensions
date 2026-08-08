/**
 * Process environment shared by tasks, commands, and format on save.
 *
 * Nova is a GUI app: unless the user has extended the launchd PATH, spawned
 * processes inherit `/usr/bin:/bin:/usr/sbin:/sbin` only, where mise, asdf and
 * Homebrew installs of `mix` are all invisible. Every place this extension
 * spawns a tool must go through here — format on save previously did not, so
 * it reported "mix was not found" on machines where the Tasks sidebar worked.
 */

const core = require("./core.js");

/**
 * Variables carried through from Nova's own environment.
 *
 * Nova's `env` process option is not documented as merging with the parent
 * environment, so anything not listed here may simply not reach the tool.
 * HOME matters most: without it Mix cannot find `~/.mix` or `~/.hex`, and
 * Erlang cannot read its cookie.
 */
const PASSTHROUGH = [
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TMPDIR",
  "TERM",
  // Version managers and the Elixir toolchain read these directly.
  "ASDF_DIR",
  "ASDF_DATA_DIR",
  "MISE_DATA_DIR",
  "MIX_HOME",
  "HEX_HOME",
  "MIX_ENV",
  "MIX_TARGET",
  "MIX_PATH",
  "ERL_AFLAGS",
  "ERL_LIBS",
  "ERL_FLAGS",
  "ERL_ZFLAGS",
];

function novaEnv() {
  try {
    if (typeof nova.environment !== "undefined" && nova.environment) {
      return nova.environment;
    }
  } catch (error) {
    // ignore
  }
  return null;
}

function novaPath() {
  const env = novaEnv();
  if (!env) {
    return null;
  }
  return env.PATH || env.path || null;
}

/** Base environment for Mix/IEx/Elixir invocations. */
function toolEnv() {
  const source = novaEnv();
  const env = {};
  if (source) {
    for (const key of PASSTHROUGH) {
      const value = source[key];
      if (typeof value === "string" && value.length) {
        env[key] = value;
      }
    }
  }
  env.PATH = core.buildToolPath((p) => nova.path.expanduser(p), novaPath());
  return env;
}

/**
 * Environment for `mix format -`. Adds MIX_QUIET so Mix progress output stays
 * off stdout, which is the channel carrying the formatted file.
 */
function formatEnv() {
  return Object.assign(toolEnv(), core.FORMAT_ENV_EXTRA);
}

module.exports = { toolEnv, formatEnv };
