const PLATFORMS = {
  codeforces: { label: "Codeforces", short: "cf", hint: "e.g. tourist or codeforces.com/profile/…" },
  atcoder: { label: "AtCoder", short: "ac", hint: "e.g. tourist or atcoder.jp/users/…" },
  codechef: { label: "CodeChef", short: "cc", hint: "e.g. gennady.korotkevich or codechef.com/users/…" },
  leetcode: { label: "LeetCode", short: "lc", hint: "e.g. lee215 or leetcode.com/u/…" },
};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtNum = (n) => (n == null ? "—" : Number(n).toLocaleString());
const fmtDay = (d) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

// ---------------- handles: no accounts ----------------
// Your own handles are remembered in this browser (localStorage).
// A link like /profile?cf=tourist&lc=lee215 shows someone else's profile without touching yours.
const STORE_KEY = "cp.handles";
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } };
const fromUrl = () => {
  const q = new URLSearchParams(location.search), out = {};
  for (const [k, p] of Object.entries(PLATFORMS)) if (q.get(p.short)) out[k] = q.get(p.short);
  return out;
};
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

const urlHandles = fromUrl();
const state = {
  shared: Object.keys(urlHandles).length > 0 && !same(urlHandles, loadSaved()),
  handles: Object.keys(urlHandles).length ? urlHandles : loadSaved(),
  profiles: {}, errors: {}, heatPlatform: "all", busy: {},
};

function shareUrl(handles = state.handles) {
  const q = new URLSearchParams();
  for (const [k, p] of Object.entries(PLATFORMS)) if (handles[k]) q.set(p.short, handles[k]);
  return `${location.origin}/profile${q.size ? "?" + q : ""}`;
}

function persist() {
  if (!state.shared) localStorage.setItem(STORE_KEY, JSON.stringify(state.handles));
  history.replaceState(null, "", shareUrl());
}

