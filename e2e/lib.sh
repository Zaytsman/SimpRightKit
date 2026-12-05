# What the E2E case scripts share (e2e/init-case.sh, e2e/upgrade-case.sh): a log step per stage, failing with a
# message, paths as npm takes them, JSON values, the project's files as a tree hash, the kit's packages packed into
# tarballs, and a copy of SimpRightTemplate at a tag with those tarballs installed. A script sets KIT (the kit's folder)
# and LABEL (how its log and failures name the case), sources this file, then sets its ERR trap:
#
#   trap 'fail "this command failed: $BASH_COMMAND"' ERR

# GitHub Actions folds each step's output in the log; elsewhere each step gets a header line.
open_group=false
step() {
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    if $open_group; then echo '::endgroup::'; fi
    echo "::group::$*"
    open_group=true
  else
    printf '\n=== %s: %s\n' "$LABEL" "$*"
  fi
}
fail() {
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    if $open_group; then echo '::endgroup::'; open_group=false; fi
    echo "::error title=$LABEL::$*"
  else
    echo "FAILED ($LABEL): $*" >&2
  fi
  exit 1
}
# Closes the last log group.
done_steps() { if $open_group; then echo '::endgroup::'; fi; }

# A path as npm and Node take it: Git Bash's /c/... becomes C:/... on Windows.
native() { if command -v cygpath > /dev/null; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
# A value from a JSON file: json <file> <property access, e.g. .tag>.
json() { node -p "require(process.argv[1])$2" "$(native "$1")"; }
# The project's files as git sees them (ignored ones left out), as a tree hash: what a command must not change.
snapshot() { git -c core.safecrlf=false add --all && git write-tree; }
# Fails with `message` when the project's files differ from the snapshot `before`, and lists the files that changed.
unchanged_since() {
  local now
  now=$(snapshot)
  if [ "$now" != "$1" ]; then
    git --no-pager diff --stat "$1" "$now"
    fail "$2"
  fi
}

WORK=${WORK:-${RUNNER_TEMP:-${TMPDIR:-/tmp}}/simpright-e2e}
mkdir -p "$WORK"
VERSION=$(json "$KIT/packages/simpright/package.json" .version)
KIT_REF=${KIT_REF:-$(git -C "$KIT" rev-parse HEAD)}
REPOSITORY=$(json "$KIT/e2e/template.json" .repository)

# Builds the kit and packs its three packages into WORK/tarballs, unless TARBALLS names a folder that has them.
pack_kit() {
  if [ -n "${TARBALLS:-}" ]; then return; fi
  TARBALLS=$WORK/tarballs
  step "Build and pack the kit's packages ($VERSION)"
  rm -rf "$TARBALLS"
  mkdir -p "$TARBALLS"
  (cd "$KIT" && npm run build && npm pack --workspaces --ignore-scripts --loglevel=warn --pack-destination "$(native "$TARBALLS")")
}

# template_copy <folder> <tag>: a fresh clone of SimpRightTemplate at the tag in <folder>, made the current folder, with
# the kit's three packages from the tarballs and npm install run.
template_copy() {
  local folder=$1 tag=$2 name tarball
  step "SimpRightTemplate $tag, with kit $VERSION from the tarballs (its actions at ${KIT_REF:0:7})"
  rm -rf "$folder"
  git clone --quiet --depth 1 --branch "$tag" -c advice.detachedHead=false "https://github.com/$REPOSITORY.git" "$folder"
  cd "$folder"
  # All three, the portal too: apply leaves a kit package installed from a file: spec alone, while one it added at the
  # kit's version would come from npm, which doesn't have a release branch's version yet.
  for name in simpright @simpright/scenarios @simpright/portal; do
    tarball=$TARBALLS/$(printf '%s' "${name#@}" | tr / -)-$VERSION.tgz
    [ -f "$tarball" ] || fail "No tarball $tarball: build and pack the kit, or point TARBALLS at the right folder."
    npm pkg set "devDependencies.$name=file:$(native "$tarball")"
  done
  npm install --ignore-scripts --no-audit --no-fund
}

# apply_kit <log name>: simpright apply, pinned to KIT_REF, then npm install when it says the packages changed.
apply_kit() {
  npx --no-install simpright apply --kit-ref "$KIT_REF" | tee "$WORK/$1-apply.log"
  if grep -q 'Then run npm install' "$WORK/$1-apply.log"; then npm install --ignore-scripts --no-audit --no-fund; fi
}
