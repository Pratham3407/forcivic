# ForLok — AI Project Context

Stable, implementation-verified reference for any agent picking up this repo.
Everything below was read from the code at commit `6eefd764` (branch `main`) plus the
uncommitted working tree described in `docs/AI_HANDOFF.md`. Where a doc and the code
disagree, the code is authoritative and the disagreement is listed at the end.

Companion docs: `docs/agents.md` (protocol + §13 context log, authoritative for process),
`docs/api-contracts.md` (endpoint shapes), `issue_resolution_workflow.md`,
`ward_admin_design.md`, `national_scale_architecture.md`.

---

## 1. What the project is

A civic issue-reporting platform for Indian municipal government (demo target: Jharkhand).
Citizens report civic issues from a mobile app; admins triage, assign contractors, and verify
resolution in a web portal; a FastAPI service suggests categories for uploaded photos.

## 2. Repo structure (actual)

```
mobile-app/     React Native (Expo) civilian app
web-app/Admin/  React + Vite admin portal (the ONLY web app; no /admin-portal dir exists)
backend-api/    Node.js + Express + Mongoose REST API + Socket.io
ai-service/     Python FastAPI: POST /suggest-category (main.py, classifier.py, taxonomy.py)
shared/         constants.js — canonical CommonJS source of truth
scripts/        sync-shared-constants.js — propagates shared/ into both clients
docs/           agents.md (protocol), api-contracts.md, AI_PROJECT_CONTEXT.md, AI_HANDOFF.md
```

`backend-api/`: `server.js`, `config/`, `controllers/`, `cron/`, `data/`, `middleware/`,
`models/`, `routes/`, `seed/`, `scripts/`, `tests/`, `uploads/`, `utils/`.

## 3. Tech stack (from package.json)

| Layer | Actual |
|---|---|
| Mobile | Expo / React Native, NativeWind v4 + Tailwind v3 semantic tokens, `lucide-react-native` (deep imports only), Jest |
| Admin portal | React 19 + Vite, `react-router-dom`, `leaflet` + `react-leaflet` + `leaflet-draw` + `@turf/turf`, `socket.io-client` |
| Backend | Express, Mongoose, `socket.io`, `node-cron`, `jsonwebtoken`, `bcryptjs`, `multer`, `cloudinary`, `dotenv`, `cors`; dev/test use `mongodb-memory-server` |
| AI service | Python + FastAPI (`ai-service/requirements.txt`) |
| DB | MongoDB with `2dsphere` geo indexes |

Backend server: `backend-api/server.js` on port 5000 by default.
API base path: `/api/v1`. Mounted: `/auth`, `/issues`, `/users`, `/location`,
`/notifications`, `/media`, `/admins`, `/analytics`, `/profile`, `/settings`, `/ai`
(`server.js:43-53`). Static uploads at `/uploads` (`server.js:40`).
`express.json({ limit: "15mb" })` (`server.js:36`) — resolution photos are sent as data URLs.

## 4. Roles and scopes (actual)

`shared/constants.js:10-29` defines `ROLES` / `ROLE_RANK`. `backend-api/models/Admin.js:10-14`
is the enforced enum:

| Role | UI name | Scope field | Notes |
|---|---|---|---|
| `super_admin` | Super Admin | `stateCode` | Provisioning + state-wide oversight |
| `city_admin` | City Admin | `cityId` | City-wide, cross-zone |
| `district_admin` | **Zone Admin** | `zoneId` (legacy fallback: `assignedArea` GeoJSON polygon) | Zone-scoped triage/assignment; the only verifier role |
| `ward_admin` | Ward Admin | `wardId` + `department` | Ward-and-department scoped; routed/authorized on status + assign routes |
| `contractor` | Contractor | `zoneIds[]` (multi-zone) or legacy `zoneId`, plus `cityId` | Field work; sees only issues assigned to them |
| `civilian` | Citizen | — | `User` model, not `Admin` |

There is **no `worker` role** — it was removed by commit `e3918d42`. `Admin` has `isActive`
and `tokenVersion`; deactivation/session-revocation flow through those.

`backend-api/utils/scope.js` is the single scope authority:
`scopeFilterQuery(user)` → Mongo filter per role; `applyIssueScope(user, query)` → merged
`$and` filter, returning **`null`** when a scope-governed caller has no usable scope, in which
case the caller must return **404 NOT_FOUND** (documented at `docs/agents.md:59`).
`contractorCoversIssue(contractor, issue)` (added in the uncommitted change) blocks only an
*explicit* zone/city mismatch.

