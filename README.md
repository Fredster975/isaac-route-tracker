# Isaac route tracker

A bouldering logbook for you and your friends at Isaac climbing gym in Tel Aviv. It uses Isaac's Tokyo-style colour grading (11 colour levels, pink to black) and its four boulder sectors, one of which resets every Sunday.

**Try the preview:** open the GitHub Pages site for this repo. With no Supabase project connected it runs with sample problems and climbers, and nothing is saved.

## Features

- **Problems:** add problems with a colour level, hold colour, sector, setter, date and wall photos. Strip one problem, or reset a whole sector at once.
- **Logging:** mark each problem as Flash (一撃), Completed (完登) or Project, and vote whether it feels soft or hard for its colour.
- **Stamp card:** your count per colour level, up to your hardest level, with a toggle to show all 11.
- **Sessions:** start and end a gym session to track your hours. Each session lists what you climbed.
- **History:** climbs per week over the last 12 weeks, and a week picker to see what was on the wall in past weeks.
- **Friends:** everyone signs in with their own account, has their own logbook, and sees a feed of friends' recent climbs.
- **Sector rotation:** shows which sector resets next Sunday, and flags your projects that are about to be stripped.

## Run your own copy for your group

It's a single static page (`index.html`) plus a free [Supabase](https://supabase.com) project for accounts, data and photos. One person sets it up once, and friends just open the link and sign in. Setup takes about 15 minutes.

### 1. Create the Supabase project
1. Sign up at [supabase.com](https://supabase.com) and create a new project (the free plan is enough).
2. Open **SQL Editor**, then **New query**. Paste in the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates the tables, the security rules, live updates and the `photos` storage bucket.

### 2. Put the app online
1. Fork this repo (or use **Use this template**).
2. In your fork, open **Settings > Pages**, set the source to **Deploy from a branch**, then pick `main` and `/ (root)`. After a minute your app is live at `https://<your-username>.github.io/isaac-route-tracker/`.

### 3. Connect the two
1. In Supabase, open **Project Settings > API**. Copy the **Project URL** and the **anon public** key.
2. Edit [`config.js`](config.js) in your fork and paste them in:
   ```js
   window.ISAAC_CONFIG = {
     supabaseUrl: "https://abcdefgh.supabase.co",
     supabaseKey: "eyJhbGciOi..."
   };
   ```
   The anon key is meant to be public: it can only do what the rules in `schema.sql` allow. **Never** paste the `service_role` key.
3. In Supabase, open **Authentication > URL Configuration**. Set **Site URL** to your GitHub Pages address and add it under **Redirect URLs**. Sign-in links won't open your app without this.

### 4. Invite friends
Send them the GitHub Pages link. Each person enters their email, taps the sign-in link they receive, and picks a name.

**Who can see what:** anyone who signs in to your copy sees the shared board and everyone's logbooks, and can add or strip problems. Photos are in a public bucket, so anyone with a photo's link can view it. Once your friends have joined, you can stop new sign-ups in Supabase under **Authentication > Providers > Email** (turn off "Allow new users to sign up").

**Free plan notes:** Supabase pauses free projects after about a week without use. Open the Supabase dashboard to restore it. Photos are shrunk to about 1600px before upload, so the free storage lasts a long time.

## Using it at another gym

The gym-specific parts are near the top of the script in `index.html`:
- `LV`: the colour levels, easiest first, with their colours
- `SEC`: the sectors, in the order they reset
- the week starts on Sunday (`weekStart`)

Change those, and the title and text in the HTML, and it works for any gym that grades by colour.

## Files

| File | What it is |
|---|---|
| `index.html` | The app ("Stamp rally" design) |
| `config.js` | Your Supabase project's URL and public key |
| `supabase/schema.sql` | Database tables, security rules and photo storage |
| `classic.html` | The earlier dark design. It only runs as a Claude artifact or as a sample-data preview |
| `DESIGN.md` | The design brief for the current look |

`index.html` also runs as a Claude artifact: inside Claude it uses the artifact's own storage instead of Supabase.

## License

[MIT](LICENSE)
