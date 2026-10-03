# ForLok API Contracts (v1)

Base URL: `http://<host>:5000/api/v1` (mobile app sets its own `EXPO_PUBLIC_API_URL`).
Auth: `Authorization: Bearer <JWT>`. Errors are always `{ "error": { "code", "message" } }`.

| Code | Meaning |
|---|---|
| `400` | `INVALID_*` — bad params/reason/status/id |
| `401` | `UNAUTHORIZED` — missing/invalid/expired token |
| `403` | `FORBIDDEN_*` — role not allowed or protected field |
| `404` | `NOT_FOUND` · request-otp mode gates: `ACCOUNT_NOT_FOUND` (login on unregistered number), `ACCOUNT_EXISTS` (signup on registered number) |
| `409` | `DUPLICATE_*` — already upvoted/flagged |
| `413` | `FILE_TOO_LARGE` |
| `422` | `VALIDATION_ERROR` — body shape/value wrong |

---

## Auth (`/auth`)

### POST `/auth/request-otp` — rate-limited (15/5min/IP)
Body: `{ contact: "+91 98351 90214", mode?: "signup"|"login" }` (`contact` normalized: strips `+91`/`0`; must be a 10-digit Indian mobile starting 6-9 → else `400 INVALID_CONTACT`)
- **`mode` gates (server-side, fail-fast — before any OTP is minted):** `mode:"login"` with an **unregistered** number → `404 ACCOUNT_NOT_FOUND` ("No account found for this number. Sign up to create an account."); `mode:"signup"` with an **already-registered** number → `404 ACCOUNT_EXISTS` ("An account already exists for this number. Log in instead."). Both carry the same `{ error: { code, message } }` shape on 404. A blocked request mints no OTP, so it consumes **no** per-contact cooldown/budget — an immediate repeat returns 404 (never 429) and a same-number request in the other mode succeeds right away. The per-IP limiter (15/5min) still counts every HTTP request as coarse anti-enumeration. Omitted/unknown `mode` keeps the legacy behavior (no lookup); the app always sends `mode` since the account-gate UI landed.
- OTP is 6-digit, sha256-hashed, **single-use**, 5-min TTL (`OTP_TTL_MINUTES`), max 3 attempts (`OTP_MAX_ATTEMPTS`).
- Per-contact anti-spam: `OTP_RESEND_COOLDOWN_SECONDS` (default 30) between requests; `OTP_MAX_REQUESTS_PER_WINDOW` (default 5) per `OTP_REQUEST_WINDOW_MINUTES` (default 10). Exceeded → `429` with `{ error: { code: "RATE_LIMITED"|"TOO_MANY_REQUESTS", message, retryAfter: <seconds> } }` (message includes the wait in seconds).
- Success `200`: `{ message, contact, isNewUser: bool, expiresInMinutes: <OTP_TTL_MINUTES> }`. **Demo mode only** (`SMS_PROVIDER=none` + `SMS_DEMO_MODE=1`): adds `otpDemo: "123456"` so local testers can type the code. With a real provider (`SMS_PROVIDER=fast2sms`) the code is texted via Fast2SMS and **never** appears in the response.