## 5. Data model (actual fields)

**Admin** (`models/Admin.js`): `adminId`, `name`, `email`, `password` (bcrypt), `role`, `department`,
`stateCode`, `cityId`, `zoneId`, `zoneIds[]`, `wardId`, `isActive`, `tokenVersion`, `phone`,
`assignedArea`. Contractors are Admin documents.

**User** (civilian): contact-based auth (OTP), pincode/state/district/location, points.

**Issue** (`models/Issue.js`): `ticketId` (unique), `category`/`categoryId`, `title`, `description`,
`department`, `status`, `locationName`, `pincode`, `state`/`stateCode`/`city`/`cityId`/`zoneId`/`wardId`,
`routingStatus`, `escalatedTo`/`escalatedAt`/`escalationLevel`/`reopenCount`, `lastAdminActionAt`,
`location` (GeoJSON Point), `photoUrl`/`resolutionPhotoUrl`/`media[]`,
`resolutionReport` (`description`, `afterPhotoUrl`, `submittedBy`+`submittedModel`, `submittedAt`,
`location`, `verifiedBy`, `verifiedAt`), `citizenVerification`, `flagCount`, `priorityScore`,
`isSafetyHazard`, `reportedBy`, `upvotes`/`upvotedBy`/`duplicateReports`, `commentCount`,
`assignedWorker` (`name`, `contact`, `workerId` → Admin), `officerInCharge` (`name`, `contact`),
SLA fields, `timeline[]` (`status`, `time`, `note`), `auditTrail[]` (`action`, `actor`, `actorRole`,
`timestamp`, `note`, `oldValue`, `newValue`), `citizenSatisfactionScore`, `weatherContext`, `penaltyAmount`.

**Geography**: `State`, `City` (`stateCode`, `district`, `lgdCode`, `boundary`, `center`),
`Zone` (`cityId`, `stateCode`, `boundary`, `center`, `department`), `Ward` (`zoneIds[]`, `cityId`,
`stateCode`, `department`). Other: `Comment`, `Flag`, `Notification`, `AuditLog`, `ProfileRequest`, `Setting`.

Relationships: `City → Zone → Ward` (Ward may span multiple Zones); `Issue` is stamped with
`stateCode`/`cityId`/`zoneId`/`wardId` at creation by `utils/issueRouting.js`;
`Admin` scope fields reference the same geography documents; `assignedWorker.workerId` → `Admin`.

## 6. Issue lifecycle and status rules (as implemented)

`shared/constants.js:110-153` is the single source of truth:

```
STATUS_LIFECYCLE = Reported, Acknowledged, Assigned, In Progress, Resolved, Verified/Closed

STATUS_TRANSITIONS = {
  Reported:        ['Acknowledged'],
  Acknowledged:    ['Assigned', 'In Progress'],
  Assigned:        ['In Progress'],
  'In Progress':   ['Resolved'],
  Resolved:        ['Verified/Closed', 'In Progress'],   // verify, or send back for rework
  'Verified/Closed':['In Progress'],                       // reopen a wrong closure
  Flagged:         ['Acknowledged', 'Assigned'],            // moderation cleared
}
WORK_OWNER_STATUSES = ['Assigned', 'In Progress', 'Resolved']
VERIFIER_ROLES      = ['district_admin']   // Zone Admin
```

- `Flagged` is a **moderation state**, not a lifecycle step. It is written **only** by
  `flagController.flagIssue` (`POST /issues/:id/flag`, civilian-only) and only ever appears as a
  *source* in the admin map.
- Citizens have their own narrower map: `CITIZEN_TRANSITIONS` in
  `backend-api/controllers/issueController.js:463-467` — `Resolved → Verified/Closed` (verify,
  reporter only) and `Resolved → Reported` (reopen, reporter only).
- Admin-driven changes go through `PATCH /issues/:id/status`; assignment through
  `PATCH /issues/:id/assign`, which auto-moves `Reported`/`Acknowledged`/`Flagged` → `Assigned`.
- SLA/escalation (`cron/slaChecker.js`, `utils/escalation.js`) only writes
  `escalatedTo`/`escalationLevel`/`escalatedAt`; it never writes `status`.

Enforcement added by the current uncommitted change (see `docs/AI_HANDOFF.md`):
every admin transition is checked against `STATUS_TRANSITIONS`; `Assigned` requires a contractor;
`Resolved` requires `resolutionReport.afterPhotoUrl`; `Verified/Closed` requires `VERIFIER_ROLES`;
both write endpoints resolve the issue through `applyIssueScope`; `assignContractor` validates the
contractor's existence, role, `isActive` and coverage, and stores name/contact **from the roster**;
when no contractor is assigned and an admin acts directly, the acting admin is recorded in
`officerInCharge`.

