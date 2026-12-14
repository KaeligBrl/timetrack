#!/usr/bin/env python3
"""Génère les notes de version Sheb’app à partir des commits (Conventional Commits).

Usage : release_notes.py <tag_précédent|""> <ref_courante>
Écrit le Markdown sur la sortie standard.

  feat(...)  → Nouveautés
  fix(...)   → Corrections
  perf / refactor / style → Améliorations
  ci / chore / docs / test / build → ignorés (technique)
"""
from __future__ import annotations

import re
import subprocess
import sys

SECTIONS = [
    ("feat", "✨ Nouveautés"),
    ("fix", "🐛 Corrections"),
    ("improve", "⚡ Améliorations"),
]
TYPE_TO_SECTION = {"feat": "feat", "fix": "fix", "perf": "improve", "refactor": "improve", "style": "improve"}
SCOPE_LABELS = {"web": "Web", "windows": "App", "mac": "App", "app": "App", "desktop": "App"}
PATTERN = re.compile(r"^(?P<type>[a-z]+)(?:\((?P<scope>[^)]*)\))?!?:\s*(?P<desc>.+)$")


def commits(prev: str, head: str) -> list[str]:
    rng = f"{prev}..{head}" if prev else head
    out = subprocess.run(
        ["git", "log", rng, "--no-merges", "--reverse", "--format=%s"],
        check=True, capture_output=True, text=True,
    ).stdout
    return [line.strip() for line in out.splitlines() if line.strip()]


def scope_label(scope: str | None) -> str:
    if not scope:
        return ""
    labels = sorted({SCOPE_LABELS.get(s.strip().lower(), "") for s in scope.split(",")} - {""})
    return f" `{' + '.join(labels)}`" if labels else ""


def main() -> None:
    prev, head = (sys.argv[1] if len(sys.argv) > 1 else ""), (sys.argv[2] if len(sys.argv) > 2 else "HEAD")
    grouped: dict[str, list[str]] = {key: [] for key, _ in SECTIONS}
    for subject in commits(prev, head):
        m = PATTERN.match(subject)
        if not m:
            continue
        section = TYPE_TO_SECTION.get(m["type"])
        if not section:
            continue
        desc = m["desc"].strip()
        desc = desc[0].upper() + desc[1:]
        line = f"- {desc}{scope_label(m['scope'])}"
        if line not in grouped[section]:
            grouped[section].append(line)

    parts = [f"### {title}\n" + "\n".join(grouped[key]) for key, title in SECTIONS if grouped[key]]
    print("\n\n".join(parts) if parts else "- Améliorations internes et stabilité")


if __name__ == "__main__":
    main()
