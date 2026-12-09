// CP Contest Tracker — zero-dependency Node server (Node 18+).
//   /          upcoming contests
//   /profile   paste your handles → ratings, rating history and a submission heatmap
// No accounts: handles live in the visitor's browser (and in shareable ?cf=…&lc=… links).
const http = require("http");
const fs = require("fs");
const path = require("path");

const { allContests } = require("./lib/contests");
const { PLATFORMS, normalizeHandle, profile } = require("./lib/profiles");

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

// Profile lookups hit other sites, so cap them per visitor: 40 lookups per 5 minutes per IP.
// (Cached results are cheap, but the limit keeps anyone from using this server to hammer those sites.)
const hits = new Map();
function rateLimited(req) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress;
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 5 * 60e3);
  list.push(now);
  hits.set(ip, list);
  return list.length > 40;
}
setInterval(() => { // forget idle visitors
  const now = Date.now();
  for (const [ip, list] of hits) if (!list.some((t) => now - t < 5 * 60e3)) hits.delete(ip);
}, 10 * 60e3).unref();

async function api(req, res, url) {
  if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });

  if (url.pathname === "/api/contests") {
    return send(res, 200, await allContests(url.searchParams.has("refresh")));
  }

  // GET /api/profile?platform=codeforces&handle=tourist
  if (url.pathname === "/api/profile") {
    const platform = url.searchParams.get("platform");
    if (!PLATFORMS.includes(platform)) return send(res, 400, { error: "Unknown platform." });
    const handle = normalizeHandle(platform, url.searchParams.get("handle"));
    if (!handle) return send(res, 400, { error: "That doesn't look like a valid username." });
    if (rateLimited(req)) return send(res, 429, { error: "Too many lookups. Wait a few minutes and try again." });
    try {
      return send(res, 200, await profile(platform, handle, url.searchParams.has("refresh")));
    } catch (e) {
      if (e.notFound) return send(res, 404, { error: e.message });
      console.error(platform, handle, e.message);
      return send(res, 502, { error: `Couldn't reach ${platform} right now. Try again in a bit.` });
    }
  }

  return send(res, 404, { error: "Not found" });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/")) {
      try { await api(req, res, url); }
      catch (e) { console.error(e); send(res, 500, { error: "Something went wrong." }); }
      return;
    }
    const route = { "/": "index.html", "/profile": "profile.html" }[url.pathname] || url.pathname;
    const file = path.normalize(path.join(PUBLIC, route));
    if (!file.startsWith(PUBLIC + path.sep)) return res.writeHead(403).end();
    fs.readFile(file, (err, buf) => {
      if (err) return res.writeHead(404).end("Not found");
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(buf);
    });
  })
  .listen(PORT, () => console.log(`CP Contest Tracker → http://localhost:${PORT}`));
