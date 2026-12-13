# Isaac route tracker

A bouldering logbook for Isaac climbing gym in Tel Aviv. It uses Isaac's Tokyo-style colour grading (11 colour levels, pink to black) and its four boulder sectors, one of which resets every Sunday.

## Features

- **Problems:** add problems with a colour level, hold colour, sector, setter, date and wall photos. Strip one problem, or reset a whole sector at once.
- **Logging:** mark each problem as Flash, Completed or Project, and vote whether it feels soft or hard for its colour.
- **Stamp card:** your count per colour level, up to your hardest level, with a toggle to show all 11.
- **Sessions:** start and end a gym session to track your hours. Each session lists what you climbed.
- **History:** climbs per week over the last 12 weeks, and a week picker to see what was on the wall in past weeks.
- **Friends:** each friend has their own logbook, plus a feed of their recent climbs.
- **Sector rotation:** shows which sector resets next Sunday, and flags your projects that are about to be stripped.

## Files

| File | What it is |
|---|---|
| `index.html` | The current app ("Stamp rally" design) |
| `classic.html` | The earlier dark design, kept as it was |
| `DESIGN.md` | The design brief for the current look |

Each app is a single self-contained HTML file.

## Running it

The live, shared version runs as a Claude artifact. That's where saved data, accounts, friends' profiles and photo uploads come from (the artifact's `db`, `user` and `assets` capabilities).

Opened anywhere else, such as from a local file or GitHub Pages, the page runs in preview mode. It shows sample problems and climbers, and changes aren't saved.
