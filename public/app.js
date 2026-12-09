const PLATFORMS = {
  codeforces: { label: "Codeforces", cats: ["Div. 1", "Div. 2", "Div. 3", "Div. 4", "Div. 1 + 2", "Educational", "Global", "Other"] },
  atcoder: { label: "AtCoder", cats: ["ABC", "ARC", "AGC", "AHC", "Other"] },
  codechef: { label: "CodeChef", cats: ["Starters", "Other"] },
  leetcode: { label: "LeetCode", cats: ["Weekly", "Biweekly"] },
};
// Categories always shown in the "next up" row even when nothing is announced yet.
const ALWAYS = new Set(["Div. 1", "Div. 2", "Div. 3", "Div. 4", "ABC", "ARC", "AGC", "Starters", "Weekly", "Biweekly"]);

// What each kind of contest means, in plain words for beginners.
// `rated` is who the contest changes ratings for. AtCoder's range comes live from their site.
const KINDS = {
  "codeforces:Div. 4": { level: "Beginner", beginner: true, rated: "Rated if your rating is below 1400, or you're new" },
  "codeforces:Div. 3": { level: "Beginner", beginner: true, rated: "Rated if your rating is below 1600, or you're new" },
  "codeforces:Educational": { level: "Beginner – Intermediate", beginner: true, rated: "Rated if your rating is below 2100, or you're new" },
  "codeforces:Div. 2": { level: "Intermediate", rated: "Rated if your rating is below 2100, or you're new" },
  "codeforces:Div. 1 + 2": { level: "All levels · hard problems later", rated: "Rated for everyone" },
  "codeforces:Global": { level: "All levels · hard problems later", rated: "Rated for everyone" },
  "codeforces:Div. 1": { level: "Advanced", rated: "Only for ratings 1900 and above" },
  "atcoder:ABC": { level: "Beginner", beginner: true },
  "atcoder:ARC": { level: "Intermediate" },
  "atcoder:AGC": { level: "Advanced" },
  "atcoder:AHC": { level: "Optimization · all levels" },
  "codechef:Starters": { level: "All levels", beginner: true, rated: "Rated for everyone, split into divisions by rating" },
  "leetcode:Weekly": { level: "All levels", beginner: true, rated: "Rated for everyone · 4 problems" },
  "leetcode:Biweekly": { level: "All levels", beginner: true, rated: "Rated for everyone · 4 problems" },
};

// How to join, per platform. Kept general on purpose: the Register button on the
// contest page is the source of truth.
const HOW_TO_JOIN = {
  codeforces: [
    "Make a free account on codeforces.com and sign in.",
    "Open the contest page and press <b>Register</b>. The button usually appears a day or two before the start.",
    "Register before the start. Late registration isn't always offered.",
    "At start time, the problems appear on the contest page.",
  ],
  atcoder: [
    "Make a free account on atcoder.jp and sign in.",
    "Open the contest page and press <b>Register</b>. Registration is usually open as soon as a contest is listed.",
    "AtCoder usually lets you register even after it starts, but registering early means you won't forget.",
    "At start time, open the <b>Tasks</b> tab to see the problems.",
  ],
  codechef: [
    "Make a free account on codechef.com and sign in.",
    "Open the contest page and press <b>Register</b> or <b>Participate</b>.",
    "You're placed in a division that matches your rating. New users start in the easiest one.",
  ],
  leetcode: [
    "Sign in to leetcode.com. A free account is enough.",
    "Open the contest page and press <b>Register</b> before the contest starts.",
    "At start time, the 4 problems appear on the contest page.",
  ],
};

function kindOf(c) {
  const k = c.tags.map((t) => KINDS[`${c.platform}:${t}`]).find(Boolean) || { level: null };
  let rated = k.rated;
  if (c.platform === "atcoder") rated = atcoderRated(c.ratedRange);
  if (!rated && /unrated/i.test(c.name)) rated = "Unrated: practice only, ratings don't change";
  return { ...k, rated };
}

function atcoderRated(range) {
  if (!range) return null;
  const r = range.replace(/\s+/g, "");
  if (r === "-" || r === "") return "Unrated: practice only, ratings don't change";
  if (/^all$/i.test(r)) return "Rated for everyone";
  const [lo, hi] = r.split("-");
  if (!lo && hi) return `Rated if your rating is below ${+hi + 1}, or you're new`;
  if (lo && !hi) return `Only rated for ratings ${lo} and above`;
  return `Rated for ratings ${lo} – ${hi}`;
}

// ---------------- formatting ----------------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

function inWords(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${plural(d, "day")}${h ? ", " + plural(h, "hour") : ""}`;
  if (h) return `${plural(h, "hour")}${m ? ", " + m + " min" : ""}`;
  return `${m} min ${String(s % 60).padStart(2, "0")} s`;
}
const shortWords = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

const fmtDur = (sec) => {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.round((sec % 3600) / 60);
  if (d) return plural(d, "day");
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
};
const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const fmtDate = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

function calLink(c) {
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const p = new URLSearchParams({ action: "TEMPLATE", text: c.name, dates: `${f(c.start)}/${f(c.start + c.duration * 1000)}`, details: `Register / join: ${c.url}` });
  return `https://calendar.google.com/calendar/render?${p}`;
}

