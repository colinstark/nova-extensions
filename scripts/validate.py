#!/usr/bin/env python3
import json
import pathlib
import re
import subprocess
import sys
import tomllib
import xml.etree.ElementTree as ET


ROOT = pathlib.Path(__file__).resolve().parent.parent
ERRORS: list[str] = []

# Bundles permitted a narrowly scoped process runtime (format-on-save, tasks, …).
FORMAT_ON_SAVE_BUNDLES = {
    "Elixir.novaextension": {
        "preference_key": "elixir.format-on-save",
        "activation_languages": {"elixir", "heex", "eex"},
        "optional_activation": {"onWorkspaceContains:mix.exs"},
        "required_scripts": (
            "main.js",
            "format-on-save.js",
            "core.js",
            "env.js",
            "expert-check.js",
            "tasks.js",
            "commands.js",
        ),
        "formatter_command": "mix",
        "readiness_script": "expert-check.js",
        "required_toolchain": ("erl", "elixir", "mix"),
        "require_commands": True,
        "require_tasks_category": True,
        "required_commands": (
            "elixir.testAtCursor",
            "elixir.testFile",
            "elixir.testProject",
            "elixir.startObserver",
            "elixir.openMixExs",
            "elixir.openFormatterExs",
        ),
        "required_matchers": (
            "elixir-mix-compile",
            "elixir-mix-error",
            "elixir-mix-test",
        ),
    },
    "Go.novaextension": {
        "preference_key": "go.format-on-save",
        "activation_languages": {"go"},
        "optional_activation": {
            "onLanguage:gomod",
            "onLanguage:gowork",
            "onWorkspaceContains:go.mod",
        },
        "required_scripts": (
            "main.js",
            "format-on-save.js",
            "core.js",
            "env.js",
            "gopls-check.js",
            "tasks.js",
            "commands.js",
        ),
        "formatter_command": "gofmt",
        "readiness_script": "gopls-check.js",
        "required_toolchain": ("go",),
        "require_commands": True,
        "require_tasks_category": True,
        "required_commands": (
            "go.testAtCursor",
            "go.testPackage",
            "go.testModule",
            "go.vetModule",
            "go.modTidy",
            "go.openGoMod",
        ),
        "required_matchers": ("go-compile", "go-test"),
    },
}

# Bundles whose only runtime code is a language-server readiness check.
#
# These are otherwise syntax bundles: no format-on-save, no tasks, no commands.
# They exist because a missing language server degrades silently — highlighting
# and offline completions keep working while hover and diagnostics quietly do
# not — so the check warns once instead. Kept separate from
# FORMAT_ON_SAVE_BUNDLES so that "may ship runtime code" does not imply "must
# ship a formatter, commands, and tasks".
READINESS_ONLY_BUNDLES = {
    "Erlang.novaextension": {
        "activation_languages": {"erlang"},
        "optional_activation": {
            "onWorkspaceContains:rebar.config",
            "onWorkspaceContains:erlang.mk",
        },
        "required_scripts": ("main.js", "elp-check.js"),
        "readiness_script": "elp-check.js",
        "required_toolchain": ("rebar3",),
    },
    "Blood.novaextension": {
        "activation_languages": {"blood"},
        "optional_activation": {
            "onWorkspaceContains:package.blood",
            "onWorkspaceContains:workspace.blood",
        },
        "required_scripts": ("main.js", "blood-check.js"),
        "readiness_script": "blood-check.js",
        "required_toolchain": ("blood",),
    },
}

# Any bundle allowed to have a Scripts directory at all.
RUNTIME_BUNDLES = set(FORMAT_ON_SAVE_BUNDLES) | set(READINESS_ONLY_BUNDLES)
MAX_FALLBACK_COMPLETIONS = 300


def error(message: str) -> None:
    ERRORS.append(message)


def command(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args, check=False, capture_output=True, text=True
    )


def run_js_test(script_path: pathlib.Path, label: str) -> None:
    try:
        result = command("node", str(script_path))
    except OSError as exc:
        error(f"{label} could not run (is node installed?): {exc}")
        return
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "failed").strip()
        error(f"{label} failed: {detail}")


# Nova reads a string severity literally; an integer names a capture group whose
# text it scans for warn/warning/err/error.
VALID_SEVERITY_STRINGS = ("error", "warning", "info")


