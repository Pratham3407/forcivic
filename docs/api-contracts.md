# ForLok API Contracts (v1)

Base URL: `http://<host>:5000/api/v1` (mobile app sets its own `EXPO_PUBLIC_API_URL`).
Auth: `Authorization: Bearer <JWT>`. Errors are always `{ "error": { "code", "message" } }`.

| Code | Meaning |
|---|---|
| `400` | `INVALID_*` — bad params/reason/status/id |
| `401` | `UNAUTHORIZED` — missing/invalid/expired token |
| `403` | `FORBIDDEN_*` — role not allowed or protected field |
| `404` | `NOT_FOUND` |
| `409` | `DUPLICATE_*` — already upvoted/flagged |
| `413` | `FILE_TOO_LARGE` |
| `422` | `VALIDATION_ERROR` — body shape/value wrong |

---

## Auth (`/auth`)

### POST `/auth/request-otp` — rate-limited (10/5min/IP)
Body: `{ contact: "+91 98351 90214", mode?: "signup"|"login" }` (`contact` normalized: strips `+91`/`0`; must be a 10-digit Indian mobile starting 6-9 → else `400 INVALID_CONTACT`)
- OTP is 6-digit, sha256-hashed, **single-use**, 5-min TTL (`OTP_TTL_MINUTES`), max 3 attempts (`OTP_MAX_ATTEMPTS`).
- Per-contact anti-spam: `OTP_RESEND_COOLDOWN_SECONDS` (default 30) between requests; `OTP_MAX_REQUESTS_PER_WINDOW` (default 5) per `OTP_REQUEST_WINDOW_MINUTES` (default 10). Exceeded → `429` with `{ error: { code: "RATE_LIMITED"|"TOO_MANY_REQUESTS", message, retryAfter: <seconds> } }`.
- Success `200`: `{ message, contact, isNewUser: bool }`. **Demo mode only** (`SMS_PROVIDER=none` + `SMS_DEMO_MODE=1`): adds `otpDemo: "123456"` so local testers can type the code. With a real provider (`SMS_PROVIDER=fast2sms`) the code is texted via Fast2SMS and **never** appears in the response.

### POST `/auth/verify-otp` — rate-limited
Body: `{ contact: "+91 98351 90214", otp: "123456", name?, pincode?, district?, state? }`
- Success: `{ token, user: { id, name, contact, role, pincode, district, state, points, verifiedReports, avatarUrl, badges } }` (30-day JWT, `id` = Mongo `_id`).
- Unknown contact + valid OTP → **registration**; requires `name` (≤80), valid 6-digit `pincode`, and (since 2026-08-14) **`district` + `state`** — explicitly chosen by the citizen, **never assumed from pincode**. Missing/invalid values → `422 VALIDATION_ERROR` (`district` must be a valid Jharkhand district, `state` a valid Indian state — canonical lists in `/shared`).
- Errors (all `401`): `INVALID_OTP` (wrong code; remaining attempts tracked server-side), `OTP_EXPIRED`, `ATTEMPTS_EXCEEDED` (3 wrong → record wiped), `OTP_USED` (replay after success or never-requested). Each verification consumes the code — no replay possible.
- Rate-limited per IP (10/5min).

### POST `/auth/admin-login` — rate-limited (20/5min/IP)
Body: `{ email, password }` → `{ token, admin }` (7-day JWT; `admin.role` = `district_admin`|`city_admin`). Password verified against bcrypt hash; default `admin` / `admin123` only on a fresh DB (see `seedData.js`).

> **Identity rule:** JWT claims are the only source of truth. The API **never** accepts `userId` / `authorName` / `reportedBy` from the client — those are derived server-side from `req.user`. Every user-created issue stores `reportedBy.userId = <authenticated user's Mongo _id>`.

> **SMS gateway:** `SMS_PROVIDER=fast2sms` sends real OTPs via Fast2SMS bulkV2 (header `authorization: FAST2SMS_API_KEY`, body `{ route: "otp", variables_values: <code>, numbers: <contact> }`, optional `FAST2SMS_SENDER_ID`). `SMS_PROVIDER=none` = demo mode (console log + optional `otpDemo`). All credentials live in `backend-api/.env` only.

---

