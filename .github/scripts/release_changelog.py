#!/usr/bin/env python3
"""Notes de version Sheb’app, calculées depuis le commit réellement compilé.

La version 0.2.N correspond au run N du workflow : son commit est le `head_sha`
de ce run. On n'utilise donc pas les tags Git (les anciens pointaient sur `main`
au moment de la publication, pas sur le commit compilé).

- Écrit dans notes.md les notes de la version en cours (commits depuis la
  version précédente publiée).
- Réécrit les notes des releases précédentes (≥ 0.2.33), pour qu'elles restent
  justes même si une ancienne release avait des notes génériques.

Variables : GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, VERSION (ex. 0.2.40).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import urllib.request

REPO = os.environ["GITHUB_REPOSITORY"]
TOKEN = os.environ["GITHUB_TOKEN"]
HEAD = os.environ["GITHUB_SHA"]
VERSION = os.environ["VERSION"]
WORKFLOW = "build-windows.yml"
FIRST_WITH_NOTES = 33  # avant : pas d'historique exploitable
SCRIPT = os.path.join(os.path.dirname(__file__), "release_notes.py")


def api(path: str, method: str = "GET", body: dict | None = None):
    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}{path}",
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read() or "null")


def notes(prev: str | None, head: str) -> str:
    return subprocess.run(
        ["python3", SCRIPT, prev or "", head], check=True, capture_output=True, text=True
    ).stdout.strip()


def minor_patch(tag: str) -> int | None:
    m = re.fullmatch(r"v0\.2\.(\d+)", tag)
    return int(m[1]) if m else None


def main() -> None:
    # Run N (réussi) → commit compilé
    shas: dict[int, str] = {}
    for page in (1, 2):
        runs = api(f"/actions/workflows/{WORKFLOW}/runs?status=success&per_page=100&page={page}")["workflow_runs"]
        for r in runs:
            shas.setdefault(r["run_number"], r["head_sha"])

    releases = {minor_patch(r["tag_name"]): r for r in api("/releases?per_page=100") if minor_patch(r["tag_name"])}
    current = int(VERSION.split(".")[-1])
    published = sorted(n for n in releases if n in shas and n < current)

    # Notes de la version en cours
    prev_sha = shas[published[-1]] if published else None
    with open("notes.md", "w") as f:
        f.write(notes(prev_sha, HEAD) + "\n")

    # Réécriture des notes précédentes
    for i, n in enumerate(published):
        if n < FIRST_WITH_NOTES or i == 0:
            continue
        body = notes(shas[published[i - 1]], shas[n])
        rel = releases[n]
        if (rel.get("body") or "").strip() != body:
            api(f"/releases/{rel['id']}", "PATCH", {"body": body})
            print(f"v0.2.{n} : notes mises à jour")


if __name__ == "__main__":
    main()