async function fetchProfile(platform, handle, force = false) {
  const q = new URLSearchParams({ platform, handle });
  if (force) q.set("refresh", "1");
  const res = await fetch(`/api/profile?${q}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// ---------------- accounts ----------------
function renderAccounts() {
  $("accounts").innerHTML = Object.entries(PLATFORMS).map(([k, p]) => {
    const handle = state.handles[k];
    const prof = state.profiles[k];
    const err = state.errors[k];
    if (handle) {
      const meta = prof
        ? `${prof.rating != null ? `<span class="mono">${prof.rating}</span> · ` : ""}${esc(prof.rank)}`
        : err ? `<span class="error">${esc(err)}</span>` : `<span class="muted">loading…</span>`;
      return `<li>
        <span class="plat">${p.label}</span>
        <span class="acct"><a href="${esc(prof?.url || "#")}" target="_blank" rel="noopener">${esc(handle)}</a> <span class="muted">${meta}</span></span>
        <button class="link muted" data-remove="${k}">remove</button>
      </li>`;
    }
    return `<li>
      <span class="plat">${p.label}</span>
      <form class="connect" data-platform="${k}">
        <input name="handle" placeholder="${esc(p.hint)}" autocomplete="off" spellcheck="false" ${state.busy[k] ? "disabled" : ""} />
        <button class="primary" ${state.busy[k] ? "disabled" : ""}>${state.busy[k] ? "Checking…" : "Add"}</button>
      </form>
      <span class="error" data-err="${k}"></span>
    </li>`;
  }).join("");
}

$("accounts").addEventListener("submit", async (e) => {
  e.preventDefault();
  const platform = e.target.dataset.platform;
  const handle = e.target.handle.value.trim();
  if (!handle) return;
  state.busy[platform] = true;
  renderAccounts();
  try {
    const profile = await fetchProfile(platform, handle);
    state.handles[platform] = profile.handle; // the site's own spelling of the handle
    state.profiles[platform] = profile;
    delete state.errors[platform];
    state.busy[platform] = false;
    persist();
    renderAll();
  } catch (err) {
    state.busy[platform] = false;
    renderAccounts();
    document.querySelector(`form[data-platform="${platform}"]`).handle.value = handle;
    document.querySelector(`[data-err="${platform}"]`).textContent = err.message;
  }
});

$("accounts").addEventListener("click", (e) => {
  const k = e.target.dataset?.remove;
  if (!k) return;
  delete state.handles[k];
  delete state.profiles[k];
  delete state.errors[k];
  if (state.heatPlatform === k) state.heatPlatform = "all";
  persist();
  renderAll();
});

// ---------------- heatmap ----------------
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Merge every connected platform into { dateKey: { total, byPlatform } } in the viewer's local time.
function dailyCounts() {
  const out = {};
  const add = (key, pl, n) => {
    const e = (out[key] ||= { total: 0, by: {} });
    e.total += n;
    e.by[pl] = (e.by[pl] || 0) + n;
  };
  for (const [pl, p] of Object.entries(state.profiles)) {
    if (state.heatPlatform !== "all" && state.heatPlatform !== pl) continue;
    for (const t of p.times || []) add(dayKey(new Date(t * 1000)), pl, 1);
    for (const [k, n] of Object.entries(p.days || {})) if (n) add(k, pl, n);
  }
  return out;
}

const LEVELS = [1, 3, 6, 10]; // thresholds for the 4 shades above zero
const level = (n) => (n <= 0 ? 0 : LEVELS.filter((t) => n >= t).length);

function renderHeatmap() {
  const connected = Object.keys(state.profiles);
  $("activity").hidden = connected.length === 0;
  if (!connected.length) return;

  $("heatFilter").innerHTML = (connected.length > 1 ? ["all", ...connected] : connected)
    .map((k) => `<button data-hp="${k}" class="${state.heatPlatform === k || (connected.length === 1) ? "active" : ""}">${k === "all" ? "All" : PLATFORMS[k].label}</button>`)
    .join("");

  const counts = dailyCounts();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 364 - start.getDay()); // a Sunday ~1 year back

  const CELL = 11, GAP = 2, STEP = CELL + GAP, LEFT = 28, TOP = 16;
  const weeks = Math.ceil(((today - start) / 86400e3 + 1) / 7);
  let cells = "", months = "", total = 0, active = 0;
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = new Date(start); date.setDate(start.getDate() + w * 7 + d);
      if (date > today) continue;
      const key = dayKey(date);
      const c = counts[key]?.total || 0;
      total += c; if (c) active++;
      cells += `<rect x="${LEFT + w * STEP}" y="${TOP + d * STEP}" width="${CELL}" height="${CELL}" rx="2" class="h${level(c)}" data-k="${key}"/>`;
      if (d === 0 && date.getMonth() !== lastMonth && date.getDate() <= 7) {
        lastMonth = date.getMonth();
        if (w < weeks - 2) months += `<text x="${LEFT + w * STEP}" y="10">${date.toLocaleDateString(undefined, { month: "short" })}</text>`;
      }
    }
  }
  const days = ["", "Mon", "", "Wed", "", "Fri", ""]
    .map((l, i) => l && `<text x="0" y="${TOP + i * STEP + 9}">${l}</text>`).join("");
  const W = LEFT + weeks * STEP, H = TOP + 7 * STEP;
  const legend = `<div class="legend"><span>Less</span>${[0, 1, 2, 3, 4].map((l) => `<svg width="11" height="11"><rect width="11" height="11" rx="2" class="h${l}"/></svg>`).join("")}<span>More</span></div>`;
  $("heatmap").innerHTML = `<svg class="heat" width="${W}" height="${H}" role="img" aria-label="Submission heatmap: ${total} submissions on ${active} days">${months}${days}${cells}</svg>${legend}`;

  // streaks
  let cur = 0, best = 0, run = 0;
  const d = new Date(start);
  while (d <= today) {
    run = counts[dayKey(d)]?.total ? run + 1 : 0;
    best = Math.max(best, run);
    d.setDate(d.getDate() + 1);
  }
  const back = new Date(today);
  if (!counts[dayKey(back)]?.total) back.setDate(back.getDate() - 1); // today isn't over yet
  while (counts[dayKey(back)]?.total) { cur++; back.setDate(back.getDate() - 1); }

  $("heatSummary").innerHTML = [
    ["Submissions", total], ["Active days", active], ["Current streak", `${cur}d`], ["Longest streak", `${best}d`],
  ].map(([k, v]) => `<div><div class="k">${k}</div><div class="v">${typeof v === "number" ? fmtNum(v) : v}</div></div>`).join("");

  state.heatCounts = counts;
}

$("heatFilter").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  state.heatPlatform = b.dataset.hp;
  renderHeatmap();
});

// ---------------- tooltip ----------------
const tip = $("tip");
function showTip(html, x, y) {
  tip.innerHTML = html;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  const left = Math.min(Math.max(8, x - r.width / 2), window.innerWidth - r.width - 8);
  const top = y - r.height - 12 < 8 ? y + 16 : y - r.height - 12;
  tip.style.left = left + "px";
  tip.style.top = top + "px";
}
const hideTip = () => (tip.hidden = true);

$("heatmap").addEventListener("mousemove", (e) => {
  const k = e.target.dataset?.k;
  if (!k) return hideTip();
  const entry = state.heatCounts[k];
  const [y, m, d] = k.split("-").map(Number);
  const n = entry?.total || 0;
  let html = `<b>${n ? fmtNum(n) : "No"} submission${n === 1 ? "" : "s"}</b><br><span class="muted">${fmtDay(new Date(y, m - 1, d))}</span>`;
  if (entry && Object.keys(entry.by).length > 1) {
    html += "<br>" + Object.entries(entry.by).map(([pl, c]) => `${PLATFORMS[pl].label}: ${c}`).join("<br>");
  }
  showTip(html, e.clientX, e.clientY);
});
$("heatmap").addEventListener("mouseleave", hideTip);

// ---------------- rating cards ----------------
function renderRatings() {
  const entries = Object.keys(PLATFORMS).filter((k) => state.profiles[k]);
  $("ratings").innerHTML = entries.map((k) => {
    const p = state.profiles[k];
    const stats = [
      ["Rating", p.rating], ["Max", p.maxRating], ["Rank", p.rank], ["Contests", p.contests], ["Solved", p.solved],
    ].map(([label, v]) => `<div><div class="k">${label}</div><div class="v ${label === "Rank" ? "cap" : ""}">${typeof v === "number" ? fmtNum(v) : esc(v ?? "—")}</div></div>`).join("");
    return `<section class="card">
      <div class="card-head">
        <h2>${PLATFORMS[k].label}</h2>
        <a href="${esc(p.url)}" target="_blank" rel="noopener" class="muted">${esc(p.handle)} ↗</a>
      </div>
      <div class="summary">${stats}</div>
      <div class="chart" data-chart="${k}">${p.history.length < 2 ? `<p class="muted small">${p.history.length ? "Only one rated contest so far." : "No rated contests yet."}</p>` : ""}</div>
    </section>`;
  }).join("");
  entries.forEach((k) => state.profiles[k].history.length >= 2 && drawChart(k));
}

// Single-series rating line: 2px line, recessive grid, crosshair + tooltip on hover.
function drawChart(k) {
  const el = document.querySelector(`[data-chart="${k}"]`);
  const pts = state.profiles[k].history;
  const W = el.clientWidth, H = 160, L = 44, R = 8, T = 10, B = 22;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  let lo = Math.min(...pts.map((p) => p.rating)), hi = Math.max(...pts.map((p) => p.rating));
  const pad = Math.max(50, (hi - lo) * 0.1);
  lo = Math.floor((lo - pad) / 100) * 100; hi = Math.ceil((hi + pad) / 100) * 100;
  const x = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (r) => T + (1 - (r - lo) / (hi - lo)) * (H - T - B);

  const ticks = niceTicks(lo, hi, 4);
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("");
  const y0 = new Date(t0).getFullYear(), y1 = new Date(t1).getFullYear();
  const yStep = Math.max(1, Math.ceil((y1 - y0 + 1) / Math.max(2, Math.floor((W - L) / 70))));
  let years = "";
  for (let yr = y0 + 1; yr <= y1; yr += yStep) {
    const xv = x(new Date(yr, 0, 1).getTime());
    if (xv > L + 10 && xv < W - R - 10) years += `<text x="${xv}" y="${H - 6}" text-anchor="middle">${yr}</text>`;
  }
  if (y0 === y1 || !years) {
    // Short history: label the two ends, with the day included if they share a month.
    const opts = t1 - t0 < 62 * 86400e3 ? { day: "numeric", month: "short", year: "numeric" } : { month: "short", year: "numeric" };
    const lbl = (t) => new Date(t).toLocaleDateString(undefined, opts);
    years = `<text x="${L}" y="${H - 6}">${lbl(t0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${lbl(t1)}</text>`;
  }
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.rating).toFixed(1)}`).join("");
  const last = pts[pts.length - 1];

  el.innerHTML = `<svg width="${W}" height="${H}" class="rating" role="img" aria-label="${PLATFORMS[k].label} rating history, ${pts.length} contests">
    ${grid}${years}
    <path d="${path}" class="line"/>
    <circle cx="${x(last.t)}" cy="${y(last.rating)}" r="4" class="dot"/>
    <line class="xhair" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <circle class="dot hover" r="5" visibility="hidden"/>
    <rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent" class="hit"/>
  </svg>`;

  const svg = el.querySelector("svg"), xh = svg.querySelector(".xhair"), hd = svg.querySelector(".dot.hover");
  svg.querySelector(".hit").addEventListener("mousemove", (e) => {
    const mx = e.clientX - svg.getBoundingClientRect().left;
    let best = pts[0];
    for (const p of pts) if (Math.abs(x(p.t) - mx) < Math.abs(x(best.t) - mx)) best = p;
    const i = pts.indexOf(best);
    const delta = i ? best.rating - pts[i - 1].rating : null;
    xh.setAttribute("x1", x(best.t)); xh.setAttribute("x2", x(best.t)); xh.setAttribute("visibility", "visible");
    hd.setAttribute("cx", x(best.t)); hd.setAttribute("cy", y(best.rating)); hd.setAttribute("visibility", "visible");
    const r = svg.getBoundingClientRect();
    showTip(`<b>${best.rating}</b>${delta != null ? ` <span class="muted">(${delta >= 0 ? "+" : ""}${delta})</span>` : ""}<br>${esc(best.name)}<br><span class="muted">${fmtDay(new Date(best.t))}</span>`,
      r.left + x(best.t), r.top + y(best.rating));
  });
  svg.querySelector(".hit").addEventListener("mouseleave", () => {
    hideTip(); xh.setAttribute("visibility", "hidden"); hd.setAttribute("visibility", "hidden");
  });
}

function niceTicks(lo, hi, n) {
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => Object.keys(state.profiles).forEach((k) => state.profiles[k].history.length >= 2 && drawChart(k)), 150);
});