### POST `/auth/verify-otp` — rate-limited (15/5min/IP)
Body: `{ contact: "+91 98351 90214", otp: "123456", name?, pincode?, district?, state?, city?, latitude?, longitude? }`
- Success: `{ token, user: { id, name, contact, role, pincode, district, state, city, latitude, longitude, points, verifiedReports, avatarUrl, badges } }` (30-day JWT, `id` = Mongo `_id`; `latitude`/`longitude` are Number or `null`, write-once).
- Unknown contact + valid OTP → **registration**; requires `name` (≤80), valid 6-digit `pincode`, and (since 2026-08-14) **`state`** explicitly chosen (since 2026-08-15 also **`city`**, which must belong to the chosen state — validated against the backend's cached India dataset, `422` on mismatch, `503 LOCATIONS_UNAVAILABLE` if the dataset can't load). **Pincode is authoritative since 2026-08-15:** the backend resolves it via India Post (`GET /location/pincode/:code`) and stores the **canonical** `state`/`city`/`district` — unknown pincode → `422 PINCODE_NOT_FOUND`; pincode whose canonical state differs from the chosen `state` → `422 LOCATION_MISMATCH`. If the lookup service is unreachable, the server degrades gracefully to format + city-list validation (never blocks signup). `latitude`/`longitude` are optional but must be sent **together** and within valid ranges, else `422 VALIDATION_ERROR`. Missing/invalid values → `422 VALIDATION_ERROR` (`state` must be one of the canonical 36 in `/shared`; `district` is optional and defaults to `city`). Signup flow in the app: pick **State → City** (dependent pickers; city list fetched from `GET /location/cities`).
- Errors (all `401`): `INVALID_OTP` (wrong code; `attemptsLeft` included in the error payload so clients can show "X attempts remaining"), `OTP_EXPIRED`, `ATTEMPTS_EXCEEDED` (3 wrong → record wiped), `OTP_USED` (replay after success or never-requested). Each verification consumes the code — no replay possible.
- Rate-limited per IP (15/5min).

