#!/usr/bin/env bash
# Turns the scenario submitted in an issue into a pull request: the submit-scenario action.
#
# Usage: submit-scenario.sh
#
# Runs in GitHub Actions on an `issues` event, in the project's folder after npm ci, with the pull request's base
# checked out, GH_TOKEN and BASE set. simpright-scenarios add (@simpright/scenarios, installed in the project) checks the
# request and writes the files; request.mjs reads the issue and writes the texts. The issue is untrusted text: it only
# travels in files and quoted variables, and nothing in it is run.
#
# The pull request's branch, scenario/<ID>, reserves the ID: it's pushed only if it doesn't exist yet.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
LABEL=needs-info
# Open pull requests one person without write access can have; more requests wait.
MAX_OPEN=5
export GH_REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"
RUN_URL="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID:-}"

# The issue as it is now: the event has it as it was when this run was queued, and an earlier run may have handled it since.
NUMBER="$(node "$HERE/request.mjs" number "$GITHUB_EVENT_PATH")"
gh api "repos/$GITHUB_REPOSITORY/issues/$NUMBER" > "$WORK/issue.json"
node "$HERE/request.mjs" read "$WORK"
if [ "$(cat "$WORK/state")" != open ]; then
  echo "Issue $NUMBER is closed: nothing to do."
  exit 0
fi
FILE="$(cat "$WORK/file")"

# Says something on the issue, in one comment that the next check of the same issue updates.
say() {
  gh issue comment "$NUMBER" --body-file "$1" --edit-last --create-if-none > /dev/null
}

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git remote set-url origin "https://x-access-token:${GH_TOKEN:?GH_TOKEN is not set}@github.com/${GITHUB_REPOSITORY}.git"

if [ "$(cat "$WORK/trusted")" != true ]; then
  gh pr list --state open --limit 500 --json headRefName,body,isCrossRepository > "$WORK/pulls.json"
  if [ "$(node "$HERE/request.mjs" count "$WORK")" -ge "$MAX_OPEN" ]; then
    printf 'You have %s scenarios waiting for a review, the most one person can have. Once one is merged or closed, edit this issue and it is checked again.\n' "$MAX_OPEN" > "$WORK/comment.md"
    say "$WORK/comment.md"
    echo "The author has $MAX_OPEN open requests: this one waits."
    exit 0
  fi
fi

BASE_COMMIT="$(git rev-parse HEAD)"
BRANCH=
for attempt in 1 2 3; do
  # The IDs of the requests that aren't merged yet.
  TAKEN="$(git ls-remote --heads origin 'refs/heads/scenario/*' | sed 's|.*refs/heads/scenario/||' | paste -sd, -)"
  status=0
  npx --no-install simpright-scenarios add --file="${FILE:-none}" --request="$WORK/request.yml" --taken="$TAKEN" --json > "$WORK/result.json" || status=$?
  case "$status" in
    0) ;;
    1)
      node "$HERE/request.mjs" refuse "$WORK"
      gh label create "$LABEL" --description "Waiting for the author to fix the request" --color D4C5F9 > /dev/null 2>&1 || true # it may exist
      gh issue edit "$NUMBER" --add-label "$LABEL" > /dev/null
      say "$WORK/comment.md"
      echo "The request has a mistake: the issue says what to fix."
      exit 0
      ;;
    *)
      # Not the author's fault: the project didn't pass its own validation before the request, or the command failed.
      cat "$WORK/result.json"
      echo "::error::The request wasn't checked: the project on $BASE doesn't pass simpright-scenarios validate. Fix it there, then run this again."
      exit 1
      ;;
  esac

  node "$HERE/request.mjs" accept "$WORK"
  ID="$(cat "$WORK/id")"
  # The scenario's file, and simpright.yml when the request brought a new area.
  git add -- "$FILE" simpright.yml
  git commit -q -m "Add scenario $ID" -m "Requested in issue $NUMBER."
  if git push --force-with-lease="refs/heads/scenario/$ID:" origin "HEAD:refs/heads/scenario/$ID"; then
    BRANCH="scenario/$ID"
    break
  fi
  echo "Couldn't push scenario/$ID (attempt $attempt): another request may have taken the ID."
  git reset -q --hard "$BASE_COMMIT"
done
if [ -z "$BRANCH" ]; then
  echo "::error::Couldn't push a branch for the request after 3 attempts."
  exit 1
fi

if ! URL="$(gh pr create --base "$BASE" --head "$BRANCH" --title "$(cat "$WORK/title")" --body-file "$WORK/body.md" 2> "$WORK/pr-error")"; then
  cat "$WORK/pr-error" >&2
  git push -q origin --delete "$BRANCH"
  printf 'The scenario is fine, but its pull request could not be opened. That is for a maintainer to fix: [what went wrong](%s).\n' "$RUN_URL" > "$WORK/comment.md"
  say "$WORK/comment.md"
  echo "::error::GitHub refused the pull request. Turn on Settings > Actions > General > \"Allow GitHub Actions to create and approve pull requests\", then run this again."
  exit 1
fi

[ "$(cat "$WORK/flagged")" = true ] && gh issue edit "$NUMBER" --remove-label "$LABEL" > /dev/null
printf 'Thank you! %s is in %s, for a maintainer to review.\n' "$ID" "$URL" > "$WORK/comment.md"
gh issue comment "$NUMBER" --body-file "$WORK/comment.md" > /dev/null
gh issue close "$NUMBER" --reason completed > /dev/null
echo "Opened $URL for issue $NUMBER."