def validate_issue_matcher_pattern(
    manifest_path: pathlib.Path, name: str, pattern: dict, index: int | None
) -> dict:
    """Check one pattern object; return the capture fields it supplies."""
    where = name if index is None else f"{name}[{index}]"
    supplied: dict = {}

    regexp = pattern.get("regexp")
    if not regexp:
        error(f"{manifest_path}: {where} pattern needs a regexp")
    else:
        try:
            re.compile(regexp)
        except re.error as exc:
            error(f"{manifest_path}: {where} regexp does not compile: {exc}")

    for field in ("file", "line", "column", "message", "code"):
        value = pattern.get(field)
        if value is None:
            continue
        if not isinstance(value, int):
            error(
                f"{manifest_path}: {where} needs an integer capture index "
                f"for {field}"
            )
            continue
        supplied[field] = value

    if "message" in supplied and supplied["message"] == supplied.get("file"):
        error(
            f"{manifest_path}: {where} reuses the file capture as message; "
            "issues would be labelled with a bare path"
        )

    severity = pattern.get("severity")
    if severity is not None:
        if isinstance(severity, bool) or not isinstance(
            severity, (int, str)
        ):
            error(f"{manifest_path}: {where} has an invalid severity")
        elif isinstance(severity, str) and severity not in VALID_SEVERITY_STRINGS:
            error(f"{manifest_path}: {where} has an invalid severity")
        else:
            supplied["severity"] = severity

    return supplied


def validate_issue_matcher(
    manifest_path: pathlib.Path, name: str, pattern
) -> None:
    """Accept either a single pattern object or an array of them."""
    if isinstance(pattern, dict):
        supplied = validate_issue_matcher_pattern(
            manifest_path, name, pattern, None
        )
    elif isinstance(pattern, list):
        if not pattern:
            error(f"{manifest_path}: {name} pattern array is empty")
            return
        supplied = {}
        for index, entry in enumerate(pattern):
            if not isinstance(entry, dict):
                error(f"{manifest_path}: {name}[{index}] must be an object")
                continue
            for field, value in validate_issue_matcher_pattern(
                manifest_path, name, entry, index
            ).items():
                if field in supplied:
                    error(
                        f"{manifest_path}: {name} defines {field} in more than "
                        "one pattern; Nova would keep only one of them"
                    )
                supplied[field] = value
        # A looping pattern consumes lines until it stops matching, so it can
        # never be last: the location line it is meant to stop before would be
        # swallowed by the loop itself and never reach a capture.
        if isinstance(pattern[-1], dict) and pattern[-1].get("loop"):
            error(
                f"{manifest_path}: {name} ends with a looping pattern; the "
                "location line would never be matched"
            )
    else:
        error(f"{manifest_path}: {name} pattern must be an object or an array")
        return

    for field in ("file", "line", "message"):
        if field not in supplied:
            error(f"{manifest_path}: {name} supplies no capture index for {field}")
    if "severity" not in supplied:
        error(f"{manifest_path}: {name} supplies no severity")


def validate_readiness_runtime(
    bundle: pathlib.Path, manifest: dict, spec: dict
) -> None:
    """A readiness-check bundle: runtime code, but no formatter or commands.

    Deliberately stricter than format-on-save on scope — a stray `commands` or
    `tasks` category here means the bundle has outgrown this category and
    should move to its own spec rather than quietly widening this one.
    """
    manifest_path = bundle / "extension.json"
    if manifest.get("main") != "main.js":
        error(f"{manifest_path}: main must be main.js for a readiness check")

    activation = set(manifest.get("activationEvents") or [])
    expected = {f"onLanguage:{name}" for name in spec["activation_languages"]}
    optional = set(spec.get("optional_activation") or set())
    missing_activation = sorted(expected - activation)
    if missing_activation:
        error(f"{manifest_path}: activationEvents missing {missing_activation}")
    unexpected_activation = sorted(activation - expected - optional)
    if unexpected_activation:
        error(
            f"{manifest_path}: unexpected activationEvents "
            f"{unexpected_activation}"
        )

    # The check only probes executable paths and project toolchain readiness.
    entitlements = manifest.get("entitlements")
    if not isinstance(entitlements, dict):
        error(f"{manifest_path}: readiness check needs entitlements")
    else:
        if entitlements.get("process") is not True:
            error(f"{manifest_path}: entitlements.process must be true")
        if entitlements.get("filesystem") != "readonly":
            error(f"{manifest_path}: entitlements.filesystem must be readonly")

    for extra in ("commands", "tasks"):
        if extra in manifest:
            error(
                f"{manifest_path}: readiness-only bundles must not declare "
                f"{extra}"
            )

    scripts_dir = bundle / "Scripts"
    for script in spec["required_scripts"]:
        if not (scripts_dir / script).exists():
            error(f"{bundle}: missing Scripts/{script}")
    for present in sorted(scripts_dir.glob("*.js")):
        if present.name not in spec["required_scripts"]:
            error(f"{bundle}: unexpected Scripts/{present.name}")
    validate_readiness_toolchain(bundle, spec)


