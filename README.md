# Moments Timer

A calm visual timer for Obsidian. A colored disc shrinks as time passes, so you can see how much is left at a glance while you write.

![Dragging the disc to 25 minutes, then watching it shrink until time is up](docs/moments-timer.gif)

*Sped up: 25 minutes in about 6 seconds.*

It is the Obsidian version of [Moments](https://moments.guacamayalab.com), a free visual timer by [Guacamaya Lab](https://guacamayalab.com).

## Features

- **Sidebar panel**: drag the disc to set 1–60 minutes, or focus it and use the arrow keys. Start, pause, add a minute, reset, name the timer, or pick a quick time (5, 10, 15, 25, 45 or 60 minutes).
- **Status bar**: the time left shows at the bottom of the window while a timer runs or is paused. Click it to open the panel. (Obsidian has no status bar on phones.)
- **Commands**: open the panel, start or pause, add one minute, reset, start 5–60 minutes, or "Start a timer for…" and type a time like `25`, `10m`, `1:30`, `1h15` or `90s`. Each command shows a short confirmation. You can give any of them a hotkey in **Settings → Hotkeys**. There are no default hotkeys.
- **When time is up**: a notice, an optional soft chime, an optional system notification, and the disc's center changes color.
- **Keeps going**: the timer is saved with the plugin, so it carries on if you close and reopen Obsidian. If it finished while Obsidian was closed, you won't get a late chime.
- **Offline**: no account, no network requests, no tracking.

## Settings

- **Color**: red, sage, ocean, lavender, golden or clay. Each has a light and a dark version that follows your theme.
- **Default length**: the length of a new timer. Changing it also changes the current timer if it hasn't been started.
- **Chime when time is up**: on by default.
- **System notification** (desktop only): off by default; asks your system for permission when turned on.
- **Show in status bar**: on by default.
- **Show digits in the panel**: turn off to see only the disc.

## Install

From Obsidian: **Settings → Community plugins → Browse**, search for "Moments Timer", then install and enable it. Open it from the timer icon in the left ribbon.

By hand: download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest), put them in `<your vault>/.obsidian/plugins/moments-timer/`, then enable **Moments Timer** under **Settings → Community plugins**.

## Limits

- The chime and notices need Obsidian to be open. A sleeping computer or phone may miss them.
- Sound can only play after your first click or key press in Obsidian (a browser rule).
- One timer per vault. Shared timers, like rooms on the Moments website, are not in the plugin.

## Development

```sh
npm install
npm test          # timer logic and dial math
npm run build     # makes main.js
```

`npm run test:browser` runs the panel in a browser against a small stand-in for Obsidian's API (`test/harness/obsidian-shim.js`). It needs [Playwright](https://playwright.dev) (`npm i -D playwright && npx playwright install chromium`). It is not real Obsidian, so check changes in a vault too.

The timer logic in `src/core/` is copied from the Moments website's shared code, so both behave the same.

To release: set the same version in `manifest.json`, `package.json` and `versions.json` and commit. Then on GitHub, publish a new release with a tag named exactly that version (for example `1.0.1`). The release workflow builds the plugin and attaches the three files.

## License

[MIT](LICENSE) © 2026 Guacamaya Lab