### POST `/auth/admin-login` — rate-limited (20/5min/IP)
Body: `{ email, password }` **or** `{ adminId, password }` → `{ token, admin }` (7-day JWT; `admin.role` = `super_admin`|`city_admin`|`district_admin`; response also carries the account's scope: `stateCode`/`cityId`/`zoneId`, plus `isActive`). The server matches on `email` when the identifier contains `@`, else on `adminId` (legacy district-admin accounts have no email) — the admin portal's login sends whichever identifier the user typed. Password verified against bcrypt hash. **There are no default credentials** — the only seeded admin is the env-driven super admin from `SEED_SUPER_ADMIN_EMAIL`/`SEED_SUPER_ADMIN_PASSWORD` (see `seedData.js`); admin accounts are otherwise provisioned via the admin routes. A deactivated account (`isActive:false`) is refused with `401 ACCOUNT_DISABLED`.

### POST `/auth/worker-login` — rate-limited (20/5min/IP)
Body: `{ workerId, password }` → `{ token, worker }` (7-day JWT; `worker` carries `id, name, department, status, stateCode, cityId, zoneId, isActive`). Match by `workerId` (`WRK-YYYY-NNNN` format); disabled/left-workers (`isActive:false` / `status:'left'`) are refused with `401 ACCOUNT_DISABLED`. Worker tokens are scope-limited: `GET /issues` / `GET /workers/*` return only the worker's `zoneId` rows (per `applyIssueScope`).

> **Identity rule:** JWT claims are the only source of truth. The API **never** accepts `userId` / `authorName` / `reportedBy` from the client — those are derived server-side from `req.user`. Every user-created issue stores `reportedBy.userId = <authenticated user's Mongo _id>`.

> **SMS gateway:** `SMS_PROVIDER=fast2sms` sends real OTPs via Fast2SMS bulkV2 (header `authorization: FAST2SMS_API_KEY`, body `{ route: "otp", variables_values: <code>, numbers: <contact> }`, optional `FAST2SMS_SENDER_ID`). `SMS_PROVIDER=none` = demo mode (console log + optional `otpDemo`). All credentials live in `backend-api/.env` only.

---

## Issues (`/issues`)

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /issues` | public (optional) | Filters (AND): `pincode`, `category`, `status`, `lat`+`lng`+`radiusKm` (default 10). With a JWT each issue gains `hasUpvoted`. Sorted `priorityScore desc, createdAt desc`. **Pagination (opt-in):** passing `page` and/or `limit` (`limit` 1–100, `page` ≥1) switches the response to an envelope `{ success, data: [...], count, pagination: { page, limit, total, totalPages, hasMore } }`; with neither param the legacy bare array is returned (mobile feed/map contract unchanged). **Scope:** `super_admin`/`city_admin`/`district_admin` and `worker` (portal worker-login) accounts are scope-governed — a worker without a `zoneId` sees only their own `assignedWorker.workerId` issues; a scoped account with no usable scope gets `404 NOT_FOUND`. An issue row's `stateCode` is the **canonical 2-letter State code** (e.g. `JH` — never the display name, which lives in `state`), matching the account scope `stateCode` exactly. |
| `GET /issues/:id` | public (optional) | by `ticketId` or Mongo `_id`. |
| `POST /issues` | civilian | Body: `title, description, category|categoryId, pincode, latitude, longitude, locationName?, department?, isSafetyHazard?, slaHours?, photoUrl?, media?: [{type:"image"|"video", url, ...}]` (media ≤6 refs). Awards **+25 points**, creates an **acknowledged** notification + socket `new_issue`. Creator's vote is pre-recorded: starts at `upvotes: 1` with `upvotedBy: [<creator id>]`, so `hasUpvoted: true` immediately and the creator toggling it OFF removes it (never double-counts). |
| `POST /issues/:id/upvote` | civilian | Body `{ asDuplicate?: bool }`. **Toggles** per user (adds/removes from `upvotedBy`). +5 points only on the on-transition. `asDuplicate: true` (duplicate-merge flow) also bumps `duplicateReports` to raise priority — merge path keeps increment semantics. |
| `PATCH /issues/:id/status` | civilian or admin | Body `{ status, note? }`. Admins drive the full lifecycle. Civilian **reporter only** (403 otherwise) may go `Resolved → Verified/Closed` (+10 points, `verifiedReports+1`) or `Resolved → Reported` (reopen). Timeline entry appended every move + notification to the reporter. When an officer/contractor marks work `Resolved`, the reporter receives `resolution_submitted` asking them to review the proof. When the reporter confirms or an admin closes, they receive `resolution_approved`; when a resolved issue is sent back, they receive `resolution_reopened`. |
| `GET /issues/:id/comments` | public | Newest-first. Each: `{ _id, issueId, userId, authorName, text, createdAt }`. |
| `POST /issues/:id/comments` | civilian | `{ text }` (≤500 chars, trimmed, no empty). `authorName` looked up from DB. `commentCount` incremented. |
| `POST /issues/:id/flag` | civilian | `{ reason, note? }`; `reason` ∈ `spam_duplicate|offensive|wrong_location|fake_report|other` (canonical list in `/shared`). Note ≤500. One flag per issue+user → `409 DUPLICATE_FLAG`. **A successful flag flips the issue into the moderation `status: "Flagged"` and increments `flagCount`** (201 body adds `issue: { id, status: "Flagged", flagCount }`). `Flagged` is NOT part of the lifecycle enum (`PATCH /:id/status` only accepts lifecycle statuses) — an admin clears it by setting a lifecycle status or assigning a worker. |

---

## Users (`/users`)

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /users/me` | civilian | Sanitized profile (no contact leakage to others). Includes `latitude`/`longitude` (Number or `null`, set only at registration). |
| `PATCH /users/me` | civilian | Editable: `name`, `pincode`, `district`, `state`, `city`, `avatarUrl`. **`pincode` no longer re-derives `district`/`state`** (citizen-owned fields since 2026-08-14); unknown district/state → `422 VALIDATION_ERROR`. **`city` must belong to the effective state** (the new `state` if changing it, else the current one) — changing state while a stale city is set → `422` `"Choose a city in <new state> — \"<old city>\" does not belong there"`. **`latitude`/`longitude` are write-once** — PATCH attempts → `403 FORBIDDEN_FIELD`. |
| `GET /users/leaderboard` | public | Points desc. Entries include `id` (= Mongo `_id`), `name`, `points`, `verifiedReports` — the app dedups the authenticated user against the board by `id`. |

---

## Profile (portal) (`/profile`) — admin/worker only

The Admin Portal reads/writes the **logged-in account's own** profile through this seam (the mobile civilian app uses `GET/PATCH /users/me` instead). `protect` (any valid Admin/Worker JWT; civilians never reach these routes — they're mounted for the portal role set).

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /profile` | portal account (Admin/Worker) | Returns the caller's own account doc (no scope enforcement — this is the portal's auth/initAuth probe so a valid token always restores the session even for a no-scope legacy admin). |
| `PUT /profile` | portal account (Admin/Worker) | Updates the caller's own profile. |

**Profile parity matrix (two client surfaces, one person):**
- Mobile civilian → `GET /users/me` + `PATCH /users/me` (read/write), `authorize('civilian')`, mutable `name/pincode/district/state/city/avatarUrl`, write-once `latitude/longitude`.
- Portal admin/worker → `GET /profile` + `PUT /profile` (read/write) — distinct route, distinct controllers; never call `authorize('civilian')` endpoints from the portal. `clientTokenVersion`/login-token mechanics are unchanged — any account restoring a session uses `GET /profile` (portal) or `GET /users/me` (civilian), both scope-independent.

---

## Notifications (`/notifications`) — all civilian-only, user-scoped

| Endpoint | Notes |
|---|---|
| `GET /notifications?unreadOnly=true` | Desc by `createdAt`. Item: `{ _id, type, message, read, issueTicketId, issueTitle, createdAt }`. `type` ∈ `status_update|acknowledged|duplicate_merge|worker_assigned|resolution_submitted|resolution_approved|resolution_reopened`. |
| `PATCH /notifications/:id/read` | Owner-only; `404` for someone else's notification. |
| `PATCH /notifications/read-all` | Marks all of the caller's as read. |

Push-style delivery: client socket joins room `user:<id>` via `socket.emit('authenticate', token)`; server emits `notification` events. No FCM yet — in-app only.

---

## Media (`/media`)

### POST `/media` — civilian, `multipart/form-data`, field `files` (1–6)
Per-file rules: images `image/jpeg|png|webp|gif` ≤5 MB; videos `video/mp4|quicktime|webm` ≤50 MB. One invalid file rejects the whole request (`400 INVALID_MEDIA_TYPE` / `413 FILE_TOO_LARGE`). The declared mimetype must be on the whitelist **and** the file's actual content (magic-byte sniffing) must belong to the same category — a `.jpg`-named executable or a mismatched declaration is rejected with `400 INVALID_MEDIA_TYPE`. The filename extension is never trusted for storage decisions.
Response `201`:
```json
{ "files": [ { "type": "image|video", "url": "<absolute https>", "mimeType": "...", "filename": "...", "size": 12345, "publicId": "<server-generated>", "storage": "cloudinary|local", "thumbnailUrl": "<poster https>|null", "duration": "<seconds number, videos only>|null" } ] }
```
- `publicId` is **server-generated** (never client-supplied) and unique per upload; `storage` records where the asset lives. Both are persisted into the issue's `media[]` so the asset can be deleted later (`cloudinary.uploader.destroy(publicId)` / local unlink) if the issue is ever permanently removed.
- `thumbnailUrl` is populated only for Cloudinary videos: Cloudinary serves the video's first frame as a still, requested through the **video pipeline** (`/video/upload/v<ts>/<publicId>.jpg` + delivery params — the image pipeline 404s video-type assets). Images and local-mode videos get `null`. Clients render the poster + a play badge in feeds/cards and a real player on the issue detail page (tap poster to play). When an issue's evidence is video-only, the issue's `photoUrl` falls back to that poster URL so every `photoUrl` consumer shows the video.
- `duration` (seconds) is populated only for Cloudinary videos (from the upload result); images and local-mode videos get `null`. Clients show a mm:ss badge on cards and the detail poster. Additive field — older clients ignore it.
- **Video playback (since 2026-08-15):** phone-recorded videos are often **HEVC (`codecs=hvc1`)**, which many Android devices cannot decode. The stored/returned video URL for Cloudinary uploads therefore carries the **`vc_h264` delivery transform** (`.../video/upload/vc_h264/v<ts>/<publicId>`) — Cloudinary transcodes to H.264 on the fly (stored originals untouched). Read-time (GET issues) also re-injects the transform idempotently for legacy persisted URLs, plus derives `thumbnailUrl`/`duration` fallbacks. First playback of an old asset may take a moment while Cloudinary generates the H.264 rendition; subsequent plays are cached.
- If any file in a multi-file request fails, already-stored assets are rolled back best-effort (no orphans).
- Storage mode (`MEDIA_STORAGE`): `local` (default; dev-only fallback under `backend-api/uploads/`, served at `/uploads/*`) or `cloudinary` (production). With `cloudinary` the server refuses to boot unless `CLOUDINARY_URL` is valid, and each `/media` request returns `503 MEDIA_STORAGE_UNAVAILABLE` if it is not — there is no silent degradation. Cloudinary uploads go to `forlok/issues/images` / `forlok/issues/videos` and always return secure HTTPS `secure_url`s.
- Image URLs carry delivery params (`f_auto,q_auto` by default) — the stored original is never transformed; `MEDIA_IMAGE_DELIVERY_PARAMS` overrides/disables. Videos are returned untransformed.
- Cloudinary credentials never leave the server: no API key/secret or `CLOUDINARY_URL` appears in any response or error body.

---

## Location (`/location`)

`GET /location/reverse?lat=23.34&lng=85.30` → proxies OpenStreetMap Nominatim. `{ pincode, district, state, city, address, pincodeValidated }` (may be partial; `400` invalid params, `502` upstream failure). Since 2026-08-15 `state`/`city`/`district` are normalized to canonical names, and `pincodeValidated` is `true` when the reverse-geocoded postcode resolves via India Post — in that case the India Post record is authoritative for the `{pincode, state, city, district}` combo (Nominatim labels alone are unreliable). Lookup failure degrades to the raw Nominatim values.

`GET /location/pincode/:code` (public) → `{ pincode, state, city, district }` resolved via **India Post** (`api.postalpincode.in`, free, keyless; results file-cached 180 days at `backend-api/data/pincodes.json`). `400 INVALID_PINCODE` (not a 6-digit code), `404 PINCODE_NOT_FOUND` (valid format, unknown to India Post), `502 PINCODE_LOOKUP_FAILED` (upstream unreachable). This is the same authoritative source the signup flow validates against.

`GET /location/search?q=<address|pincode>` (public, since 2026-09-25) → **forward geocode** a free-text Indian address or 6-digit pincode into coordinates, via the same backend Nominatim proxy as `/location/reverse` — the app never queries a geocoder directly. Query is India-only (`countrycodes=in`), top 3 matches fetched but only the best is returned. `200` → `{ latitude, longitude, displayName, pincode, pincodeValidated, state, city, district, address, matches, source: "nominatim" }`. Rules: when the address carries a postcode **or** `q` is a bare 6-digit pincode, that pincode is validated through India Post (`lookupPincode`) and, when found, is **authoritative** for `{pincode, state, city, district}` (same canonicalization as `/reverse`); when the pincode is absent/unknown, the raw Nominatim labels stand with `pincodeValidated: false`. `400 INVALID_PARAMETERS` (`q` < 3 chars), `404 GEOCODE_NOT_FOUND` (no Nominatim result for a non-pincode `q`), `404 PINCODE_NOT_FOUND` (no result for a pincode `q`), `502` upstream failure. **Use this as the single "typed address/pincode → coordinates" authority** — a manually entered location overrides the GPS fix before any signup/issue is submitted.

`GET /location/states` (public) → `{ states: [<canonical 36 Indian states>] }` — served from the backend's cached dataset (CountriesNow, persisted to `backend-api/data/india-locations.json`, 90-day TTL).

`GET /location/cities?state=Gujarat` (public) → `{ state, cities: [...] }` (Gujarat 221, Maharashtra 313, Jharkhand 87). `404 UNKNOWN_STATE` for an uncanonical state; `503 LOCATIONS_UNAVAILABLE` if the dataset isn't loaded. City validation on signup/PATCH uses exactly this list, so the UI (which renders it) can never offer an invalid choice. Note: dataset quirks — e.g. Dhanbad missing from Jharkhand's list, 'Ahmadabad'/'Ahmedabad' both present; validation is exact-match against the same source.

---

## Shared enums
- Status lifecycle: `Reported → Acknowledged → Assigned → In Progress → Resolved → Verified/Closed`.
- Roles: `civilian | worker | district_admin | city_admin | super_admin` (RBAC; admin/worker lists are scope-governed server-side — see `GET /issues` scope note).
- Categories (13) + priority formula: source of truth in `/shared/constants.js`.

## Priority scoring (documented weights)
`priority_score = categorySeverity + min((upvotes + duplicateReports*2) * 0.2, 1.5) [+0.5 sensitive site] + min(hoursOpen/12 * 0.1, 1.0)`, capped 5.0; safety hazard forces 5.0. Implemented in `backend-api/controllers/issueController.js` and mirrored in `/shared`.

---

## AI Services (`/ai`)

### POST `/ai/suggest-category` — authenticated (civilian/admin/worker)
Proxies category recommendation from `AI_SERVICE_URL` (FastAPI powered by Google Gemini free tier via Google AI Studio).
Body: `{ "mediaUrl": "<image or video url>", "description"?: "<optional citizen text>" }`
- Validates `mediaUrl` (required non-empty string; `400 INVALID_PARAMETERS` otherwise).
- Video URLs derive the poster frame image URL (e.g. Cloudinary `/video/upload/so_0/...jpg`).
- Image is resized to max 768px on longest edge before sending to Gemini, keeping payload small and fast.
- Categories returned are strictly one of the 13 canonical categories defined in `/shared/constants.js`.
- Model: Google Gemini free tier (`gemini-1.5-flash`, configurable via `GEMINI_MODEL`), temperature 0, JSON response schema mode.
- Confidence threshold: **`0.60`**. The AI service returns `{ category, confidence, alternatives: [...], threshold: 0.60 }`.
  - When `confidence >= 0.60`, the mobile client presents an interactive suggestion banner ("Suggested: <Category>" with tap to accept).
  - When `confidence < 0.60`, category is "none" (non-civic), or on model error, `category` is `null` (no suggestion).
  - On 429 quota errors, retries once after a short delay, then falls back to keyword match or returns `category: null`.
  - In-memory LRU+TTL cache keyed by media URL + description saves quota; per-user rate limit prevents quota exhaustion.
  - Fallback: when `GEMINI_API_KEY` is missing or the external API is down/times out (~5s hard timeout), matches description keywords against canonical taxonomy; otherwise returns no suggestion. App works fully without AI.
- Proxy failure handling: Upstream failures (network down, timeout, 5xx) return HTTP 200 with `{ category: null, confidence: 0, alternatives: [], threshold: 0.60 }` ("no suggestion") and **never return a 5xx to the client**. Client validation errors (`mediaUrl` missing) return `400 INVALID_PARAMETERS` and unauthorized requests return `401 NO_TOKEN` in the standard `{ error: { code, message } }` shape.
- Mobile client: requests in background after media is chosen (never blocks "Next Step"); displays a dismissible suggestion banner with loading skeleton, en/hi/gu i18n, and tap-to-accept; **never auto-selects**. Cleanly stays hidden on low confidence, error, timeout, or offline.
