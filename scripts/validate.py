#!/usr/bin/env python3
import json
import pathlib
import subprocess
import sys
import tomllib
import xml.etree.ElementTree as ET


ROOT = pathlib.Path(__file__).resolve().parent.parent
ERRORS: list[str] = []


def error(message: str) -> None:
    ERRORS.append(message)


def command(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args, check=False, capture_output=True, text=True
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
    if "entitlements" in manifest or "main" in manifest:
        error(f"{manifest_path}: syntax bundles must not have runtime code")


def validate_xml(bundle: pathlib.Path) -> None:
    syntax_names: set[str] = set()
    completion_sets: set[str] = set()
    completion_references: list[tuple[pathlib.Path, str]] = []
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

    if bundle.name == "Erlang.novaextension":
        core_modules = {
            "application", "binary", "calendar", "code", "dets",
            "erlang", "ets", "file", "filename", "gb_sets",
            "gen_server", "gen_statem", "io", "io_lib", "lists",
            "logger", "maps", "proc_lib", "proplists", "rand",
            "sets", "string", "supervisor", "sys", "timer", "unicode",
        }
        for module in sorted(core_modules):
            name = f"erlang.otp.{module}"
            if name not in completion_sets:
                error(f"{bundle}: missing core OTP completion set {name}")

    required_contextual_sets = {
        "Elixir.novaextension": {
            "elixir.module.Enum", "elixir.module.GenServer",
            "elixir.module.Phoenix.Controller",
            "elixir.module.Ecto.Changeset", "elixir.module.Plug.Conn",
        },
        "Go.novaextension": {
            "go.package.fmt", "go.package.strings", "go.package.http",
            "go.package.json", "go.package.time",
        },
    }
    for name in sorted(required_contextual_sets.get(bundle.name, set())):
        if name not in completion_sets:
            error(f"{bundle}: missing contextual completion set {name}")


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


def validate_bundle(bundle: pathlib.Path) -> None:
    validate_manifest(bundle)
    validate_xml(bundle)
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
    if (bundle / "Scripts").exists():
        error(f"{bundle}: Scripts directory is not allowed")


def main() -> int:
    for bundle_name in (
        "Elixir.novaextension",
        "Go.novaextension",
        "Erlang.novaextension",
    ):
        validate_bundle(ROOT / bundle_name)
    validate_parsers()
    validate_registry()

    if ERRORS:
        print("Validation failed:", file=sys.stderr)
        for item in ERRORS:
            print(f"- {item}", file=sys.stderr)
        return 1
    print("Validation passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