def strip_js_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"//[^\n]*", "", text)


def validate_readiness_toolchain(bundle: pathlib.Path, spec: dict) -> None:
    script = bundle / "Scripts" / spec["readiness_script"]
    if not script.exists():
        return
    # Match the tool name as an exact quoted token in code, not anywhere in
    # the file: a comment mentioning "go" must not satisfy the probe
    # requirement. The probes differ per script (find("go"), a required
    # array of ["erl", "elixir", "mix"], runWhich("rebar3")), so only the
    # quoted-token shape is common to all of them.
    code = strip_js_comments(script.read_text())
    for command_name in spec.get("required_toolchain", ()):
        if not re.search(
            r"[\"']" + re.escape(command_name) + r"[\"']", code
        ):
            error(
                f"{script}: readiness must probe the {command_name} command, "
                "not only the language-server binary"
            )


def validate_format_on_save_runtime(
    bundle: pathlib.Path, manifest: dict, spec: dict
) -> None:
    manifest_path = bundle / "extension.json"
    if manifest.get("main") != "main.js":
        error(f"{manifest_path}: main must be main.js for format-on-save")

    activation = set(manifest.get("activationEvents") or [])
    expected = {f"onLanguage:{name}" for name in spec["activation_languages"]}
    optional = set(spec.get("optional_activation") or set())
    missing_activation = sorted(expected - activation)
    if missing_activation:
        error(
            f"{manifest_path}: activationEvents missing "
            f"{missing_activation}"
        )
    unexpected_activation = sorted(activation - expected - optional)
    if unexpected_activation:
        error(
            f"{manifest_path}: unexpected activationEvents "
            f"{unexpected_activation}"
        )

    categories = set(manifest.get("categories") or [])
    if spec.get("require_tasks_category") and "tasks" not in categories:
        error(f"{manifest_path}: categories must include tasks")
    if spec.get("require_commands") and "commands" not in categories:
        error(f"{manifest_path}: categories must include commands")

    if spec.get("require_commands"):
        commands = manifest.get("commands")
        if not isinstance(commands, dict) or not commands:
            error(f"{manifest_path}: missing commands object")
        else:
            found_cmds: set[str] = set()
            for section, items in commands.items():
                if not isinstance(items, list):
                    error(f"{manifest_path}: commands.{section} must be a list")
                    continue
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    if item.get("separator"):
                        continue
                    cmd = item.get("command")
                    title = item.get("title")
                    if not cmd or not title:
                        error(
                            f"{manifest_path}: command entry in {section} "
                            "needs title and command"
                        )
                    else:
                        found_cmds.add(cmd)
            required_cmds = set(spec["required_commands"])
            missing_cmds = sorted(required_cmds - found_cmds)
            if missing_cmds:
                error(
                    f"{manifest_path}: missing commands "
                    f"{', '.join(missing_cmds)}"
                )

        matchers = manifest.get("issueMatchers")
        if not isinstance(matchers, dict) or not matchers:
            error(f"{manifest_path}: missing issueMatchers for tasks")
        else:
            for name in spec["required_matchers"]:
                matcher = matchers.get(name)
                if matcher is None:
                    error(f"{manifest_path}: missing issueMatcher {name}")
                    continue
                # Nova's own validator does not inspect issueMatcher contents,
                # so these shape checks live here.
                #
                # Both pattern forms are accepted. The array form is what lets a
                # matcher read severity from a `warning:`/`error:` header and the
                # location from the `└─` line several lines below it; capture
                # indices are local to the pattern that declares them, so the
                # required fields are checked across the array as a whole.
                validate_issue_matcher(manifest_path, name, matcher.get("pattern"))

    entitlements = manifest.get("entitlements")
    if not isinstance(entitlements, dict):
        error(f"{manifest_path}: format-on-save requires entitlements")
        return
    if entitlements.get("process") is not True:
        error(f"{manifest_path}: process entitlement must be true")
    if entitlements.get("filesystem") != "readonly":
        error(f"{manifest_path}: filesystem entitlement must be readonly")
    allowed = {"process", "filesystem"}
    extra = sorted(set(entitlements) - allowed)
    if extra:
        error(f"{manifest_path}: unexpected entitlements {', '.join(extra)}")

    preference_key = spec["preference_key"]
    config = manifest.get("config")
    if not isinstance(config, list) or not config:
        error(f"{manifest_path}: missing global format-on-save config")
    else:
        global_pref = next(
            (
                item
                for item in config
                if isinstance(item, dict) and item.get("key") == preference_key
            ),
            None,
        )
        if not global_pref:
            error(f"{manifest_path}: missing config key {preference_key}")
        else:
            if global_pref.get("type") != "boolean":
                error(f"{manifest_path}: {preference_key} must be boolean")
            if global_pref.get("default") is not True:
                error(f"{manifest_path}: {preference_key} default must be true")

    workspace = manifest.get("configWorkspace")
    if not isinstance(workspace, list) or not workspace:
        error(f"{manifest_path}: missing workspace format-on-save config")
    else:
        workspace_pref = next(
            (
                item
                for item in workspace
                if isinstance(item, dict) and item.get("key") == preference_key
            ),
            None,
        )
        if not workspace_pref:
            error(
                f"{manifest_path}: missing configWorkspace key {preference_key}"
            )
        else:
            if workspace_pref.get("type") != "enum":
                error(
                    f"{manifest_path}: workspace {preference_key} must be enum"
                )
            values = workspace_pref.get("values") or []
            raw_values = {
                item[0] if isinstance(item, list) else item for item in values
            }
            expected_values = {"inherit", "enable", "disable"}
            if raw_values != expected_values:
                error(
                    f"{manifest_path}: workspace {preference_key} values must "
                    f"be {sorted(expected_values)}"
                )
            if workspace_pref.get("default") != "inherit":
                error(
                    f"{manifest_path}: workspace {preference_key} default "
                    "must be inherit"
                )

    scripts_dir = bundle / "Scripts"
    if not scripts_dir.is_dir():
        error(f"{bundle}: missing Scripts directory")
        return

    expected_scripts = set(spec["required_scripts"])
    found_scripts = {path.name for path in scripts_dir.glob("*.js")}
    missing_scripts = sorted(expected_scripts - found_scripts)
    if missing_scripts:
        error(f"{scripts_dir}: missing {', '.join(missing_scripts)}")
    extra_scripts = sorted(found_scripts - expected_scripts)
    if extra_scripts:
        error(f"{scripts_dir}: unexpected scripts {', '.join(extra_scripts)}")
    for path in scripts_dir.iterdir():
        if path.is_dir():
            error(f"{scripts_dir}: nested directories are not allowed")
        elif path.suffix != ".js":
            error(f"{scripts_dir}: only .js files are allowed ({path.name})")

    validate_readiness_toolchain(bundle, spec)

    core_path = scripts_dir / "core.js"
    if core_path.exists():
        core_text = core_path.read_text()
        if f'"{preference_key}"' not in core_text and (
            f"'{preference_key}'" not in core_text
        ):
            error(f"{core_path}: missing preference key {preference_key}")
        formatter = spec["formatter_command"]
        format_text = (scripts_dir / "format-on-save.js").read_text()
        if formatter not in core_text and formatter not in format_text:
            error(
                f"{scripts_dir}: format-on-save must invoke {formatter}"
            )

    # Every spawn must carry an explicit PATH. Nova's GUI environment is
    # /usr/bin:/bin:/usr/sbin:/sbin, where no mise, asdf, Homebrew or Go
    # toolchain install is visible; format on save silently regressed to
    # "command not found" the last time this was left to the inherited env.
    for script_name in ("format-on-save.js", "commands.js", "tasks.js"):
        script_path = scripts_dir / script_name
        if not script_path.exists():
            continue
        text = script_path.read_text()
        spawns = "new Process(" in text or "TaskProcessAction(" in text
        if spawns and "env:" not in text:
            error(
                f"{script_path}: spawns a process without an explicit env; "
                "use env.js so PATH covers version managers"
            )


