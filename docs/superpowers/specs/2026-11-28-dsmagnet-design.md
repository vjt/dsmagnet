# dsmagnet — design

Date: 2026-11-28. Status: approved by the owner (short design, small project).

## Intent

Drive Synology Download Station from an iPhone on the home network. The everyday move: on a
torrent site, long-press a magnet link, Copy, open dsmagnet, paste, pick a folder, go. Then
watch the downloads, pause, resume, delete.

Why: the official mobile app (DS get) is gone, the third-party ones are paid or subscriptions,
and the DSM web UI is not usable on a phone. Download Station itself works fine and must stay
the only thing that touches the files.

## Goals

- One mobile-first screen: magnet field, destination folder, Add; below it the task list with
  progress, speed, pause / resume / delete.
- Installable on the iPhone Home Screen (PWA: manifest, icons, standalone display).
- Native to DSM: installed from Package Center (manual install of a `.spk`), listed in the DSM
  main menu, served by DSM's own web server from `/webman/3rdparty/dsmagnet/`, same origin as
  DSM, DSM login.
- Works over HTTP and HTTPS. Over HTTPS (secure context) a "Paste from clipboard" button reads
  the clipboard; over HTTP the user pastes into the field.
- Zero runtime dependencies, no build step for the UI: plain HTML, CSS, JavaScript modules.
- Public repository, MIT, English README with install steps.

## Non-goals

- No search, no search plugins, nothing that gets past captchas or Cloudflare challenges.
- No access from outside the home network, no reverse proxy setup.
- No registration as the `magnet:` handler: iOS Safari does not offer it (as far as we know;
  not worth building on), and Chromium's version needs HTTPS and an installed PWA.
- No iOS Shortcut: the owner wants copy and paste, nothing more.
- No `.torrent` file upload in the first version (magnet and http(s) URLs only).

## Anti-goals (a failure even if it works)

- Anything other than Download Station writing downloaded files (permission mess).
- A web server, Web Station virtual host, or container of its own.
- A frontend toolchain (npm install, bundler) to produce the shipped files.

## Constraints (measured on the target NAS, 2026-11-28)

- DSM 7.2.2-72806, Download Station 4.1.2-5012, DSM served on 80/443/5000.
- `SYNO.API.Info` lists: `SYNO.API.Auth` v1–7, `SYNO.DownloadStation2.Task` v1–2 and
  `.Task.List` v1–2 (JSON request format, `entry.cgi`), `SYNO.DownloadStation.Task` v1–3
  (`DownloadStation/task.cgi`), `SYNO.DownloadStation2.Settings.Location` v1,
  `SYNO.FileStation.List` v1–2.
- Unsigned third-party packages install and run (a SynoCommunity package is installed there).
  `/usr/syno/synoman/webman/3rdparty/<name>` is a symlink to the package's `dsmuidir`.
- iOS: `navigator.clipboard.readText()` needs a secure context and a user tap (iOS then shows
  its own Paste confirmation). A Home Screen web app keeps its own cookies, separate from
  Safari: the user logs in once inside it.
- The owner's account has 2FA possible: login must accept an OTP code.

## Approaches considered

1. **SynoCommunity Transmission + a Transmission web UI (Flood)** — no code, but a second
   download daemon next to Download Station: files owned by another user, and Download
   Station's features lost. Rejected.
2. **Static app on Web Station** — DSM-native package, but a separate origin from DSM: the
   Download Station API then needs its own session handling and CORS. Rejected.
3. **DSM third-party app package (`.spk`, UI under `/webman/3rdparty/`)** — same origin as
   DSM, DSM's own web server, DSM login, shows up like any other app. **Chosen.**

For getting the magnet in: protocol handler (not on iOS), iOS Shortcut (owner: too much),
copy and paste (**chosen**: paste button on HTTPS, plain field always).

## Design

### Package

