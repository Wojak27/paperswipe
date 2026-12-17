#!/usr/bin/env bash
# Build a clean, single-commit snapshot of this repo for open-source release.
#
#   scripts/prepare-oss-release.sh <output-dir> [git-ref]
#
# - Exports only COMMITTED files at <git-ref> (default HEAD) via `git archive`,
#   so gitignored files (.env.local, .next/) and uncommitted changes never leak.
# - Honors `export-ignore` entries in .gitattributes.
# - Fails if forbidden files are present or gitleaks finds anything.
# - Creates a fresh git repo with ONE commit (no private history, no personal
#   email). It never pushes; you add the remote and push yourself.
set -euo pipefail

OUT="${1:?usage: $0 <output-dir> [git-ref]}"
REF="${2:-HEAD}"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [ -e "$OUT" ] && [ -n "$(ls -A "$OUT" 2>/dev/null)" ]; then
  echo "error: $OUT exists and is not empty" >&2; exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "warning: working tree has uncommitted changes; they will NOT be included (exporting $REF)" >&2
fi

mkdir -p "$OUT"
git archive --worktree-attributes --format=tar "$REF" | tar -x -C "$OUT"
echo "exported $(git rev-parse --short "$REF") -> $OUT ($(find "$OUT" -type f | wc -l | tr -d ' ') files)"

# Hard stop on files that must never be published.
forbidden="$(cd "$OUT" && find . \( -name '.env' -o -name '.env.*' ! -name '.env.example' \
  -o -path './supabase/.temp*' -o -path './.vercel*' -o -name '*.pem' -o -name '*.key' \) -print)"
if [ -n "$forbidden" ]; then
  echo "error: forbidden files in export:" >&2; echo "$forbidden" >&2; exit 1
fi

if grep -rIlE 'wojaczek27@' "$OUT" >/dev/null 2>&1; then
  echo "error: personal email found in export:" >&2
  grep -rIlE 'wojaczek27@' "$OUT" >&2; exit 1
fi

if command -v gitleaks >/dev/null; then
  gitleaks dir "$OUT" --redact --no-banner || { echo "error: gitleaks found possible secrets (see above)" >&2; exit 1; }
else
  echo "warning: gitleaks not installed; skipping secret scan" >&2
fi

# Commit as the GitHub noreply address so no personal email is published.
EMAIL="${OSS_AUTHOR_EMAIL:-}"
if [ -z "$EMAIL" ] && command -v gh >/dev/null; then
  if id="$(gh api user --jq '.id' 2>/dev/null)" && login="$(gh api user --jq '.login' 2>/dev/null)"; then
    EMAIL="${id}+${login}@users.noreply.github.com"
  fi
fi
: "${EMAIL:?set OSS_AUTHOR_EMAIL (e.g. 12345+you@users.noreply.github.com)}"
NAME="${OSS_AUTHOR_NAME:-$(git config user.name)}"

cd "$OUT"
git init -q -b main
git add -A
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Initial open source release"
echo "done: $(git log --oneline | head -1)  author=$NAME <$EMAIL>"
echo "next: review $OUT, then: git remote add origin <public-repo-url> && git push -u origin main"