def validate_manifest(bundle: pathlib.Path) -> None:
    manifest_path = bundle / "extension.json"
    try:
        manifest = json.loads(manifest_path.read_text())
    except (OSError, json.JSONDecodeError) as exc:
        error(f"{manifest_path}: {exc}")
        return

    required = {
        "identifier",
        "name",
        "organization",
        "description",
        "version",
        "bugs",
        "license",
        "categories",
        "min_runtime",
    }
    missing = sorted(required - manifest.keys())
    if missing:
        error(f"{manifest_path}: missing {', '.join(missing)}")
    if manifest.get("min_runtime") != "14":
        error(f"{manifest_path}: min_runtime must be 14")
    if manifest.get("organization") != "Stark":
        error(f"{manifest_path}: organization must be Stark")
    if (bundle / "bin").exists():
        error(
            f"{bundle}: bin/ is forbidden; language servers and formatters "
            "must not be wrapped, copied, or bundled"
        )

    runtime_spec = FORMAT_ON_SAVE_BUNDLES.get(bundle.name)
    readiness_spec = READINESS_ONLY_BUNDLES.get(bundle.name)
    if runtime_spec:
        validate_format_on_save_runtime(bundle, manifest, runtime_spec)
    elif readiness_spec:
        validate_readiness_runtime(bundle, manifest, readiness_spec)
    elif "entitlements" in manifest or "main" in manifest:
        error(f"{manifest_path}: syntax bundles must not have runtime code")