Ward Admin issue scope requires both the live account's `wardId` and `department`; the
authentication middleware reads both from the current Admin record. Ward Admin contractor
roster requests resolve the ward's zone IDs and department, and return only active contractors
whose roster coverage matches that scope.

Resolution writes keep `resolutionReport.afterPhotoUrl` and mirror it to the legacy
`resolutionPhotoUrl` field used by the mobile detail view. The development reset utility
`backend-api/clean_db.js` is dry-run by default, local-development-only, and removes only
issues plus records directly linked by issue ID after explicit owner approval.

## 7. API conventions

- REST + JSON, versioned under `/api/v1`. `Authorization: Bearer <JWT>`; RBAC middleware
  (`protect`, `authorize(...)`) on protected routes.
- Error body: `{ error: { code, message, requestId } }` (+ `retryAfter`/`attemptsLeft` for
  rate-limited/OTP flows) — `middleware/errorMiddleware.js`, and `docs/agents.md:190-197`.
- `utils/validation.js` `fail(res, status, code, message)` sets the response status and then
  **throws**; the controller's `catch (error) { next(error); }` hands it to `errorMiddleware`.
  A rejection is therefore observable as a thrown error carrying the machine `code`.
- Generic 403s become `FORBIDDEN`; an explicit error code on a 403 is preserved.
- Out-of-scope records return **404 NOT_FOUND, never 403** (`docs/agents.md:59`).
- Socket.io events are targeted at rooms via `utils/socketRooms.js`; names in
  `SOCKET_EVENTS` (`shared/constants.js:58-67`).

## 8. Confirmed business rules (code-backed)

1. **Assignment**: `assignedWorker = { name, contact, workerId → Admin }`; name/contact always come
   from the contractor roster, never from client text.
2. **Work ownership**: an issue in `Assigned`/`In Progress`/`Resolved` must have either an assigned
   contractor or a recorded `officerInCharge` (acting government official).
3. **Verification**: only `district_admin` (Zone Admin) may set `Verified/Closed`. `city_admin`,
   `ward_admin`, `super_admin` and contractors may not (backend-enforced).
4. **Resolution proof**: `Resolved` requires an `afterPhotoUrl`. The photo's capture **location is
   not verified** (no geofence) — a worker may upload from the office.
5. **Scope**: every admin read/write is scope-filtered; cross-zone access is a 404, not a 403.
6. **Contractor eligibility**: must exist, have role `contractor`, `isActive !== false`, and cover
   the issue's zone (when either side records one) and city.
7. **Category → department → SLA** come from `CATEGORIES` in `shared/constants.js`; priority from
   `calculatePriorityScore()` (§8 of `docs/agents.md`).

## 9. Shared constants propagation

`shared/constants.js` (CommonJS) is canonical. `scripts/sync-shared-constants.js` regenerates
`mobile-app/src/shared/constants.js` and `web-app/Admin/src/shared/constants.js` (ESM copies).
**Never hand-edit the generated copies.** Run `node scripts/sync-shared-constants.js` from the repo
root after editing the canonical file; `--check` verifies both copies (CI drift guard, also checks
that all canonical exports are present).

## 10. Known doc-vs-code drift (not fixed — informational)

- `docs/agents.md:52` still lists a **Worker** role with `zoneId` scope. No `worker` role exists in
  the `Admin` enum or in RBAC; two test files still assert it (see `docs/AI_HANDOFF.md`).
- `docs/api-contracts.md:37` documents `POST /auth/worker-login`. The handler
  (`authController.workerLogin`) still exists and is exported, but it is **not mounted** in
  `routes/authRoutes.js` (only `request-otp`, `verify-otp`, `admin-login`) and it references an
  undefined `Worker` identifier (no `models/Worker.js`). It is unreachable dead code.
- `issue_resolution_workflow.md:34-36` *recommends* a 50 m geo-fence on after-photos. This was
  deliberately **not implemented** (the previous geofence was removed at the user's direction on
  2026-10-14).
- `ward_admin_design.md` describes ward + department RBAC; the implementation uses `wardId` alone
  (consistent with the read paths).
- `Readme.md` §"Issue Resolution & Geographic Verification Workflow" was corrected in the current
  uncommitted change (it previously claimed a 500 m Haversine check).
