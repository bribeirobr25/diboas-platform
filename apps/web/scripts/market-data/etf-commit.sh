# etf-commit.sh — commit and push the ETF collection's changes to the store (plan MP-5 §3.3).
#
# Run from the analytics checkout, after `source apps/web/scripts/market-data/git-auth.sh`:
#   bash ../apps/web/scripts/market-data/etf-commit.sh "<commit subject>"
#
# Stages market/etf only, runs the commit guard scoped to it (`--only market/etf/`), commits as
# the bot, and pushes HEAD:main (never forced). A rejected push is fetched, rebased and
# re-guarded COMMIT BY COMMIT, three tries. On success it prints `pushed=<full sha>`, the commit
# now on the store's main; with nothing to commit, the current origin/main. The workflow calls it
# twice: the pull (commit A) is pushed before the summary is computed, so the summary's
# `ledger_commit` always names a commit that is already on main (reviews C-2, G-2, S-4).
set -euo pipefail
subject="${1:?commit subject}"
GUARD=../apps/web/scripts/market-data/commit-guard.mjs
# GitHub's runners have no git identity: every commit and rebase needs these.
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_COMMITTER_NAME='github-actions[bot]'
export GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
# -f: the store's .gitignore may ignore names such as logs/
git add -A -f market/etf
node "$GUARD" --only market/etf/
if git diff --cached --quiet; then
  git fetch --quiet origin main
  echo "nothing new"
  echo "pushed=$(git rev-parse origin/main)"
  exit 0
fi
git commit --quiet -m "$subject" \
  -m "Run: ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}"
for attempt in 1 2 3; do
  if git push --quiet origin HEAD:main; then
    git fetch --quiet origin main
    git merge-base --is-ancestor HEAD origin/main || { echo "pushed commit is not on main"; exit 1; }
    echo "pushed=$(git rev-parse HEAD)"
    exit 0
  fi
  echo "push rejected (attempt $attempt); rebasing onto the moved main"
  git fetch --quiet origin main
  git rebase --quiet origin/main
  node "$GUARD" --only market/etf/ --range origin/main..HEAD
done
echo "push failed three times"
exit 1
