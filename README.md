# CP Contest Tracker

Upcoming contests and personal stats from Codeforces, AtCoder, CodeChef and LeetCode on one minimal site.

```bash
npm start          # → http://localhost:3000  (Node 18+, no dependencies)
```

## Pages

- **`/` Contests**: upcoming contests from all four sites, with Codeforces split into Div. 1 / 2 / 3 / 4, Div. 1 + 2,
  Educational and Global, and AtCoder into ABC / ARC / AGC / AHC. Shows countdowns and has add-to-calendar links.
- **`/profile` My profile**: paste a username or profile link for each platform (no sign-up). Shows rating, max rating, rank, contests and problems solved, a rating-history chart per platform,
  and a combined submission heatmap for the last 12 months that can be filtered by platform.

## Data sources

| Platform   | Contests                     | Profile / ratings                         | Heatmap                                |
|------------|------------------------------|-------------------------------------------|----------------------------------------|
| Codeforces | official API                 | official API (`user.info`, `user.rating`) | `user.status` submissions              |
| AtCoder    | scraped from atcoder.jp      | `users/<h>/history/json`                  | AtCoder Problems API (kenkoooo.com)    |
| CodeChef   | contest-list API             | scraped from the profile page             | daily stats embedded in the profile page |
| LeetCode   | GraphQL                      | GraphQL                                   | GraphQL `submissionCalendar`           |

Contests are cached for 10 minutes and profiles for 30 minutes. If one site is down, the others still load.

## Profiles: no accounts

There's no sign-up. Visitors paste their usernames on `/profile`, and the page fetches public stats through
`GET /api/profile?platform=…&handle=…`.

- Usernames are saved only in the visitor's browser (`localStorage`). The server stores nothing about visitors.
- The page URL holds the handles (`/profile?cf=tourist&ac=tourist&cc=…&lc=lee215`), so **Copy share link**
  lets someone send their profile to friends. Opening someone else's link doesn't overwrite your own saved
  usernames, and **Save as my profile** adopts it.
- Profile lookups are cached for 30 minutes and limited to 40 per 5 minutes per IP, so the server can't be used
  to hammer the four sites.
