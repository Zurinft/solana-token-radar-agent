// Plain JSON-RPC against Solana mainnet (no key needed on the public endpoint).
const RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
export const customRpc = !!process.env.SOLANA_RPC_URL;
export const rpcStats = { calls: 0, limited: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function rpc(method, params, { retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    rpcStats.calls++;
    let res, text;
    try {
      res = await fetch(RPC, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(20000),
      });
      text = await res.text();
    } catch (err) {
      if (attempt < retries) { await sleep(800); continue; }
      throw new Error(`Solana RPC ${method} failed: ${err.message}`);
    }
    let j = null;
    try { j = JSON.parse(text); } catch { /* non-JSON */ }
    const limited = res.status === 429 || j?.error?.code === 429;
    if (limited) {
      rpcStats.limited++;
      if (attempt < retries) { await sleep(1200 * (attempt + 1)); continue; }
      throw Object.assign(new Error(`Solana RPC ${method} rate-limited`), { limited: true });
    }
    if (j?.error) throw new Error(`Solana RPC ${method}: ${j.error.message}`);
    if (!j) throw new Error(`Solana RPC ${method}: bad response (${res.status})`);
    return j.result;
  }
}

const TOKEN_2022 = 'spl-token-2022';

// One batched call for every mint: authorities, supply, decimals, Token-2022 extensions.
export async function getMints(mints) {
  const out = {};
  for (let i = 0; i < mints.length; i += 100) {
    const chunk = mints.slice(i, i + 100);
    const r = await rpc('getMultipleAccounts', [chunk, { encoding: 'jsonParsed' }]);
    chunk.forEach((m, k) => {
      const v = r.value[k];
      const info = v?.data?.parsed?.info;
      if (!v || v.data?.parsed?.type !== 'mint' || !info) { out[m] = { found: false }; return; }
      out[m] = {
        found: true,
        program: v.data.program,
        token2022: v.data.program === TOKEN_2022,
        decimals: info.decimals,
        supply: Number(info.supply) / 10 ** info.decimals,
        mintAuthority: info.mintAuthority || null,
        freezeAuthority: info.freezeAuthority || null,
        extensions: (info.extensions || []).map((x) => x.extension),
        extensionState: Object.fromEntries((info.extensions || []).map((x) => [x.extension, x.state])),
      };
    });
  }
  return out;
}

// Largest token accounts for a mint. Heavily rate-limited on the public endpoint.
export async function getLargest(mint, supply) {
  const r = await rpc('getTokenLargestAccounts', [mint], { retries: 1 });
  const accts = (r.value || []).map((a) => ({
    account: a.address,
    amount: Number(a.uiAmount ?? a.uiAmountString),
    pct: supply ? (Number(a.uiAmount) / supply) * 100 : null,
  }));
  return {
    accounts: accts.slice(0, 10),
    top1Pct: accts[0]?.pct ?? null,
    top5Pct: accts.slice(0, 5).reduce((s, a) => s + (a.pct || 0), 0),
  };
}
