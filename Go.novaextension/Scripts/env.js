/**
 * Process environment for spawned Go tools.
 *
 * Nova is a GUI app: unless the user has extended the launchd PATH, spawned
 * processes inherit `/usr/bin:/bin:/usr/sbin:/sbin` only, and no Go toolchain
 * installs there. Without this, format on save reported "gofmt was not found"
 * on otherwise healthy machines.
 */

const core = require("./core.js");

/**
 * Variables carried through from Nova's own environment.
 *
 * Nova's `env` process option is not documented as merging with the parent
 * environment, so anything not listed here may simply not reach the tool.
 * HOME and GOPATH/GOROOT matter most: gofmt resolves its own toolchain paths
 * relative to them.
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
  "GOPATH",
  "GOROOT",
  "GOBIN",
  "GOMODCACHE",
  "GOCACHE",
  "GOFLAGS",
  "GO111MODULE",
  "GOWORK",
  "GOENV",
  "GOOS",
  "GOARCH",
  "CGO_ENABLED",
  "ASDF_DIR",
  "ASDF_DATA_DIR",
  "MISE_DATA_DIR",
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

module.exports = { toolEnv };
