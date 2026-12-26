# DSM Web API used by dsmagnet

Measured on DSM 7.2.2-72806 with Download Station 4.1.2-5012, by calling the API on the NAS
(`/usr/syno/bin/synowebapi --exec api=… method=… version=… <param>=<json>`), reading
Download Station's own `webapi/*.lib` descriptors and the calls its web UI makes. Only field
names and shapes are recorded here.

## Transport

- Every call is a `POST` to `/webapi/entry.cgi` on DSM's own origin (the port DSM is served
  on), body `application/x-www-form-urlencoded` with `api`, `method`, `version` and the
  parameters. The app sends `credentials: "same-origin"` and, after login, the
  `X-SYNO-TOKEN` header.
- `SYNO.API.Info` reports `requestFormat: "JSON"` for `SYNO.DownloadStation2.Task`,
  `SYNO.DownloadStation2.Settings.Location` and `SYNO.FileStation.List`: every parameter
  value of those APIs is sent JSON-encoded (`url=["magnet:?…"]`, `destination="video/film"`,
  `force_complete=false`). `SYNO.API.Auth` has no `requestFormat`: plain values.
- Reply: `{"success": true, "data": {…}}` or `{"success": false, "error": {"code": N}}`.
- Without a session every call above answers `{"error":{"code":119},"success":false}`.
  Session codes: 105 (no permission / session gone), 106 (timeout), 107 (interrupted by a
  duplicate login), 119 (SID not found).

## Login and logout — `SYNO.API.Auth` v6

- `login`: `account`, `passwd`, `session=DownloadStation`, `format=cookie`,
  `enable_syno_token=yes`, `otp_code` when the account has 2-step verification.
  `data.synotoken` is the value for `X-SYNO-TOKEN`; the session itself is the cookie.
- Error codes (Synology's documentation, not measured with real credentials): 400 no such
  account or wrong password, 401 account disabled, 402 permission denied, 403 2-step code
  required, 404 2-step code wrong, 406 2-step enforced but not set up, 407 IP blocked.
- `token` (no parameters): the synotoken of the session the browser's cookie belongs to, whoever
  opened it: the same one the login gave, and both stay good. DSM's own pages take up a session this
  way. Error 400 without a session, and without the `Origin` and `Referer` headers a browser sends.
- `logout`: `session=DownloadStation`. It ends the session of the cookie, a DSM desktop one too.
- Measured with `tools/session-check.sh`, for a session opened by DSM (`session=webui`) and one
  opened by dsmagnet.

## Tasks — `SYNO.DownloadStation2.Task` v2

Methods (v2): `create`, `list`, `get`, `delete`, `pause`, `resume`, `edit`,
`delete_condition`, `pause_condition`, `resume_condition`.

### list

Params: `type=["emule"]`, `type_inverse=true` (everything but eMule, as Download Station's
UI does), `additional=["detail","transfer"]`. Without `limit`/`offset` every task comes back
(`total` equals the number returned). `sort_by`, `order`, `offset`, `limit` page it.

```
data: { offset, total, task: [ {
  id: "dbid_N", title, type ("bt", "http", …), status (int), size (bytes), username,
  additional: {
    detail:   { destination ("share/sub", no leading slash), uri, created_time,
                started_time, completed_time, waiting_seconds, seed_elapsed,
                connected_peers, connected_seeders, connected_leechers, total_peers,
                total_pieces, extract_password },
    transfer: { size_downloaded, size_uploaded, speed_download, speed_upload,
                downloaded_pieces } } } ] }
```

While a magnet's metadata is not resolved yet, `title` is the magnet URI itself and `size`
is 0.

`get` takes `id=[…]` and the same `additional`, and returns `data.task` with the same shape.

### create

Params: `type="url"`, `url=["<magnet or http(s) URL>"]`, `destination="share/sub"` (no
leading slash), `create_list=false`. Reply: `data: { task_id: ["dbid_N"], list_id: [] }`.

- A destination that does not exist: error 403 ("Destination folder does not exist").
- The same unresolved magnet twice: accepted, two tasks. Download Station reports a known
  duplicate as 1915.

### pause, resume, delete

Params: `id=["dbid_N", …]`; `delete` also `force_complete=false`.

- `pause` replies `success: true` with no data.
- `resume` and `delete` reply `data: { failed_task: [ { id, error } ] }` with `error: 0`
  for each task that worked: a non-zero `error` there is a failure even with
  `success: true`.
- An unknown id: `success: false`, `error: { code: 544, errors: { failed_task: [ { id,
  error: 544 } ] } }`.

### Status codes

1 waiting, 2 downloading, 3 paused, 4 / 13 / 14 finishing, 5 finished, 6 hash checking,
7 preseeding, 8 seeding, 9 file host waiting, 10 extracting, ≥ 101 error.

### Error codes (Download Station's own messages)

| code | message |
|---|---|
| 401 | Number of download tasks has reached the maximum limit. |
| 402 | You are not authorized to access this folder. |
| 403 | Destination folder does not exist. |
| 502, 512 | Synology server is busy. Please try again later. |
| 519 | Failed to establish network connection. |
| 521 | Failed to finish the requested operation. |
| 522 | No writeable shared folder found. |
| 523 | Quota reached. |
| 543 | Temporary download location no longer exists or is crashed. |
| 544 | (unknown task id, measured) |
| 545 | This service is only available during the time specified in the download schedule. |
| 1204 | You are not authorized to access this folder. |
| 1900 | The URL should start with http://, https://, ftp://, ftps://, sftp://, magnet:, or thunder://. |
| 1902 | One or more download link(s) cannot be added |
| 1908 | Download Service is disabled. |
| 1914 | Destination folder's file system does not allow single file size over 4GB. |
| 1915 | The file you are trying to download already exists in your or other users' download queue. |
| 1916 | The file you are trying to download already exists in the destination folder. |
| 1917 | Please select the destination folder first. |

## Default folder — `SYNO.DownloadStation2.Settings.Location` v1

`get` (no params): `data: { default_destination, enable_torrent_nzb_watch,
torrent_nzb_watch_folder, enable_delete_torrent_nzb_watch }`. `default_destination` is per
user and may be `""`.

## Folders — `SYNO.FileStation.List` v2

- `list_share`: `data: { offset, total, shares: [ { name, path ("/name"), isdir } ] }`.
- `list`: `folder_path="/share/sub"`, `filetype="dir"`:
  `data: { offset, total, files: [ { name, path ("/share/sub/name"), isdir } ] }`.
  A folder that does not exist: error 408.

Download Station's `destination` is the File Station path without the leading slash.
