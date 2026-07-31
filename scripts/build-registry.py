#!/usr/bin/env python3
import datetime
import json
import pathlib
import sys
import tomllib


def load_definitions(directory: pathlib.Path) -> list[dict]:
    return [
        tomllib.loads(path.read_text())
        for path in sorted(directory.glob("*.toml"))
    ]


def main() -> int:
    workspace = pathlib.Path(__file__).resolve().parent.parent
    definitions = workspace / "registry" / "Definitions"
    output = workspace / "registry" / "registry.json"
    registry = {
        "date": datetime.datetime.now(datetime.timezone.utc)
        .replace(microsecond=0)
        .isoformat(),
        "packages": load_definitions(definitions / "Packages"),
        "language_servers": load_definitions(
            definitions / "LanguageServers"
        ),
    }
    output.write_text(json.dumps(registry, indent=2) + "\n")
    print(output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
