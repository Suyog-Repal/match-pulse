#!/usr/bin/env bash
# Release version rules for Match Pulse. Used by .github/workflows/release.yml; run --self-test locally too.
#
#   release-version.sh parse <tag>                 key=value lines for $GITHUB_OUTPUT
#   release-version.sh is-latest <tag> [tag ...]   "true" if <tag> is stable and no other stable tag is higher
#   release-version.sh --self-test                 check every rule below
#
# Accepted tags: vX.Y.Z (stable), vX.Y.Z-beta.N, vX.Y.Z-rc.N.
# Android versionCode = X*1,000,000 + Y*10,000 + Z*100 + stage, where stage is N for beta (1-39),
# 40+N for RC (41-79) and 99 for stable. Every value outside those limits is rejected rather than
# allowed to produce a versionCode that collides with, or sorts below, another version.
set -euo pipefail

readonly MAX_MAJOR=2099 # keeps versionCode below Google Play's limit of 2,100,000,000
readonly MAX_MINOR=99
readonly MAX_PATCH=99
readonly MAX_PRE=39
readonly TAG_RE='^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-(beta|rc)\.([1-9][0-9]*))?$'

fail() {
  echo "release-version: $*" >&2
  return 1
}

# parse <tag>: prints tag, version, base, channel, prerelease and version_code, or fails with a reason.
parse() {
  local tag=${1-}
  if [[ ! $tag =~ $TAG_RE ]]; then
    fail "'$tag' is not a release tag: use vX.Y.Z, vX.Y.Z-beta.N or vX.Y.Z-rc.N"
    return 1
  fi
  local major=${BASH_REMATCH[1]} minor=${BASH_REMATCH[2]} patch=${BASH_REMATCH[3]}
  local kind=${BASH_REMATCH[5]} num=${BASH_REMATCH[6]}
  # Length checks first, so huge numbers never reach shell arithmetic.
  if ((${#major} > 4 || 10#$major > MAX_MAJOR)); then fail "major $major is above $MAX_MAJOR"; return 1; fi
  if ((${#minor} > 2 || 10#$minor > MAX_MINOR)); then fail "minor $minor is above $MAX_MINOR"; return 1; fi
  if ((${#patch} > 2 || 10#$patch > MAX_PATCH)); then fail "patch $patch is above $MAX_PATCH"; return 1; fi

  local channel=stable prerelease=false stage=99
  if [[ -n $kind ]]; then
    if ((${#num} > 2 || 10#$num > MAX_PRE)); then fail "$kind number $num is above $MAX_PRE"; return 1; fi
    channel=$kind
    prerelease=true
    if [[ $kind == beta ]]; then stage=$((10#$num)); else stage=$((40 + 10#$num)); fi
  fi

  local base="$major.$minor.$patch"
  echo "tag=$tag"
  echo "version=${tag#v}"
  echo "base=$base"
  echo "channel=$channel"
  echo "prerelease=$prerelease"
  echo "version_code=$((10#$major * 1000000 + 10#$minor * 10000 + 10#$patch * 100 + stage))"
}

# Prints major*1e4+minor*1e2+patch style key for comparing stable versions (all parts are < 10,000).
stable_key() {
  local tag=$1
  [[ $tag =~ $TAG_RE ]] || return 1
  [[ -z ${BASH_REMATCH[4]} ]] || return 1
  printf '%04d%04d%04d\n' "$((10#${BASH_REMATCH[1]}))" "$((10#${BASH_REMATCH[2]}))" "$((10#${BASH_REMATCH[3]}))"
}

# is-latest <tag> [other tags...]: true only for a stable tag that no other stable tag outranks.
# Tags that are not release tags (or are pre-releases) are ignored.
is_latest() {
  local tag=$1
  shift
  local mine
  if ! mine=$(stable_key "$tag"); then
    echo false
    return 0
  fi
  local other key
  for other in "$@"; do
    key=$(stable_key "$other") || continue
    if [[ $key > $mine ]]; then
      echo false
      return 0
    fi
  done
  echo true
}

self_test() {
  local failures=0 out

  expect_parse() { # <tag> <expected version_code> <expected channel> <expected prerelease>
    if ! out=$(parse "$1" 2>&1); then
      echo "FAIL $1: rejected: $out"
      failures=$((failures + 1))
      return
    fi
    local want="version_code=$2"$'\n'"channel=$3"$'\n'"prerelease=$4" line
    while IFS= read -r line; do
      if ! grep -qx -- "$line" <<<"$out"; then
        echo "FAIL $1: expected $line, got: $(tr '\n' ' ' <<<"$out")"
        failures=$((failures + 1))
        return
      fi
    done <<<"$want"
    echo "ok   $1 -> $2 ($3)"
  }

  expect_reject() { # <tag> <why>
    if out=$(parse "$1" 2>&1); then
      echo "FAIL $1 should be rejected ($2) but parsed: $(tr '\n' ' ' <<<"$out")"
      failures=$((failures + 1))
    else
      echo "ok   rejects '$1' ($2)"
    fi
  }

  expect_latest() { # <expected> <tag> [others...]
    local want=$1
    shift
    local got
    got=$(is_latest "$@")
    if [[ $got == "$want" ]]; then
      echo "ok   is-latest $* -> $got"
    else
      echo "FAIL is-latest $*: expected $want, got $got"
      failures=$((failures + 1))
    fi
  }

  # Valid tags and their versionCodes
  expect_parse v0.1.0 10099 stable false
  expect_parse v1.2.3 1020399 stable false
  expect_parse v1.2.3-beta.1 1020301 beta true
  expect_parse v1.2.3-beta.39 1020339 beta true
  expect_parse v1.2.3-rc.1 1020341 rc true
  expect_parse v1.2.3-rc.39 1020379 rc true
  expect_parse v0.0.0-beta.1 1 beta true
  expect_parse v0.99.99 999999 stable false
  expect_parse v2099.99.99 2099999999 stable false

  # Format
  expect_reject "" "empty"
  expect_reject 1.2.3 "no v prefix"
  expect_reject v1.2 "two parts"
  expect_reject v1.2.3.4 "four parts"
  expect_reject v01.2.3 "leading zero"
  expect_reject v1.02.3 "leading zero"
  expect_reject v1.2.3-alpha.1 "unknown pre-release"
  expect_reject v1.2.3-beta "pre-release without a number"
  expect_reject v1.2.3-beta.0 "pre-release number 0"
  expect_reject v1.2.3-beta.01 "pre-release leading zero"
  expect_reject v1.2.3-RC.1 "upper case"
  expect_reject v1.2.3+build.5 "build metadata"
  expect_reject "v1.2.3 " "trailing space"
  # shellcheck disable=SC2016 # the literal text is the point: it must be rejected, never run
  expect_reject 'v1.2.3$(id)' "shell characters"

  # Limits
  expect_reject v1.100.0 "minor above 99"
  expect_reject v1.2.100 "patch above 99"
  expect_reject v1.2.3-beta.40 "beta above 39"
  expect_reject v1.2.3-rc.40 "RC above 39"
  expect_reject v1.2.3-beta.999999999999999999999 "huge beta"
  expect_reject v2100.0.0 "major above 2099"
  expect_reject v99999999999999999999.0.0 "huge major"

  # versionCode always increases along the release order
  local ordered=(v0.1.0-beta.1 v0.1.0-beta.39 v0.1.0-rc.1 v0.1.0-rc.39 v0.1.0 v0.1.1-beta.1 v0.1.1 v0.2.0 v1.0.0-rc.1 v1.0.0 v1.99.99 v2.0.0)
  local prev=-1 code t
  for t in "${ordered[@]}"; do
    code=$(parse "$t" | sed -n 's/^version_code=//p')
    if ((code <= prev)); then
      echo "FAIL versionCode of $t ($code) is not above the previous one ($prev)"
      failures=$((failures + 1))
    fi
    prev=$code
  done
  echo "ok   versionCode increases across ${#ordered[@]} ordered tags"

  # Latest
  expect_latest true v1.0.0
  expect_latest true v1.0.0 v0.9.0 v1.0.0
  expect_latest true v1.10.0 v1.9.0 v1.2.0
  expect_latest false v1.0.1 v1.1.0
  expect_latest false v1.1.0-rc.1 v1.0.0
  expect_latest false v1.0.0-beta.2
  expect_latest true v1.1.0 v2.0.0-beta.1 not-a-tag v1.0.0
  expect_latest true v0.10.0 v0.9.99

  if ((failures > 0)); then
    echo "$failures self-test(s) failed" >&2
    return 1
  fi
  echo "all self-tests passed"
}

case ${1-} in
  parse) parse "${2-}" ;;
  is-latest)
    shift
    is_latest "$@"
    ;;
  --self-test) self_test ;;
  *)
    echo "usage: $0 parse <tag> | is-latest <tag> [tag ...] | --self-test" >&2
    exit 2
    ;;
esac
