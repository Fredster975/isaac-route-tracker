# beta (Wall Time)

Climbing tracker for Isaac, Tel Aviv: time at the gym against a 3h weekly goal (Sunday to Saturday), plus every climb by Isaac colour level, sector and result. Isaac's level colours and ink stamps come from the Isaac route tracker; everything else follows Ridgeline, Riley's design system from an alpenglow photo (snow-white page, rock-slate text, ember for progress and the primary action, Anybody and Schibsted Grotesk type, the photo's ridge as the weekly-goal graphic).

## Phone: web app (data entry + stats)

`server/public/` (plain HTML/CSS/JS), served at https://walltime-eta.vercel.app.

- **Now:** tap the ring to check in; hold the ring to end the session (the inner ring fills while you hold; let go early and nothing happens). Log each climb as you go: level, Flash/Sent/Project, sector, attempts.
- **Week:** the 3h goal drawn as sunrise on the photo's ridge (the light moves down the face as the week fills; the summit lights at 3h), the total (it widens for a moment when it changes), day bars, sessions (tap one to see or delete it), climbs per level.
- **Climbs:** every climb, newest first by day, with photo thumbnails; "With photos" switches to a photo grid. Tap a climb to edit it, a photo to open the highlighter.
- **Stats:** hours per week for 12 weeks against 3h, streak, grades sent, sectors.
- **Photos:** in the climb sheet, Add photo opens the camera. The phone shrinks it (~1600px JPEG) and uploads it after the climb saves. Each climb also has a hold colour (the plastic), separate from its level. Tap the thumbnail to see the photo with holds of that colour highlighted (the colour can be changed there too): plain colour matching on the phone (hue/saturation rules per colour, small specks and long shapes like mats dropped). White, black and brown are the least reliable.
- Works offline: a local copy plus a write queue that flushes when the phone is back online.
- **Install:** in Safari on the iPhone open https://walltime-eta.vercel.app, Share, Add to Home Screen. Open the icon and paste your private link (on the Mac: `pbcopy < ~/.config/walltime/web-link.txt`; Universal Clipboard carries it to the phone). The key is the link's `#k=` part, so it never reaches server logs; the app keeps it in localStorage. A rejected key sends you back to the paste screen.
- `https://walltime-eta.vercel.app/#demo` shows sample data and saves nothing.

## Mac: analytics app

`mac/` (SwiftUI + Swift Charts, SwiftPM, no Xcode project). `mac/build.sh` builds and installs `~/Applications/beta.app` (needs Xcode installed, license accepted). Reads `/api/data` with the read-only key in `~/.config/walltime/stats-token`. ⌘R reloads. `beta.app/Contents/MacOS/WallTimeStats --snapshot out.png` renders the window off-screen.

## Server

The database schema lives in `beta/supabase/migrations/` (the Supabase project `walltime`'s migrations, in order). The `walltime_api` password is set separately and never committed.


`server/` on Vercel (project `walltime`), Supabase project `walltime` (tables `sessions`, `sends`; the server logs in as `walltime_api`, which can only touch those two).

- `GET /api/data` (WEB_TOKEN or STATS_TOKEN): every live session and climb. `POST /api/data` (WEB_TOKEN only): `saveSession`, `deleteSession`, `saveSend`, `deleteSend`.
- `/api/mcp/<secret>`: the Claude connector (unchanged). `/api/sync`: the old iPhone app's sync.
- `GET/PUT/DELETE /api/photo?send=<id>`: one photo per climb, stored in the `photos` table (bytea, max 1.5 MB). Photos of deleted climbs are purged after 30 days by the keepalive.
- Two people: Riley (WEB_TOKEN) and Freddy (WEB_TOKEN_FREDDY). Every row has an `owner`; each key only sees its owner's rows. The Mac app, the connector and `/api/sync` are Riley's.
- `/api/keepalive`: daily Vercel Cron so the free Supabase project doesn't pause after a week idle.
- Secrets: `~/.config/walltime/secrets.env` and Vercel env (sensitive). Deploy: `cd server && vercel deploy --prod`.

The native iPhone app below is retired (7-day free signing); its notes stay for history.

---

# Wall Time (iPhone app, retired)

Tracks climbing gym time against a weekly goal (iPhone app: 3h, Sunday to Saturday; set in `WeekMath.goal`).

- **Check in / Check out** runs a timer. The check-in is stored server-side, so you can close the page or switch devices and it keeps counting.
- Check-outs over 5 hours ask whether you forgot to check out and let you set the real length.
- **Add a past session** for anything you forgot to log.
- The route shows the week as 9 holds, 30 minutes each. The pace chip compares your total to an even spread across the week.
- History shows the last 12 weeks against the goal line, plus your streak and hit rate.

## Run it

It's published as a claude.ai artifact (storage only works there): https://claude.ai/artifact/XudMtmCjFRnvR9MhBEKkQM. Open it on your phone and add it to your home screen. Add `#demo` to the link to see it with example sessions.

Opening `index.html` directly in a browser also runs the demo and saves nothing.

## Design

Built on the Meniscus design system (React 18 + `meniscus/bundle.js` / `bundle.css`, copied from the Meniscus artifact). Colors are Wall Time's own dark palette, set as tokens at the top of `index.html`.

## Data

Sessions live in the artifact's `db` store:

- `sessions/<id>`: `{start, end, minutes, source: "timer" | "manual"}` (ISO timestamps)
- `state/active`: `{startedAt}` while checked in

Only the owner can write. Anyone you share the link with can see your progress but can't edit it.

To change the goal, edit `GOAL` (minutes) at the top of the script and republish.

## iPhone app

`ios/` is a native SwiftUI version (iOS 26+, real Liquid Glass) with its own on-phone storage. It doesn't share data with the web page, but it does sync with the cloud server below.

- `ios/project.yml` → `xcodegen generate` (in `ios/`) rebuilds `WallTime.xcodeproj`.
- Open `ios/WallTime.xcodeproj` in Xcode, pick your Personal Team under Signing & Capabilities, plug in your iPhone, hit Run.
- Free Apple ID installs expire after 7 days. To renew: plug in, unlock, and run `renew-walltime` from any Terminal (a link to `renew.sh` in `/opt/homebrew/bin`). Your data stays.
- In the simulator it runs on example data; on the phone it starts empty.
- Reminders: Thursday 6 PM and Saturday 10 AM if you're short of the goal, plus "Still climbing?" 4 hours after a check-in.
- Set the gym from the Mac (phone plugged in): `xcrun devicectl device process launch --device <phone> --terminate-existing --environment-variables '{"WALLTIME_SET_GYM": "lat,lon,Name"}' com.rileyherz.walltime`. Current gym: Isaac Climbing Gym TLV (32.0649739, 34.7894696).
- Top up a past week from the Mac: launch with `--environment-variables '{"WALLTIME_TOPUP_WEEK": "weeksAgo,minutes"}'` (adds the shortfall as one hand-added session that Saturday at 6 PM; receipt in the app's `Documents/topup.txt`).

## Cloud sync and the Claude connector

`server/` is a small Vercel project (`walltime`, https://walltime-eta.vercel.app, region fra1) over a Supabase Postgres project (`walltime`, Frankfurt). It has one table, `sessions`; the server logs in as `walltime_api`, a role that can only read and write that table.

- **Claude connector:** `POST /api/mcp/<MCP_URL_SECRET>` (MCP over HTTP). Add the URL in claude.ai → Settings → Connectors → Add custom connector; it then works on web, desktop and phone. Tools: `log_session`, `list_week`, `week_total`, `delete_session`. Weeks are Sunday to Saturday, Israel time, goal 3h.
- **App sync:** `POST /api/sync` with `Authorization: Bearer <SYNC_TOKEN>`. The app sends every session (plus deletes) and gets every row back; both sides keep the newer `updatedAt` per id. It runs when the app opens and two seconds after each change; offline, the phone's own log carries on and the next sync catches up. Settings → Cloud Sync shows the last sync. The app's `Documents/sync.txt` is a receipt of the last sync.
- **Secrets** live in `~/.config/walltime/secrets.env` on the Mac (never in git) and in Vercel's environment settings. `renew-walltime` passes the URL and token to the app at launch; the app keeps them in its Keychain. The connector URL is in `~/.config/walltime/connector-url.txt`.
- **Rotate a secret:** `openssl rand -hex 24`, update it in `secrets.env` and with `vercel env rm/add` (in `server/`), redeploy, then run `renew-walltime` (sync token) or re-add the connector (URL secret).
- **Deploy:** `cd server && vercel deploy --prod`. Tests: `npm test`; end to end against the live server: `BASE_URL=https://walltime-eta.vercel.app npm run smoke` (logs and deletes a test session).
- Supabase pauses free projects after 7 days with no activity. Opening the app or using the connector counts. If it pauses, resume it in the Supabase dashboard; the app keeps working offline meanwhile.
