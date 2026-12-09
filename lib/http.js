// Small fetch wrapper shared by all scrapers.
const UA = "Mozilla/5.0 (cp-contest-tracker)";

async function get(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { "User-Agent": UA, ...(opts.headers || {}) },
    signal: AbortSignal.timeout(opts.timeout || 20000),
  });
  if (!res.ok && !opts.allowStatus?.includes(res.status)) throw new Error(`${url} -> HTTP ${res.status}`);
  return res;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decode(s) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}

// Simple TTL cache keyed by string; serves stale data if a refresh fails.
function cached(ttlMs) {
  const store = new Map();
  return async (key, fn, force = false) => {
    const hit = store.get(key);
    if (!force && hit && Date.now() - hit.at < ttlMs) return hit.data;
    try {
      const data = await fn();
      store.set(key, { at: Date.now(), data });
      return data;
    } catch (err) {
      if (hit && !err.notFound) return hit.data;
      throw err;
    }
  };
}

class NotFound extends Error {
  constructor(msg) { super(msg); this.notFound = true; }
}

module.exports = { get, sleep, decode, cached, NotFound };