def validate_xml(bundle: pathlib.Path) -> None:
    syntax_names: set[str] = set()
    completion_sets: set[str] = set()
    completion_references: list[tuple[pathlib.Path, str]] = []
    completion_count = 0
    for syntax_path in sorted((bundle / "Syntaxes").glob("*.xml")):
        try:
            root = ET.parse(syntax_path).getroot()
        except ET.ParseError as exc:
            error(f"{syntax_path}: {exc}")
            continue
        if root.tag != "syntax" or not root.attrib.get("name"):
            error(f"{syntax_path}: invalid syntax root")
            continue
        syntax_names.add(root.attrib["name"])
        tree = root.find("tree-sitter")
        if tree is None:
            error(f"{syntax_path}: missing tree-sitter element")
            continue
        language = tree.attrib.get("language", root.attrib["name"])
        dylib = bundle / "Syntaxes" / f"libtree-sitter-{language}.dylib"
        if not dylib.exists():
            error(f"{syntax_path}: missing {dylib.name}")
        for query in list(tree):
            query_path = query.attrib.get("path")
            if query_path:
                candidate = bundle / "Queries" / query_path
                if not candidate.exists():
                    error(f"{syntax_path}: missing query {query_path}")

    for completion_path in sorted((bundle / "Completions").glob("*.xml")):
        try:
            root = ET.parse(completion_path).getroot()
        except ET.ParseError as exc:
            error(f"{completion_path}: {exc}")
            continue
        if root.tag != "completions":
            error(f"{completion_path}: root must be completions")
        for completion_set in root.findall("./set"):
            name = completion_set.attrib.get("name")
            if not name:
                error(f"{completion_path}: completion set missing name")
            elif name in completion_sets:
                error(f"{completion_path}: duplicate completion set {name}")
            else:
                completion_sets.add(name)
            completion_items: set[tuple[str, str | None]] = set()
            for completion in completion_set.findall("./completion"):
                completion_count += 1
                completion_name = completion.attrib.get("string")
                if not completion_name:
                    error(
                        f"{completion_path}: {name} has completion without string"
                    )
                else:
                    completion_item = (
                        completion_name, completion.attrib.get("description")
                    )
                    if completion_item in completion_items:
                        error(
                            f"{completion_path}: {name} has duplicate completion "
                            f"{completion_name}"
                        )
                    else:
                        completion_items.add(completion_item)
        for syntax in root.findall("./provider/syntax"):
            if syntax.text not in syntax_names:
                error(
                    f"{completion_path}: unknown syntax {syntax.text}"
                )
        for set_reference in root.findall("./provider/set"):
            if set_reference.text:
                completion_references.append(
                    (completion_path, set_reference.text)
                )

    for completion_path, set_name in completion_references:
        if "${" not in set_name and set_name not in completion_sets:
            error(f"{completion_path}: unknown completion set {set_name}")
    if completion_count > MAX_FALLBACK_COMPLETIONS:
        error(
            f"{bundle}: {completion_count} static completions exceeds the "
            f"deliberately-small limit of {MAX_FALLBACK_COMPLETIONS}"
        )