## Issues (`/issues`)

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /issues` | public (optional) | Filters (AND): `pincode`, `category`, `status`, `lat`+`lng`+`radiusKm` (default 10). With a JWT each issue gains `hasUpvoted`. Sorted `priorityScore desc, createdAt desc`. |
| `GET /issues/:id` | public (optional) | by `ticketId` or Mongo `_id`. |
| `POST /issues` | civilian | Body: `title, description, category|categoryId, pincode, latitude, longitude, locationName?, department?, isSafetyHazard?, slaHours?, photoUrl?, media?: [{type:"image"|"video", url, ...}]` (media ≤6 refs). Awards **+25 points**, creates an **acknowledged** notification + socket `new_issue`. Creator's vote is pre-recorded: starts at `upvotes: 1` with `upvotedBy: [<creator id>]`, so `hasUpvoted: true` immediately and the creator toggling it OFF removes it (never double-counts). |
| `POST /issues/:id/upvote` | civilian | Body `{ asDuplicate?: bool }`. **Toggles** per user (adds/removes from `upvotedBy`). +5 points only on the on-transition. `asDuplicate: true` (duplicate-merge flow) also bumps `duplicateReports` to raise priority — merge path keeps increment semantics. |
| `PATCH /issues/:id/status` | civilian or admin | Body `{ status, note? }`. Admins drive the full lifecycle. Civilian **reporter only** (403 otherwise) may go `Resolved → Verified/Closed` (+10 points, `verifiedReports+1`) or `Resolved → Reported` (reopen). Timeline entry appended every move + notification to the reporter. |
| `GET /issues/:id/comments` | public | Newest-first. Each: `{ _id, issueId, userId, authorName, text, createdAt }`. |
| `POST /issues/:id/comments` | civilian | `{ text }` (≤500 chars, trimmed, no empty). `authorName` looked up from DB. `commentCount` incremented. |
| `POST /issues/:id/flag` | civilian | `{ reason, note? }`; `reason` ∈ `spam_duplicate|offensive|wrong_location|fake_report|other` (canonical list in `/shared`). Note ≤500. One flag per issue+user → `409 DUPLICATE_FLAG`. |

---

## Users (`/users`)

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /users/me` | civilian | Sanitized profile (no contact leakage to others). |
| `PATCH /users/me` | civilian | Editable: `name`, `pincode`, `district`, `state`, `avatarUrl`. **`pincode` no longer re-derives `district`/`state`** (citizen-owned fields since 2026-08-14); unknown district/state → `422 VALIDATION_ERROR`. Protected fields → `403 FORBIDDEN_FIELD`. |
| `GET /users/leaderboard` | public | Points desc. Entries include `id` (= Mongo `_id`), `name`, `points`, `verifiedReports` — the app dedups the authenticated user against the board by `id`. |

---

## Notifications (`/notifications`) — all civilian-only, user-scoped

| Endpoint | Notes |
|---|---|
| `GET /notifications?unreadOnly=true` | Desc by `createdAt`. Item: `{ _id, type, message, read, issueTicketId, issueTitle, createdAt }`. `type` ∈ `status_update|acknowledged|duplicate_merge`. |
| `PATCH /notifications/:id/read` | Owner-only; `404` for someone else's notification. |
| `PATCH /notifications/read-all` | Marks all of the caller's as read. |

Push-style delivery: client socket joins room `user:<id>` via `socket.emit('authenticate', token)`; server emits `notification` events. No FCM yet — in-app only.

---

## Media (`/media`)

### POST `/media` — civilian, `multipart/form-data`, field `files` (1–6)
Per-file rules: images `image/jpeg|png|webp|gif` ≤5 MB; videos `video/mp4|quicktime|webm` ≤50 MB. One invalid file rejects the whole request (`400 INVALID_MEDIA_TYPE` / `413 FILE_TOO_LARGE`).
Response `201`:
```json
{ "files": [ { "type": "image|video", "url": "<absolute>", "mimeType": "...", "filename": "...", "size": 12345 } ] }
```
Storage: **Cloudinary** (`secure_url`) when `CLOUDINARY_URL` is set, else local `backend-api/uploads/` served at `/uploads/*`. Reference the returned URLs in the issue `media[]`.

---

## Location (`/location`)

`GET /location/reverse?lat=23.34&lng=85.30` → proxies OpenStreetMap Nominatim. `{ pincode, district, state, address }` (may be partial; `400` invalid params, `502` upstream failure).

---

## Shared enums
- Status lifecycle: `Reported → Acknowledged → Assigned → In Progress → Resolved → Verified/Closed`.
- Roles: `civilian | district_admin | city_admin`.
- Categories (13) + priority formula: source of truth in `/shared/constants.js`.

## Priority scoring (documented weights)
`priority_score = categorySeverity + min((upvotes + duplicateReports*2) * 0.2, 1.5) [+0.5 sensitive site] + min(hoursOpen/12 * 0.1, 1.0)`, capped 5.0; safety hazard forces 5.0. Implemented in `backend-api/controllers/issueController.js` and mirrored in `/shared`.