// ---------------- state ----------------
const state = { platform: "all", cat: "all", data: null, beginner: localStorage.getItem("cp.beginner") === "1" };
(() => {
  const [p, c] = decodeURIComponent(location.hash.slice(1)).split("/");
  if (PLATFORMS[p]) { state.platform = p; if (c) state.cat = c; }
})();

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const tzShort = new Date().toLocaleTimeString(undefined, { timeZoneName: "short" }).split(" ").pop();
$("tz").textContent = `your timezone (${tzShort}${tz ? ", " + tz.replace(/_/g, " ") : ""})`;
$("beginnerOnly").checked = state.beginner;
$("guide").hidden = localStorage.getItem("cp.guide.hidden") === "1";

const all = () => state.data?.contests || [];
const visible = () => all().filter((c) =>
  (state.platform === "all" || c.platform === state.platform) &&
  (state.cat === "all" || c.tags.includes(state.cat)) &&
  (!state.beginner || kindOf(c).beginner));

function setHash() {
  const h = state.platform === "all" ? "" : state.platform + (state.cat === "all" ? "" : "/" + state.cat);
  history.replaceState(null, "", h ? "#" + encodeURIComponent(h) : location.pathname);
}

// ---------------- render ----------------
function renderTabs() {
  const tabs = [["all", "All"], ...Object.entries(PLATFORMS).map(([k, v]) => [k, v.label])];
  $("platforms").innerHTML = tabs.map(([k, l]) => `<button data-p="${k}" class="${state.platform === k ? "active" : ""}">${l}</button>`).join("");
  if (state.platform === "all") { $("categories").innerHTML = ""; return; }
  const present = new Set(all().filter((c) => c.platform === state.platform).flatMap((c) => c.tags));
  const cats = PLATFORMS[state.platform].cats.filter((c) => ALWAYS.has(c) || present.has(c));
  $("categories").innerHTML = ["all", ...cats]
    .map((c) => `<button data-c="${esc(c)}" class="${state.cat === c ? "active" : ""}">${c === "all" ? "All types" : esc(c)}</button>`).join("");
}

// "Next" row: per platform on the All tab, per category on a platform tab.
function renderNext() {
  const now = Date.now();
  const upcoming = all().filter((c) => c.start > now && (!state.beginner || kindOf(c).beginner));
  let groups;
  if (state.platform === "all") {
    groups = Object.entries(PLATFORMS).map(([k, v]) => [v.label, upcoming.find((c) => c.platform === k), k, "all"]);
  } else {
    const list = upcoming.filter((c) => c.platform === state.platform);
    const present = new Set(list.flatMap((c) => c.tags));
    groups = PLATFORMS[state.platform].cats
      .filter((c) => (ALWAYS.has(c) || present.has(c)) && (!state.beginner || KINDS[`${state.platform}:${c}`]?.beginner))
      .map((cat) => [cat, list.find((c) => c.tags.includes(cat)), state.platform, cat]);
  }
  $("next").innerHTML = groups.map(([label, c, p, cat]) => {
    const v = c
      ? `<div class="v">in ${shortWords(c.start - now)}</div><div class="s">${fmtDate(c.start)}, ${fmtTime(c.start)}</div>`
      : `<div class="v none">Not announced yet</div><div class="s">&nbsp;</div>`;
    return `<a href="#" data-jump="${p}|${esc(cat)}" ${c ? `title="${esc(c.name)}"` : ""}><div class="k">Next ${esc(label)}</div>${v}</a>`;
  }).join("");
}

function groupOf(c, now) {
  if (c.start <= now) return "Live now";
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = Math.floor((new Date(c.start).setHours(0, 0, 0, 0) - today) / 86400e3);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return "This week";
  if (days < 14) return "Next week";
  return "Later";
}

function countdownHtml(c, now) {
  const end = c.start + c.duration * 1000;
  if (c.start <= now) return `<span class="k">Live now · ends in</span><b>${inWords(end - now)}</b>`;
  return `<span class="k">Starts in</span><b>${inWords(c.start - now)}</b>`;
}

