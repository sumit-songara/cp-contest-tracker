// Public profile stats for a handle on each platform, normalized to:
// { platform, handle, url, name, rating, maxRating, rank, contests, solved,
//   history: [{ t (ms), rating, name }],
//   times: [epoch sec, ...]          // individual submissions (CF, AtCoder), last year
//   days:  { "YYYY-MM-DD": count }   // pre-aggregated daily counts (LeetCode UTC, CodeChef) }
const { get, sleep, cached, NotFound } = require("./http");

const YEAR = 366 * 86400;
const nowSec = () => Math.floor(Date.now() / 1000);

// Accept a bare handle or a pasted profile URL.
const URL_PATTERNS = {
  codeforces: /codeforces\.com\/profile\/([^/?#]+)/i,
  atcoder: /atcoder\.jp\/users\/([^/?#]+)/i,
  codechef: /codechef\.com\/users\/([^/?#]+)/i,
  leetcode: /leetcode\.com\/(?:u\/)?([^/?#]+)/i,
};
function normalizeHandle(platform, input) {
  let h = String(input || "").trim();
  const m = h.match(URL_PATTERNS[platform]);
  if (m) h = decodeURIComponent(m[1]);
  h = h.replace(/^@/, "");
  if (!/^[A-Za-z0-9_.\-]{1,40}$/.test(h)) return null;
  return h;
}

// ---------- Codeforces ----------
async function cfApi(method, params) {
  const url = `https://codeforces.com/api/${method}?${new URLSearchParams(params)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const data = await (await get(url, { allowStatus: [400] })).json();
    if (data.status === "OK") return data.result;
    if (/not found/i.test(data.comment)) throw new NotFound("Codeforces user not found");
    if (/limit exceeded/i.test(data.comment)) { await sleep(2100); continue; }
    throw new Error(`Codeforces: ${data.comment}`);
  }
  throw new Error("Codeforces: rate limited, try again shortly");
}

async function codeforces(handle) {
  const [info] = await cfApi("user.info", { handles: handle });
  const rating = await cfApi("user.rating", { handle: info.handle });
  const subs = await cfApi("user.status", { handle: info.handle });
  const since = nowSec() - YEAR;
  const solved = new Set(
    subs.filter((s) => s.verdict === "OK").map((s) => `${s.problem.contestId}-${s.problem.index}`)
  );
  return {
    platform: "codeforces",
    handle: info.handle,
    url: `https://codeforces.com/profile/${info.handle}`,
    name: [info.firstName, info.lastName].filter(Boolean).join(" ") || null,
    rating: info.rating ?? null,
    maxRating: info.maxRating ?? null,
    rank: info.rank || "unrated",
    contests: rating.length,
    solved: solved.size,
    history: rating.map((r) => ({ t: r.ratingUpdateTimeSeconds * 1000, rating: r.newRating, name: r.contestName })),
    times: subs.map((s) => s.creationTimeSeconds).filter((t) => t >= since),
  };
}

// ---------- AtCoder ----------
const AC_COLORS = [[2800, "Red"], [2400, "Orange"], [2000, "Yellow"], [1600, "Blue"], [1200, "Cyan"], [800, "Green"], [400, "Brown"], [0, "Gray"]];

async function atcoder(handle) {
  const page = await get(`https://atcoder.jp/users/${encodeURIComponent(handle)}`, { allowStatus: [404] });
  if (page.status === 404) throw new NotFound("AtCoder user not found");
  const html = await page.text();
  const canonical = html.match(/class="username"><span[^>]*>([^<]+)<\/span>/)?.[1] || handle;

  const hist = await (await get(`https://atcoder.jp/users/${encodeURIComponent(canonical)}/history/json`)).json();
  const rated = hist.filter((h) => h.IsRated);
  const rating = rated.length ? rated[rated.length - 1].NewRating : null;

  // Submissions come from the community AtCoder Problems API (500 per page, be polite).
  const times = [];
  let from = nowSec() - YEAR;
  for (let page = 0; page < 30; page++) {
    const url = `https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions?user=${encodeURIComponent(canonical)}&from_second=${from}`;
    const batch = await (await get(url, { headers: { "Accept-Encoding": "gzip" } })).json();
    for (const s of batch) times.push(s.epoch_second);
    if (batch.length < 500) break;
    from = batch[batch.length - 1].epoch_second + 1;
    await sleep(1000);
  }
  let solved = null;
  try {
    solved = (await (await get(`https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_rank?user=${encodeURIComponent(canonical)}`)).json()).count;
  } catch { /* optional */ }

  return {
    platform: "atcoder",
    handle: canonical,
    url: `https://atcoder.jp/users/${canonical}`,
    name: null,
    rating,
    maxRating: rated.length ? Math.max(...rated.map((h) => h.NewRating)) : null,
    rank: rating == null ? "unrated" : AC_COLORS.find(([min]) => rating >= min)[1],
    contests: rated.length,
    solved,
    history: rated.map((h) => ({ t: Date.parse(h.EndTime), rating: h.NewRating, name: h.ContestName })),
    times,
  };
}

// ---------- CodeChef (profile page scrape) ----------
function ccStars(r) {
  if (r == null) return "unrated";
  const s = r >= 2500 ? 7 : r >= 2200 ? 6 : r >= 2000 ? 5 : r >= 1800 ? 4 : r >= 1600 ? 3 : r >= 1400 ? 2 : 1;
  return `${s}★`;
}

async function codechef(handle) {
  const res = await get(`https://www.codechef.com/users/${encodeURIComponent(handle)}`, {
    redirect: "manual",
    allowStatus: [301, 302, 404],
  });
  if (res.status !== 200) throw new NotFound("CodeChef user not found");
  const html = await res.text();
  const num = (re) => { const m = html.match(re); return m ? Number(m[1]) : null; };
  const json = (re) => { try { return JSON.parse(html.match(re)?.[1] || "[]"); } catch { return []; } };

  const allRating = json(/var all_rating = (\[[\s\S]*?\]);/);
  const daily = json(/var userDailySubmissionsStats = (\[[\s\S]*?\]);/);
  const rating = num(/class="rating-number">\s*(\d+)/);
  const days = {};
  for (const d of daily) {
    const [y, m, dd] = d.date.split("-");
    days[`${y}-${m.padStart(2, "0")}-${dd.padStart(2, "0")}`] = Number(d.value) || 0;
  }
  return {
    platform: "codechef",
    handle,
    url: `https://www.codechef.com/users/${handle}`,
    name: html.match(/<h1 class="h2-style">([^<]+)/)?.[1]?.trim() || null,
    rating,
    maxRating: num(/Highest Rating (\d+)/),
    rank: ccStars(rating),
    contests: num(/Contests Participated:\s*<b>(\d+)/) ?? allRating.length,
    solved: num(/Total Problems Solved:\s*(\d+)/),
    history: allRating.map((r) => ({
      t: Date.parse(r.end_date.replace(" ", "T") + "+05:30"),
      rating: Number(r.rating),
      name: r.name,
    })),
    days,
  };
}

// ---------- LeetCode ----------
const LC_QUERY = `query($u: String!) {
  matchedUser(username: $u) {
    username
    profile { realName }
    submitStats { acSubmissionNum { difficulty count } }
    userCalendar { submissionCalendar }
  }
  userContestRanking(username: $u) { rating attendedContestsCount topPercentage badge { name } }
  userContestRankingHistory(username: $u) { attended rating contest { title startTime } }
}`;

async function leetcode(handle) {
  const res = await get("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://leetcode.com" },
    body: JSON.stringify({ query: LC_QUERY, variables: { u: handle } }),
  });
  const { data } = await res.json();
  const u = data?.matchedUser;
  if (!u) throw new NotFound("LeetCode user not found");
  const rank = data.userContestRanking;
  const history = (data.userContestRankingHistory || [])
    .filter((h) => h.attended)
    .map((h) => ({ t: h.contest.startTime * 1000, rating: Math.round(h.rating), name: h.contest.title }));
  const days = {};
  const cal = JSON.parse(u.userCalendar?.submissionCalendar || "{}");
  for (const [ts, n] of Object.entries(cal)) days[new Date(ts * 1000).toISOString().slice(0, 10)] = n;

  return {
    platform: "leetcode",
    handle: u.username,
    url: `https://leetcode.com/u/${u.username}`,
    name: u.profile?.realName || null,
    rating: rank ? Math.round(rank.rating) : null,
    maxRating: history.length ? Math.max(...history.map((h) => h.rating)) : null,
    rank: rank?.badge?.name || (rank ? `Top ${rank.topPercentage}%` : "unrated"),
    contests: rank?.attendedContestsCount ?? 0,
    solved: u.submitStats?.acSubmissionNum?.find((x) => x.difficulty === "All")?.count ?? null,
    history,
    days,
  };
}

const FETCHERS = { codeforces, atcoder, codechef, leetcode };
const PLATFORMS = Object.keys(FETCHERS);
const cache = cached(30 * 60 * 1000);

function profile(platform, handle, force = false) {
  return cache(`${platform}:${handle.toLowerCase()}`, async () => ({
    ...(await FETCHERS[platform](handle)),
    fetchedAt: Date.now(),
  }), force);
}

module.exports = { PLATFORMS, normalizeHandle, profile };