def validate_binary(binary: pathlib.Path, language: str) -> None:
    info = command("lipo", "-info", str(binary))
    if info.returncode or not all(
        architecture in info.stdout for architecture in ("arm64", "x86_64")
    ):
        error(f"{binary}: not a universal arm64/x86_64 binary")

    symbols = command("nm", "-gU", str(binary))
    expected = f"_tree_sitter_{language}"
    if symbols.returncode or expected not in symbols.stdout:
        error(f"{binary}: missing export {expected}")

    linkage = command("otool", "-L", str(binary))
    if linkage.returncode or "SyntaxKit.framework" not in linkage.stdout:
        error(f"{binary}: not linked to SyntaxKit")

    signature = command("codesign", "--verify", "--strict", str(binary))
    if signature.returncode:
        error(f"{binary}: invalid code signature")


def validate_parsers() -> None:
    lock = json.loads((ROOT / "config" / "parsers.json").read_text())
    for parser in lock["parsers"]:
        for destination in parser["destinations"]:
            binary = (
                ROOT
                / destination
                / f"libtree-sitter-{parser['language']}.dylib"
            )
            if binary.exists():
                validate_binary(binary, parser["language"])


def validate_registry() -> None:
    for path in sorted((ROOT / "registry" / "Definitions").rglob("*.toml")):
        try:
            tomllib.loads(path.read_text())
        except tomllib.TOMLDecodeError as exc:
            error(f"{path}: {exc}")
    registry = ROOT / "registry" / "registry.json"
    if not registry.exists():
        error("registry/registry.json is missing; run build-registry.sh")
    else:
        try:
            json.loads(registry.read_text())
        except json.JSONDecodeError as exc:
            error(f"{registry}: {exc}")


def validate_clips(bundle: pathlib.Path) -> None:
    """Clips.json is optional, but a malformed one is silently ignored by Nova.

    Nova's validator checks category/component consistency but not this JSON's
    detailed shape, so a typo'd key can still cost the whole clip set. Check it
    here instead.
    """
    clips_path = bundle / "Clips.json"
    if not clips_path.exists():
        return

    # Categories classify an extension in the Extension Library; Clips.json is
    # the component itself. Nova 14.1's native validator rejects the `clips`
    # category even for the Clips template bundled inside Nova.app, so mixed
    # language bundles deliberately omit that category while keeping this file.

    try:
        data = json.loads(clips_path.read_text())
    except json.JSONDecodeError as exc:
        error(f"{clips_path}: invalid JSON ({exc})")
        return

    if not isinstance(data, dict) or not isinstance(data.get("clips"), list):
        error(f"{clips_path}: must be an object with a 'clips' array")
        return

    def check(entries: list, path: str) -> None:
        for index, entry in enumerate(entries):
            where = f"{path}[{index}]"
            if not isinstance(entry, dict):
                error(f"{clips_path}: {where} must be an object")
                continue
            if not entry.get("name"):
                error(f"{clips_path}: {where} needs a name")
            children = entry.get("children")
            if children is not None:
                if not isinstance(children, list):
                    error(f"{clips_path}: {where} children must be an array")
                else:
                    check(children, f"{where}.children")
                continue
            if not entry.get("content"):
                error(f"{clips_path}: {where} needs content")
            # A clip with no syntax applies everywhere, which is never what a
            # language extension wants.
            if not entry.get("syntax"):
                error(f"{clips_path}: {where} needs a syntax")

    check(data["clips"], "clips")


def validate_bundle(bundle: pathlib.Path) -> None:
    validate_manifest(bundle)
    validate_xml(bundle)
    validate_clips(bundle)
    for required in (
        "README.md",
        "CHANGELOG.md",
        "LICENSE",
        "THIRD_PARTY_NOTICES.md",
        "extension.png",
        "extension@2x.png",
    ):
        if not (bundle / required).exists():
            error(f"{bundle}: missing {required}")
    scripts_dir = bundle / "Scripts"
    if scripts_dir.exists() and bundle.name not in RUNTIME_BUNDLES:
        error(f"{bundle}: Scripts directory is not allowed")


def main() -> int:
    for bundle_name in (
        "Elixir.novaextension",
        "Go.novaextension",
        "Erlang.novaextension",
        "Blood.novaextension",
    ):
        validate_bundle(ROOT / bundle_name)
    validate_parsers()
    validate_registry()

    format_test = ROOT / "scripts" / "test-format-on-save.js"
    if format_test.exists():
        run_js_test(format_test, "format-on-save tests")

    readiness_test = ROOT / "scripts" / "test-readiness.js"
    if readiness_test.exists():
        run_js_test(readiness_test, "readiness tests")

    if ERRORS:
        print("Validation failed:", file=sys.stderr)
        for item in ERRORS:
            print(f"- {item}", file=sys.stderr)
        return 1
    print("Validation passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
