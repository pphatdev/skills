#!/usr/bin/env bash
# usage: upload.sh <folder> <dir> [--replace]
# Uploads every <dir>/*.webp to a GitHub repo used as an image host, at
# <folder>/<file> (for example blogs/<slug> or projects/<name>).
# Skips files that already exist unless --replace (then sends the current sha).
#
# Settings come from the environment, or from ./.env if it exists:
#   ASSETS_REPO    owner/repo of the image host (required)
#   ASSETS_BRANCH  branch to commit to (default: main)
#   ASSETS_TOKEN   a GitHub token with contents:write on that repo (required;
#                  GH_TOKEN or GITHUB_TOKEN are used if it is unset)
# The token is never printed.
set -u
FOLDER=${1%/}; DIR=$2; REPLACE=${3:-}
if [ -f ./.env ]; then set -a; . ./.env; set +a; fi
TOKEN=${ASSETS_TOKEN:-${GH_TOKEN:-${GITHUB_TOKEN:-}}}
BRANCH=${ASSETS_BRANCH:-main}
: "${ASSETS_REPO:?set ASSETS_REPO=owner/repo}"
[ -n "$TOKEN" ] || { echo "set ASSETS_TOKEN (or GH_TOKEN)" >&2; exit 1; }
API=https://api.github.com/repos/$ASSETS_REPO/contents
H=(-H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28")
BODY=$(mktemp)
for f in "$DIR"/*.webp; do
    P="$FOLDER/$(basename "$f")"
    SHA=$(curl -s "${H[@]}" "$API/$P?ref=$BRANCH" | python3 -I -c 'import json,sys
try: print(json.load(sys.stdin).get("sha",""))
except Exception: print("")')
    if [ -n "$SHA" ] && [ "$REPLACE" != "--replace" ]; then echo "EXISTS (skipped) $P"; continue; fi
    python3 -I -c 'import base64,json,sys
b={"message":("Replace " if sys.argv[3] else "Upload ")+sys.argv[1],"content":base64.b64encode(open(sys.argv[2],"rb").read()).decode(),"branch":sys.argv[4]}
if sys.argv[3]: b["sha"]=sys.argv[3]
print(json.dumps(b))' "$P" "$f" "$SHA" "$BRANCH" > "$BODY"
    for try in 1 2 3 4; do
        code=$(curl -s -o "$BODY.out" -w '%{http_code}' -X PUT "${H[@]}" -H "Content-Type: application/json" --data @"$BODY" "$API/$P")
        if [ "$code" = 201 ] || [ "$code" = 200 ]; then echo "${SHA:+RE}UPLOADED $P"; break; fi
        if [ "$code" = 409 ] || grep -q "but expected" "$BODY.out"; then sleep $((try * 2)); continue; fi
        echo "FAILED $code $P: $(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1])).get("message"))' "$BODY.out")"; break
    done
done
rm -f "$BODY" "$BODY.out"
echo "URL: https://raw.githubusercontent.com/$ASSETS_REPO/$BRANCH/$FOLDER/<file>"