function card(c, now) {
  const k = kindOf(c);
  const live = c.start <= now;
  const soon = !live && c.start - now < 24 * 3600e3;
  const end = c.start + c.duration * 1000;
  const d = new Date(c.start);
  const when = sameDay(c.start, end)
    ? `${fmtTime(c.start)} – ${fmtTime(end)}`
    : `${fmtDate(c.start)}, ${fmtTime(c.start)} → ${fmtDate(end)}, ${fmtTime(end)}`;
  const tags = c.tags.filter((t) => t !== "Other").map((t) => `<span class="tag">${esc(t)}</span>`).join("");
  return `<li class="contest ${live ? "is-live" : ""} ${soon ? "is-soon" : ""}">
    <div class="date" aria-hidden="true">
      <div class="wd">${d.toLocaleDateString(undefined, { weekday: "short" })}</div>
      <div class="dd">${d.getDate()}</div>
      <div class="mm">${d.toLocaleDateString(undefined, { month: "short" })}</div>
    </div>
    <div class="body">
      <div class="badges"><span class="plat">${PLATFORMS[c.platform].label}</span>${tags}${k.beginner ? `<span class="good">Good for beginners</span>` : ""}</div>
      <a class="name" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>
      <dl class="facts">
        <div><dt>When</dt><dd>${sameDay(c.start, end) ? `${fmtDate(c.start)} · ` : ""}${when}</dd></div>
        <div><dt>Length</dt><dd>${fmtDur(c.duration)}</dd></div>
        ${k.level ? `<div><dt>Level</dt><dd>${esc(k.level)}</dd></div>` : ""}
        ${k.rated ? `<div><dt>Rated</dt><dd>${esc(k.rated)}</dd></div>` : ""}
      </dl>
      <details class="how"><summary>How to join</summary><ol>${HOW_TO_JOIN[c.platform].map((s) => `<li>${s}</li>`).join("")}</ol></details>
    </div>
    <div class="side">
      <div class="count" data-start="${c.start}" data-end="${end}">${countdownHtml(c, now)}</div>
      <a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">${live ? "Join now ↗" : "Register ↗"}</a>
      <a class="cal" href="${calLink(c)}" target="_blank" rel="noopener">+ Add to calendar</a>
    </div>
  </li>`;
}

function renderList() {
  if (!state.data) return;
  const now = Date.now();
  const items = visible();
  if (!items.length) {
    $("list").innerHTML = `<p class="empty">No contests announced for this filter yet. Sites usually announce contests 1–2 weeks ahead, so check back soon.</p>`;
    return;
  }
  const groups = new Map();
  for (const c of items) {
    const g = groupOf(c, now);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(c);
  }
  // Keep the open/closed state of "How to join" across re-renders.
  const open = new Set([...document.querySelectorAll("details.how[open]")].map((d) => d.closest(".contest")?.querySelector(".name")?.href));
  $("list").innerHTML = [...groups].map(([g, list]) =>
    `<section class="group"><h3>${g} <span class="muted">· ${list.length}</span></h3><ul class="contests">${list.map((c) => card(c, now)).join("")}</ul></section>`
  ).join("");
  document.querySelectorAll(".contest").forEach((li) => { if (open.has(li.querySelector(".name").href)) li.querySelector("details").open = true; });
}

function render() { renderTabs(); renderNext(); renderList(); setHash(); }

// Tick countdowns every second without re-rendering everything.
setInterval(() => {
  const now = Date.now();
  let changed = false;
  document.querySelectorAll(".count[data-start]").forEach((el) => {
    const start = +el.dataset.start, end = +el.dataset.end;
    if (end <= now || (start <= now) !== el.closest(".contest").classList.contains("is-live")) changed = true;
    el.innerHTML = start <= now
      ? `<span class="k">Live now · ends in</span><b>${inWords(end - now)}</b>`
      : `<span class="k">Starts in</span><b>${inWords(start - now)}</b>`;
  });
  if (changed) renderList(); // a contest just started or ended: regroup
  if (state.data && now % 60000 < 1000) renderNext();
}, 1000);

// ---------------- events ----------------
document.addEventListener("click", (e) => {
  const t = e.target.closest("button, a[data-jump]");
  if (!t) return;
  if (t.dataset.p) { state.platform = t.dataset.p; state.cat = "all"; render(); }
  else if (t.dataset.c) { state.cat = t.dataset.c; render(); }
  else if (t.dataset.jump) {
    e.preventDefault();
    const [p, c] = t.dataset.jump.split("|");
    state.platform = p; state.cat = c; render();
    $("status").scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (t.id === "refresh") load(true);
  else if (t.id === "guideClose") { $("guide").hidden = true; localStorage.setItem("cp.guide.hidden", "1"); }
  else if (t.id === "guideOpen") { $("guide").hidden = false; localStorage.removeItem("cp.guide.hidden"); $("guide").scrollIntoView({ behavior: "smooth" }); }
});

$("beginnerOnly").addEventListener("change", (e) => {
  state.beginner = e.target.checked;
  localStorage.setItem("cp.beginner", state.beginner ? "1" : "0");
  render();
});

async function load(force = false) {
  $("status").textContent = "Loading contests…";
  try {
    const res = await fetch("/api/contests" + (force ? "?refresh" : ""));
    state.data = await res.json();
    const failed = Object.keys(state.data.errors || {}).map((k) => PLATFORMS[k]?.label || k);
    $("status").textContent =
      `${plural(state.data.contests.length, "contest")} coming up · updated ${new Date(state.data.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` +
      (failed.length ? ` · couldn't reach ${failed.join(", ")} right now` : "");
  } catch {
    $("status").textContent = "Couldn't load contests. Is the server running?";
  }
  render();
}

render();
load();
setInterval(load, 10 * 60 * 1000);
