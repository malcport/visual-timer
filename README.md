# Visual Timer

A visual clock aimed at helping children understand the concept of time since,
unfortunately for them, this is something they need to master. It contains 3
modes - clock, count-down and count-up, showing how time flows visually using
coloured dots.

A big digital readout sits in the middle of a ring of 60 dots, and the dots do
the explaining: they fill up as time passes, or drain away as time runs out.

| Mode           | Digital readout        | The ring of dots                                        |
| -------------- | ---------------------- | ------------------------------------------------------- |
| **Clock**      | the time of day        | one dot lights up per second, filling once a minute      |
| **Count down** | time left              | starts full and empties, green → amber → red as it drains |
| **Count up**   | time elapsed           | fills up, once round per minute                          |

No build step, no dependencies, no network calls. It is a plain HTML/CSS/JS
progressive web app that works offline and installs on Android.

## Run it

```bash
npm start
```

That serves the folder on <http://localhost:8080>, bound to this machine only —
nothing is reachable from the network.

Any static file server works, since the app is just files. Opening `index.html`
straight from disk works too, except that the service worker (offline mode) and
installing need `http://` or `https://`.

## Install on Android

Put the folder on a host your phone can reach over **HTTPS** — public or
private, both work, and installing needs no app store:

1. Deploy the folder. GitHub Pages, Netlify, Cloudflare Pages and Vercel all
   host it free with HTTPS; any web server or private/intranet host you already
   run is equally fine, as long as it serves HTTPS.
2. Open the URL in Chrome on the phone. Tap the **Install** button in the app's
   bottom bar, or Chrome's menu → *Add to home screen*.
3. It launches full screen with no browser chrome, and works with no signal
   afterwards — the service worker keeps the whole app on the device.

HTTPS is not a style preference here: service workers and install prompts are
disabled on plain `http://` for anything but `localhost`, so an `http://` host
gives you a web page rather than an installable app.

`_headers` sets `nosniff`, `X-Frame-Options` and `Referrer-Policy` on Netlify
and Cloudflare Pages, which read that file automatically. On other hosts set the
same three in your server config. The content security policy is a meta tag in
`index.html`, so it applies everywhere regardless.

To get an actual `.apk`/`.aab` for the Play Store, wrap this same URL with
[Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) or
[PWABuilder](https://www.pwabuilder.com/) — both turn a PWA into a Trusted Web
Activity without changing this code.

## Using it

- **Presets** — tap a chip (30s … 60m) to set the countdown.
- **Drag the ring** — with the countdown stopped, drag around the dial to set
  1–60 minutes. Straight up is 60, right is 15, down is 30.
- **± buttons** — a whole minute at a time, never below one minute.
- **Ring scale** (`◕` / `◔`) — either the ring is the *whole* countdown, so a
  3 minute timer still starts with all 60 dots, or the ring is a *60 minute*
  clock face, so 15 minutes fills a quarter of it. The first is easier for
  little kids; the second teaches what the length really means.
- **🔔 / 🔕** — chime when the countdown ends.
- **🌙 / ☀️** — night and day colours.
- **⛶** — full screen.
- Keyboard: `space` start/pause, `r` reset, `1` `2` `3` switch mode, `f` full screen.

The screen is kept awake while a timer runs, settings are remembered, and a
running countdown survives a reload or an app restart — it counts against the
wall clock, not against how long the page was open.

## Files

```
index.html            markup for all three modes
styles.css            layout and theming (portrait, landscape, small phones)
app.js                clock/countdown/stopwatch logic and the dot ring
manifest.webmanifest  PWA metadata for installing
sw.js                 offline cache of the app shell
icons/                generated PNG icons
tools/gen-icons.mjs   redraws the icons (npm run icons)
tools/serve.mjs       the little dev server (npm start)
```

Editing the app while a service worker is installed can serve you the previous
version once: reload a second time, or bump `CACHE` in `sw.js`.
