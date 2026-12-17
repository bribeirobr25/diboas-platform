# etf-commit.sh — commit and push the ETF collection's changes to the store (plan MP-5 §3.3).
#
# Run from the analytics checkout, after `source apps/web/scripts/market-data/git-auth.sh`:
#   bash ../apps/web/scripts/market-data/etf-commit.sh "<commit subject>"
#
# Stages market/etf only, runs the commit guard scoped to it (`--only market/etf/`), commits as
# the bot, guards every commit of origin/main..HEAD one by one, and pushes HEAD:main (never
# forced). A rejected push is fetched and rebased, and guarded again before the next of three
# tries. On success it prints `pushed=<full sha>`, the commit now on the store's main; with
# nothing to commit, the current origin/main. The workflow calls it
# twice: the pull (commit A) is pushed before the summary is computed, so the summary's
# `ledger_commit` always names a commit that is already on main (reviews C-2, G-2, S-4).
set -euo pipefail
subject="${1:?commit subject}"
GUARD=../apps/web/scripts/market-data/commit-guard.mjs
# GitHub's runners have no git identity: every commit and rebase needs these.
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_COMMITTER_NAME='github-actions[bot]'
export GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
# -f: the store's .gitignore may ignore names such as logs/. Nothing written yet (the start row
# failed on the store's first ETF run): nothing to stage, and git would refuse the pathspec.
if [ -n "$(ls -A market/etf 2>/dev/null)" ]; then git add -A -f market/etf; fi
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
  # every commit this push would add, one by one, before EVERY push: a stray local commit, or a
  # rebased one, is checked against the parent it now has (a combined diff could hide a line
  # removed in one commit and put back in the next)
  node "$GUARD" --only market/etf/ --range origin/main..HEAD
  if git push --quiet origin HEAD:main; then
    # the push landed: a failed fetch is retried, never read as a failed push
    for f in 1 2 3; do git fetch --quiet origin main && break; [ "$f" = 3 ] && exit 1; sleep 5; done
    git merge-base --is-ancestor HEAD origin/main || { echo "pushed commit is not on main"; exit 1; }
    echo "pushed=$(git rev-parse HEAD)"
    exit 0
  fi
  echo "push rejected (attempt $attempt); rebasing onto the moved main"
  git fetch --quiet origin main
  git rebase --quiet origin/main
done
echo "push failed three times"
exit 1