- `noarch` `.spk`, built by `tools/build-spk.sh` (tar only; runs on Linux and macOS): `INFO`
  (`dsmuidir="ui"`, `os_min_ver` DSM 7.0, `startable` as needed for a UI-only package),
  `conf/privilege` (run as the package user), `scripts/` (minimal lifecycle scripts),
  `package.tgz` with `ui/`, package icons.
- `ui/config` registers a DSM main-menu entry that opens the app at
  `/webman/3rdparty/dsmagnet/index.html` in a new browser tab (exact `config` keys: builder
  measures against DSM 7.2 and known third-party packages).
- Released as a GitHub release asset `dsmagnet-<version>-noarch.spk`.

### UI

```
┌───────────────────────────────┐
│ dsmagnet              ⎋ logout│
│ [ magnet:?xt=urn:btih:…     ] │
│ [📋 Paste from clipboard]      │  (HTTPS only)
│ Folder: [ video/film      ▾ ] │
│ [           Add             ] │
├───────────────────────────────┤
│ Ubuntu 26.04 ISO       62%    │
│ ███████░░░░  4.1 MB/s ⏸ 🗑    │
│ Some.Show.S01E02      done    │
│ ███████████        ▶ 🗑       │
└───────────────────────────────┘
```

- Login screen when there is no session: account, password, OTP (shown when DSM asks for it).
- Folder picker: shared folders, then subfolders, one level at a time; the last choice is
  remembered (localStorage); the default is Download Station's own default location.
- On load and on focus, if the field is empty and the page is a secure context, nothing is
  read automatically (iOS would prompt): the button does it on tap. A pasted value is checked
  (`magnet:` or `http(s)://`) before Add is enabled.
- Task list refreshes every 3 s while the page is visible, stops when hidden.
- Text in English, Italian when the browser language is Italian (builder's call, kept tiny).

### API use (same origin, `fetch` to `/webapi/entry.cgi` and friends)

- Login: `SYNO.API.Auth` `login` with `session=DownloadStation`, `format=cookie`,
  `enable_syno_token=yes`, optional `otp_code`; keep the `synotoken` and send it as
  `X-SYNO-TOKEN`. Logout: `SYNO.API.Auth` `logout`.
- If a DSM desktop session already exists in the same browser, reusing it is welcome but not
  required (builder measures whether the cookie plus a token fetch works).
- Add: `SYNO.DownloadStation2.Task` `create` (`type=url`, the URL, `destination`).
- List / pause / resume / delete: `SYNO.DownloadStation2.Task` (or `SYNO.DownloadStation.Task`
  v1–3, the documented one) — the builder measures parameter names against the live API
  (`SYNO.API.Info`, real calls) and records them in the README or a `docs/api.md`.
- Folders: `SYNO.FileStation.List` `list_share` and `list` (directories only); default
  location from `SYNO.DownloadStation2.Settings.Location` `get`.

### PWA

- `manifest.webmanifest` (name, icons 180/192/512, `display: standalone`, scope
  `/webman/3rdparty/dsmagnet/`), `apple-touch-icon`, theme colour.
- A service worker only on secure contexts, caching the app shell; API responses never cached.

### Tests and checks

- Pure logic (URL validation, size/speed/progress formatting, API response mapping) in plain
  modules with `node --test` tests, run in GitHub Actions only (not on the dev Pi).
- `tools/build-spk.sh` runs in CI and the `.spk` is checked for its layout.
- Real check: install the `.spk` on the NAS, add a magnet from the iPhone, see it in Download
  Station's own UI with the chosen destination.

## Operational (not in the repo)

- Download Station's own search plugins (built-in and user ones) are turned off on the owner's
  NAS; two dead user plugins were already archived on 2026-11-28.

## Left to the builder

- Exact DSM `config` / `INFO` / `privilege` / lifecycle-script contents for a UI-only package.
- Exact Download Station API parameters, measured live.
- Icons (simple, original), colours, wording.
