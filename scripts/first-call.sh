#!/usr/bin/env bash
# First CoinGecko API call: trending Solana pools. Saves a key-free example to samples/.
cd "$(dirname "$0")/.."
[ -f .env ] && { set -a; . ./.env; set +a; }
test -n "$COINGECKO_API_KEY" || { echo "COINGECKO_API_KEY not set"; exit 1; }
mkdir -p samples
PATHQ="/onchain/networks/solana/trending_pools?include=base_token,dex&duration=1h"
# the key goes in a header only; it is never written to disk or printed
curl -s -H "accept: application/json" -H "x-cg-pro-api-key: $COINGECKO_API_KEY" \
  "https://pro-api.coingecko.com/api/v3$PATHQ" > /tmp/first-call-raw.json
python3 - "$PATHQ" <<'PY'
import json, sys
raw = json.load(open('/tmp/first-call-raw.json'))
inc = {i['id']: i['attributes'] for i in raw.get('included', [])}
def trim(p):
    a = p['attributes']; b = p['relationships']['base_token']['data']['id']
    return {"name": a["name"], "dex": p['relationships']['dex']['data']['id'], "base_token": inc.get(b, {}).get("symbol"),
            "price_usd": a["base_token_price_usd"][:12], "reserve_in_usd": a["reserve_in_usd"], "volume_usd_h1": a["volume_usd"]["h1"],
            "price_change_h1_pct": a["price_change_percentage"]["h1"], "pool_created_at": a["pool_created_at"]}
out = {"request": "GET https://pro-api.coingecko.com/api/v3" + sys.argv[1],
       "header": "x-cg-pro-api-key: <YOUR_KEY>",
       "response_trimmed": {"pools_returned": len(raw["data"]), "first_3": [trim(p) for p in raw["data"][:3]]}}
json.dump(out, open('samples/first-call.json', 'w'), indent=2)
print(json.dumps(out, indent=2))
PY
rm -f /tmp/first-call-raw.json