// ---------------- load ----------------
function renderAll() {
  $("sharedNote").hidden = !state.shared;
  $("shareBtn").hidden = !Object.keys(state.handles).length;
  renderAccounts();
  renderHeatmap();
  renderRatings();
}

async function loadStats(force = false) {
  const entries = Object.entries(state.handles);
  if (!entries.length) {
    $("dashStatus").textContent = "Add at least one username below to see your stats.";
    return renderAll();
  }
  $("dashStatus").textContent = "Fetching stats…";
  renderAll();
  const results = await Promise.allSettled(entries.map(([k, h]) => fetchProfile(k, h, force)));
  results.forEach((r, i) => {
    const k = entries[i][0];
    if (r.status === "fulfilled") { state.profiles[k] = r.value; delete state.errors[k]; }
    else state.errors[k] = r.reason.message;
  });
  const failed = Object.keys(state.errors).map((k) => PLATFORMS[k].label);
  const n = Object.keys(state.profiles).length;
  $("dashStatus").textContent = `Showing ${n} platform${n === 1 ? "" : "s"}` + (failed.length ? ` · couldn't load ${failed.join(", ")}` : "");
  renderAll();
}

$("refreshStats").addEventListener("click", () => loadStats(true));

$("shareBtn").addEventListener("click", async () => {
  const url = shareUrl();
  try { await navigator.clipboard.writeText(url); $("shareBtn").textContent = "Link copied ✓"; }
  catch { prompt("Copy this link:", url); }
  setTimeout(() => ($("shareBtn").textContent = "Copy share link"), 2000);
});

$("saveShared").addEventListener("click", () => {
  state.shared = false;
  persist();
  renderAll();
});

if (Object.keys(state.handles).length) history.replaceState(null, "", shareUrl());
loadStats();
