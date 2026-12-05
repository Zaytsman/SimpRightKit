#!/usr/bin/env bash
# simpright upgrade's E2E case. A copy of SimpRightTemplate at an older tag gets this kit's packages, packed from the
# working tree, and apply, as a kit upgrade's pull request does in a project; then upgrade moves its core files to the
# tag in e2e/template.json, after a dry run that must write nothing. The checks: simpright.yml names the new tag,
# doctor passes online (its template check reads the new tag's core files from GitHub), the typecheck and the scenario
# validator pass, and a second upgrade has nothing to do. The E2E workflow runs it; it runs here too (Git Bash on
# Windows):
#
#   bash e2e/upgrade-case.sh <older tag>
#
# Environment: WORK, TARBALLS and KIT_REF, as in e2e/init-case.sh.
set -Eeuo pipefail
usage='usage: bash e2e/upgrade-case.sh <older tag of SimpRightTemplate, e.g. v0.4.0>'
FROM=${1:?$usage}
KIT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
LABEL="upgrade ($FROM)"
# shellcheck source=e2e/lib.sh
source "$KIT/e2e/lib.sh"
trap 'fail "this command failed: $BASH_COMMAND"' ERR

TO=$(json "$KIT/e2e/template.json" .tag)
[ "$FROM" != "$TO" ] || fail "$FROM is the tag the case upgrades to (e2e/template.json): give an older one."
pack_kit
template_copy "$WORK/upgrade-$FROM" "$FROM"

step "apply, as after a kit upgrade"
apply_kit "upgrade-$FROM"

step "upgrade --dry-run, which must write nothing"
before=$(snapshot)
npx --no-install simpright upgrade --template "$TO" --dry-run
unchanged_since "$before" "upgrade --dry-run changed the project"

step "upgrade to $TO"
npx --no-install simpright upgrade --template "$TO"
grep -qE "^template: $TO( |$)" simpright.yml || fail "simpright.yml doesn't name $TO after the upgrade."

step "doctor, online: the core files are $TO's"
npx --no-install simpright doctor

step "The typecheck"
npm run typecheck

step "The scenario validator"
npx --no-install simpright-scenarios validate

step "upgrade again, which has nothing to do"
before=$(snapshot)
npx --no-install simpright upgrade --template "$TO" | tee "$WORK/upgrade-$FROM-again.log"
grep -q 'nothing to do' "$WORK/upgrade-$FROM-again.log" || fail "a second upgrade found something to do"
unchanged_since "$before" "a second upgrade changed the project"

done_steps
echo "upgrade ($FROM to $TO): every check passed."
