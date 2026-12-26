# dsmagnet

![dsmagnet: a phone pulling downloads out of a home NAS with a magnet](docs/cover.jpg)

A small DSM package that gives Synology Download Station a phone-friendly web app. Copy a
magnet link on your phone, open dsmagnet, paste, pick a folder, Add. Below that, your
downloads: progress, speed, pause, resume, delete. Download Station still does all the
downloading; dsmagnet only talks to it through DSM's own API, with your DSM login.

<img src="docs/screenshot.png" alt="dsmagnet on a phone: the add form, the filters and the task list (sample data)" width="320">

- Served by DSM itself from `/webman/3rdparty/dsmagnet/`: no web server, container or port of
  its own.
- Installable on the iPhone (or Android) Home Screen as a web app.
- Plain HTML, CSS and JavaScript modules. No dependencies, no build step for the app.
- English, and Italian when the browser asks for it.

Tested on DSM 7.2.2 with Download Station 4.1.2. It needs DSM 7 and Download Station.

## Install

1. Download `dsmagnet-<version>-noarch.spk` from the
   [latest release](https://github.com/vjt/dsmagnet/releases/latest)
   ([all releases](https://github.com/vjt/dsmagnet/releases)).
2. In DSM: **Package Center → Manual Install**, pick the file. The package is not signed by
   Synology, so DSM may warn about a third-party package: confirm to go on.
3. dsmagnet appears in DSM's main menu, and the app is at
   `http(s)://<your-nas>:<dsm-port>/webman/3rdparty/dsmagnet/index.html`.

Every DSM user who can use Download Station can use dsmagnet: they log in with their own DSM
account (2-step verification codes are supported) and see their own downloads. In a browser that
is already logged in to DSM there is nothing to type: dsmagnet uses that login, and **Log out**
ends it for both.

## On the phone

1. Open the app URL in Safari, over **HTTPS** (DSM's HTTPS port).
2. **Share → Add to Home Screen.**
3. Open it from the Home Screen and log in once: a Home Screen app keeps its own login,
   separate from Safari's.

To add a download: long-press a magnet link (or an `http(s)` link to a `.torrent` or a file),
**Copy**, open dsmagnet, tap **Paste from clipboard** (iOS asks you to confirm the paste), check
the folder, **Add**. The last folder you chose is remembered; the first time it is Download
Station's default folder, or your first shared folder.

### HTTP or HTTPS

Over plain HTTP everything works except two things browsers only allow on HTTPS: the **Paste
from clipboard** button (paste into the field by hand instead) and the offline app shell (the
service worker). For a Home Screen app, use HTTPS.

## What it does not do

- No search, no search plugins. Find the link in the browser, copy it.
- No `.torrent` file upload: magnet links and `http(s)` URLs only.
- No access from outside your network: it is as reachable as your DSM is, nothing more.
- No `magnet:` link handler: iOS does not let web apps register one.

## Development

- `ui/` is the app as shipped. `ui/lib/` holds the logic (DSM API client, URL check,
  formatting, translations, polling), tested with `node --test` in `test/`.
- `tools/build-spk.sh` builds `dist/dsmagnet-<version>-noarch.spk` (needs only `sh`, `sed` and
  `tar`); `tools/check-spk.sh` checks its layout. The version comes from `package.json` and
  must match `VERSION` in `ui/sw.js`.
- `tools/make-icons.sh` redraws the icons (ImageMagick).
- `tools/browser-check.mjs` runs the app in a Chrome with remote debugging against a slow fake
  DSM, and prints what the screen shows while it loads, logs in, logs out and loses its session.
- `tools/session-check.sh` measures on a real DSM how a session is opened, taken up and closed.
- GitHub Actions runs the tests, builds and checks the package on every push, and attaches the
  `.spk` to a release for every `v*` tag.
- The DSM API calls, measured against a real NAS, are written up in [docs/api.md](docs/api.md).

## License

MIT, see [LICENSE](LICENSE).
