# UCD Academic Hub: web version

The desktop app's calendar, dashboard, GPA calculator, modules and tasks as a website, with one shared copy of your data.

## Using it

1. Open the site and choose a password. The first visitor sets it, so do this as soon as the site is deployed.
2. In **Settings**, choose **Import desktop data** and pick `academic-hub.properties` from the `.ucd-academic-hub` folder in your Windows user folder. Importing again later updates matching items and leaves everything else alone.
3. Open the same address on your other devices and sign in. On an iPhone or iPad, **Share > Add to Home Screen** makes it open like an app.

The desktop app and the website do not sync with each other. **Download a backup** saves a file in the desktop app's own format.

## How sharing works

- Each device keeps a copy, so the app opens and accepts edits offline. Edits are sent about a second after they are made, or when the connection returns.
- The server merges copies item by item. Edits to different items never overwrite each other. If the same item is edited in two places, the later edit wins.
- A device picks up changes when it is opened or brought back into view. It does not poll in the background, because that would eat into Vercel's free storage allowance.

## Layout

```text
api/        Vercel functions: session (password) and sync (shared data)
lib/        Sign-in, storage and HTTP helpers used by the functions
public/     The site. Plain JavaScript modules with no build step
  js/calc.js, grades.js, dates.js   Calculations
  js/model.js                       Data format and merging, shared with the server
  js/properties.js                  Desktop app file format
  js/sync.js                        Local copy and syncing
  js/sheet.js                       The panel for adding and editing
test/       Tests, including figures produced by the desktop app's Java code
```

## Development

Needs Node 22 or newer.

```sh
npm install
npm test
npm run dev    # http://localhost:3000, with data kept in web/.data
```

When adding a file to `public/`, list it in `public/sw.js` too. A test checks this.

## Deployment

Deploy to Vercel with **Root Directory** set to `web`, and connect a **private** Blob store to the project. No other settings are needed.

Preview deployments keep their password and data in a separate `preview/<branch>/` folder of the store, so testing a branch never touches the real data.

**Forgotten password:** delete `auth.json` from the Blob store in the Vercel dashboard, then open the site and choose a new one. Your data is in `hub.json` and is not affected. Devices that were signed in will need to sign in again, within about five minutes.
