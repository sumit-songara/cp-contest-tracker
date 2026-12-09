// Upcoming contests from Codeforces, AtCoder, CodeChef and LeetCode, normalized to
// { platform, id, name, tags[], start (ms), duration (sec), url }.
const { get, decode, cached } = require("./http");

// ---------- Codeforces ----------
function cfTags(name) {
  const n = name.toLowerCase();
  if (n.includes("educational")) return ["Educational"];
  if (n.includes("global round")) return ["Global"];
  if (/div\.?\s*1\s*\+\s*div\.?\s*2/.test(n)) return ["Div. 1 + 2"];
  const tags = [];
  for (const d of [1, 2, 3, 4]) {
    if (new RegExp(`div\\.?\\s*${d}(?!\\d)`).test(n)) tags.push(`Div. ${d}`);
  }
  return tags.length ? tags : ["Other"];
}

async function codeforces() {
  const data = await (await get("https://codeforces.com/api/contest.list?gym=false")).json();
  if (data.status !== "OK") throw new Error("Codeforces API error");
  return data.result
    .filter((c) => c.phase === "BEFORE" || c.phase === "CODING")
    .map((c) => ({
      platform: "codeforces",
      id: String(c.id),
      name: c.name,
      tags: cfTags(c.name),
      start: c.startTimeSeconds * 1000,
      duration: c.durationSeconds,
      url: `https://codeforces.com/contests/${c.id}`,
    }));
}

// ---------- AtCoder (HTML scrape of the upcoming table) ----------
function acTag(slug) {
  const p = slug.slice(0, 3).toLowerCase();
  return { abc: "ABC", arc: "ARC", agc: "AGC", ahc: "AHC" }[p] || "Other";
}

async function atcoder() {
  const html = await (await get("https://atcoder.jp/contests/?lang=en")).text();
  const start = html.indexOf('id="contest-table-upcoming"');
  if (start < 0) return [];
  const table = html.slice(start, html.indexOf("</table>", start));
  const out = [];
  for (const row of table.split("<tr>").slice(2)) {
    const time = row.match(/<time[^>]*>([^<]+)<\/time>/);
    const link = row.match(/<a href="\/contests\/([^"]+)">([^<]+)<\/a>/);
    const dur = row.match(/<td class="text-center">(\d+):(\d{2})<\/td>/);
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)];
    const ratedRange = cells[3] ? decode(cells[3][1].replace(/<[^>]+>/g, "")) : null;
    if (!time || !link) continue;
    // "2026-12-12 21:00:00+0900" -> ISO
    const iso = time[1].trim().replace(" ", "T").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
    out.push({
      platform: "atcoder",
      id: link[1],
      name: decode(link[2]),
      tags: [acTag(link[1])],
      start: Date.parse(iso),
      duration: dur ? (+dur[1] * 60 + +dur[2]) * 60 : 0,
      url: `https://atcoder.jp/contests/${link[1]}`,
      ratedRange, // e.g. " - 1999", "1200 - 2799", "2400 - ", "All", "-"
    });
  }
  return out;
}

// ---------- CodeChef ----------
function ccTag(code, name) {
  if (/^START/i.test(code) || /starters/i.test(name)) return "Starters";
  if (/cook-?off/i.test(name)) return "Cook-Off";
  if (/lunchtime/i.test(name)) return "Lunchtime";
  return "Other";
}

async function codechef() {
  const url = "https://www.codechef.com/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=all";
  const data = await (await get(url)).json();
  const list = [...(data.present_contests || []), ...(data.future_contests || [])];
  return list.map((c) => ({
    platform: "codechef",
    id: c.contest_code,
    name: c.contest_name,
    tags: [ccTag(c.contest_code, c.contest_name)],
    start: Date.parse(c.contest_start_date_iso),
    duration: Number(c.contest_duration) * 60,
    url: `https://www.codechef.com/${c.contest_code}`,
  }));
}

// ---------- LeetCode ----------
async function leetcode() {
  const res = await get("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://leetcode.com/contest/" },
    body: JSON.stringify({ query: "{ topTwoContests { title titleSlug startTime duration } }" }),
  });
  const data = await res.json();
  return (data?.data?.topTwoContests || []).map((c) => ({
    platform: "leetcode",
    id: c.titleSlug,
    name: c.title,
    tags: [/biweekly/i.test(c.title) ? "Biweekly" : "Weekly"],
    start: c.startTime * 1000,
    duration: c.duration,
    url: `https://leetcode.com/contest/${c.titleSlug}`,
  }));
}

// ---------- aggregation ----------
const SOURCES = { codeforces, atcoder, codechef, leetcode };
const cache = cached(10 * 60 * 1000);

async function allContests(force) {
  const names = Object.keys(SOURCES);
  const results = await Promise.allSettled(names.map((n) => cache(n, SOURCES[n], force)));
  const contests = [];
  const errors = {};
  results.forEach((r, i) => {
    if (r.status === "fulfilled") contests.push(...r.value);
    else errors[names[i]] = String(r.reason?.message || r.reason);
  });
  const now = Date.now();
  return {
    updatedAt: now,
    errors,
    contests: contests
      .filter((c) => Number.isFinite(c.start) && c.start + c.duration * 1000 > now)
      .sort((a, b) => a.start - b.start),
  };
}

module.exports = { allContests };
