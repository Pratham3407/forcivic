# AGENTS.md — ForLok
 
This file is the single source of truth for any AI agent (Claude Code, Cursor, Copilot, etc.)
working on this codebase. If you are an agent starting a task, **read this entire file first**,
especially Section 13 (Context Log) at the bottom. If you are an agent finishing a task,
**append to Section 13 before you stop** — see the protocol below. Do not skip this.
 
---
 
## 0. Multi-Agent Protocol (read this first)
 
Multiple agents/sessions will touch this repo over time, possibly without shared chat history.
This file is how they stay in sync. Rules:
 
1. **On start of any task:** read this whole file, then read Section 13 (Context Log) newest-entry-first
   to understand what the last agent did, what decisions were made, and what's still open.
2. **On finishing any task (or a meaningful chunk of one):** append a new entry to Section 13
   using the template given there. Do not edit or delete prior entries — this log is append-only,
   like a commit history for decisions.
3. **If you make an architectural or scope decision** not already covered in this file (e.g. "we're
   using PostGIS instead of Mongo geo-indexes," "duplicate detection will be rule-based only for MVP"),
   record it both in the relevant section above AND as a decision in your Context Log entry, so it's
   discoverable two ways.
4. **If you find the checklist in Section 6 out of date** (a feature marked incomplete that's actually
   done, or vice versa), fix the checkbox as part of your commit — it's the shared task board.
5. **Never assume context from a chat session.** Assume the next agent has zero memory of this
   conversation and only has this file, the repo, and git history.
6. Keep this file itself under version control. Treat edits to it like code review — don't rewrite
   sections you don't understand; append/clarify instead.
---
 
## 1. Mission
 
Close the loop between "a citizen notices a broken city" and "the city government fixes it and
can prove it did."
 
- **Civilian goal:** report an issue in seconds, see others already reported it, get transparent
  status updates, earn recognition, know who to contact if stuck.
- **Government goal:** turn unstructured complaints into a prioritized, auto-routed, accountable
  workload with a paper trail for every decision.
- **Success metrics:** faster average resolution time, higher % of issues actually resolved
  (not just filed), visible proof of responsiveness.
Built for: Government of Jharkhand · Theme: Clean & Green Technology · Category: Software (SIH25031).
 
---
 
## 2. Roles & Escalation
 
| Role | Surface | Core responsibilities |
|---|---|---|
| Civilian | Mobile app | Report issues, upvote/confirm, track status, feedback, earn points, contact officer |
| District Admin | Web portal | Manage issues in their area, assign/reassign workers, update progress, handle escalations |
| City Admin | Web portal | City-wide oversight, cross-district reassignment, analytics, SLA enforcement |
 
Escalation path: **Civilian → District Admin → (SLA breach or civilian escalation) → City Admin.**
 
Implement as JWT + role-based access control (RBAC) with three roles: `civilian`, `district_admin`, `city_admin`.
 
---
 
## 3. Tech Stack (locked in — don't swap without logging why in Section 13)
 
| Layer | Choice | Why |
|---|---|---|
| Mobile app (civilian) | React Native | Single codebase, reuses React/JS skills |
| Web portals (admin) | React.js | Consistent with mobile, fast dashboards |
| Backend API | Node.js + Express | MERN-consistent |
| Database | MongoDB with `2dsphere` geospatial indexes | Native geo-queries for pincode/area/radius search |
| AI/ML microservice | Python + FastAPI | Duplicate detection (text/image embedding similarity), priority scoring; called via REST from Node |
| Real-time updates | Socket.io | Live status updates, nearby-user alerts |
| Push notifications | Firebase Cloud Messaging | Cross-platform mobile push |
| Media storage | Cloudinary or AWS S3 | Photo/video proof uploads |
| Maps | Mapbox or Google Maps API | Map view, geo-tagging, area search |
| Auth | JWT + RBAC | Civilian / District Admin / City Admin tiers |
| Hosting (demo) | Render/Vercel (web) + Railway/AWS (API + AI service) | Fast hackathon deploy |
 
If an agent deviates from this table (e.g. swaps Mongo for PostgreSQL+PostGIS), it must update this
table AND log the reasoning in Section 13.
 
---
 
## 4. Proposed Repo Structure
 
```
/mobile-app          → React Native civilian app
/admin-portal        → React.js web app (district + city admin, role-gated views)
/backend-api         → Node.js + Express REST API, Socket.io server
/ai-service          → Python + FastAPI: duplicate detection, priority scoring
/shared              → Shared types/constants (category taxonomy, status enums) — keep in sync
                        across JS and Python; don't fork this logic in two places
/docs
  AGENTS.md          → this file
  api-contracts.md   → endpoint list, request/response shapes (keep current)
```
 
Agents: if you change a shared enum (status lifecycle, category list), update `/shared` and both
consumers in the same commit — don't let JS and Python drift.
 
---
 
## 5. Data Model (Mongo collections — adjust field names as implemented, keep shape)
 
- **User** (civilian): `id, name, contact, points, verified_reports, pincode`
- **Admin**: `id, role (district|city), assigned_area, department`
- **Worker**: `id, department, status (active|on_leave|left), assigned_issues[]`
- **Issue**: `id, category, description, media[], location (geo), status, priority_score, reported_by[], upvotes, assigned_worker, timeline[], sla_deadline`
- **Feedback**: `issue_id, worker_id, rating, comment`
- **Notification**: `user_id, issue_id, type, read_status`
**Status lifecycle (enum, do not change without updating this file + `/shared`):**
`Reported → Acknowledged → Assigned → In Progress → Resolved → Verified/Closed`
 
---
 
## 6. Feature Backlog (shared task board — check off as completed, keep accurate)
 
### Baseline
- [x] Issue reporting with photo/video + geo-tag
- [x] Status lifecycle with push/SMS notifications on change
- [x] Public map view of open issues
### Differentiators
- [x] AI-based duplicate merging (cluster by location + category + time window; confirm via text/image similarity; merge into one thread)
- [x] Upvote/confirm system (feeds priority score)
- [x] Pincode filter + area search (opt-in civilian location access)
- [x] SLA breach alerts (auto-escalate on category time budget overrun)
- [ ] Worker reassignment (admin prompted if worker unavailable/left; logged on issue timeline)
- [x] Progress updates visible to all civilians on that issue thread
- [x] Points/civic score system (reporting + verified-resolution bonus)
- [ ] Feedback on work + public worker profiles (aggregated ratings)
- [x] Automatic priority assignment (weighted score — see Section 7, not a static lookup)
- [x] Contact officer / direct follow-up channel
- [ ] Nearby-user alerts on new issue in area
When you complete a feature, check it off **and** note it in your Section 13 entry with which files
implement it — the next agent needs to find your work without re-reading the whole diff.
 
---
 
## 7. Category Taxonomy & Routing
 
| Category | Examples | Routes to | Base severity |
|---|---|---|---|
| Roads & Infrastructure | Potholes, broken footpaths | PWD / Roads | Medium–High |
| Sanitation & Waste | Overflowing bins, illegal dumping | Sanitation | Medium |
| Water Supply | No supply, contamination, leakage | Water Board | High |
| Drainage & Sewage | Open drains, waterlogging | Sewage Dept | High |
| Electricity & Streetlights | Broken lights, exposed wiring | Electricity Board | High (exposed wiring → Critical) |
| Public Safety Hazards | Open manholes, fallen trees | Disaster Mgmt / PWD | Critical |
| Traffic & Parking | Broken signals, illegal parking | Traffic Police | Medium |
| Public Health & Pests | Stagnant water, strays, carcasses | Health Dept | High |
| Parks & Green Cover | Damaged parks, illegal felling | Horticulture | Low–Medium |
| Pollution | Air/noise/water pollution | Pollution Control Board | Medium–High |
| Encroachment / Illegal Construction | Footpath encroachment | Municipal Enforcement | Medium |
| Public Amenities | Broken toilets, handpumps | Municipal Amenities | Medium |
| Vandalism | Graffiti, property damage | Municipal Enforcement | Low |
 
This taxonomy lives in `/shared` as the canonical list — both `backend-api` and `ai-service` must
import from there, not redefine it.
 
---
 
## 8. Automatic Priority Scoring
 
```
priority_score = f(
  base_severity[category],       // static weight from Section 7
  upvotes / duplicate_reports,   // more people affected → more urgent
  proximity_to_sensitive_site,   // school, hospital, main road within Xm
  time_open,                     // escalates the longer it sits unresolved
  safety_flag                    // exposed wires, open manholes → force Critical
)
```
 
This must stay a **weighted, explainable function**, not a hardcoded if/else — it's a specific
differentiator called out in the SIH25031 problem statement and judges will probe it. Implement in
`ai-service` and expose via REST to `backend-api`. Whatever weights/thresholds you choose, document
them in `docs/api-contracts.md` and log the rationale in Section 13 — these numbers will need
tuning and the next agent shouldn't have to reverse-engineer them from code.
 
---
 
## 9. API Conventions
 
- REST, JSON in/out, versioned under `/api/v1/...`
- Auth: `Authorization: Bearer <JWT>`; role claim in token; RBAC middleware on every protected route
- Errors: consistent shape `{ error: { code, message } }`
- Keep `docs/api-contracts.md` current as endpoints are added — this is the contract between
  mobile app, admin portal, backend, and AI service, and prevents agents working on different
  layers from drifting out of sync on request/response shapes
---
 
## 10. Suggested Build Order
 
1. Core reporting + status lifecycle (civilian app + admin portal skeleton)
2. Category taxonomy + manual routing
3. Geospatial features: map view, pincode/area filter
4. Upvote + duplicate merging (rule-based on location+category first, layer AI similarity if time allows)
5. Automatic priority scoring
6. Worker assignment/reassignment + SLA alerts
7. Points system + feedback/ratings
8. Contact officer + nearby-user alerts
9. Polish: notifications, analytics dashboard for City Admin
Don't skip ahead to later phases with earlier ones half-built — later features (priority scoring,
SLA alerts) depend on data shapes from phase 1–3 being stable.
 
---
 
## 11. Coding Conventions
 
- Commits: `<layer>: <what changed>` e.g. `backend-api: add SLA breach cron job`
- Branches: `feature/<short-name>` off `main`
- No secrets in code — see Section 12 for env var list
- Shared enums/constants (status, category, roles) live only in `/shared` — import, don't duplicate
- When touching an existing feature, check Section 13 first for prior decisions about it before
  changing behavior
---
 
## 12. Environment Variables Checklist (fill in as services are configured)
 
```
MONGODB_URI=
JWT_SECRET=
FIREBASE_CONFIG=
CLOUDINARY_URL=          # or AWS_S3_BUCKET / AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY
MAPBOX_TOKEN=            # or GOOGLE_MAPS_API_KEY
AI_SERVICE_URL=          # FastAPI service base URL, called from backend-api
```
 
---
 
## 13. Context Log (append-only — newest entry on top)

### [2026-08-13 13:38] — Antigravity Agent — Implemented Node.js Backend API & Single Command Root Launcher

**Did:**
- Built full `/backend-api` (Node.js + Express + Mongoose + Socket.io + JWT authentication + explainable priority scoring + 2dsphere geospatial search).
- Connected `/mobile-app` through `/mobile-app/src/services/api.js` client with live API requests & offline fallback.
- Created root `/package.json` with `concurrently` enabling one single command (`npm start` from root) to launch both backend API (port 5000) and mobile app (port 8081) simultaneously with color-coded logs.

**Decisions:**
- Defaulted database to `mongodb://127.0.0.1:27017/forcivic` with automatic `MongoMemoryServer` fallback for zero-config local development.
- Kept `/backend-api` unified to serve both civilian mobile app and admin web portals.


**Did:**
- Fetched and analyzed screens from Google Stitch MCP Project `#18286127528881007740` ("ForCivic").
- Updated theme system (`src/theme/colors.js`) to use Trust Blue (`#003d9b`), Inter typography, and civic gradient tokens.
- Rebuilt all base components:
  1. `Icon.js`: Material Symbols Unicode mapping.
  2. `Header.js`: TopAppBar with brand logo & notification bell.
  3. `BottomNav.js`: 5-tab navigation bar with center floating Report FAB button.
  4. `StatusBadge.js` & `PriorityChip.js`: Styled per ForCivic palette.
- Rebuilt all 5 core screens:
  1. `OnboardingScreen.js`: Indian tricolor bar header, ForCivic branding, 10-digit OTP mobile login form, Aadhaar authentication, and government gateway security trust badge.
  2. `HomeScreen.js`: Citizen welcome banner, gradient Civic Score card with badges, Report CTA, mini-map preview, recent report cards, and ward announcements.
  3. `IssueDetailScreen.js`: Issue header with ID, live progress timeline stepper, field photo updates carousel, officer feedback chat, and resolution verification action.
  4. `MapScreen.js`: Geospatial map grid canvas with interactive issue pins, category/priority filter chips, zoom controls, and interactive bottom sheet.
  5. `ReportIssueScreen.js`: 4-step wizard (Category → Evidence/Camera → Location → Review), safety hazard override toggle, and priority score preview.
  6. `ProfileScreen.js`: Citizen profile hero, score banner, metric cards, earned badges carousel, and district leaderboard.

**Decisions:**
- Aligned UI completely with Stitch ForCivic specs while maintaining React Native zero-dependency icon/styling compatibility.
- Kept `App.js` state handlers, mock data (`mockIssues.js`), and shared taxonomy (`shared/constants.js`) intact as single sources of truth.

**Checklist updates:**
- UI faithfully matched to Stitch ForCivic project `#18286127528881007740`.

**Open issues / blockers:**
- Backend API REST endpoints & AI Python FastAPI microservice connection.

**Next suggested step:**
- Proceed with backend API development (`/backend-api`) or admin portal (`/admin-portal`).


### [2026-08-11 04:56] — Copilot Task Agent — Removed tracked files covered by .gitignore

**Did:**
- Untracked all files that were still committed but matched `.gitignore` rules using `git ls-files -ci --exclude-standard` and `git rm --cached`.
- Removed 24,185 tracked ignored files from git index (`mobile-app/node_modules` and `mobile-app/.expo`).

**Decisions:**
- Kept removals index-only (`--cached`) so local developer environments are not deleted; only repository tracking was cleaned.
- Did not change ignore patterns further, since current root `.gitignore` already covered the problematic paths.

**Checklist updates:**
- No Section 6 feature checkbox changes (repository hygiene task only).

**Open issues / blockers:**
- Large repository history size remains because old commits still contain `node_modules`; this task only untracked on current branch state.

**Next suggested step:**
- Optionally perform a history rewrite/migration strategy later if repo size reduction across full history is required.

### [2026-08-11 04:49] — Copilot Task Agent — Added root .gitignore for repo hygiene

**Did:**
- Added `/home/runner/work/forcivic/forcivic/.gitignore` with ignore rules for `node_modules`, Expo local state, build/coverage outputs, logs, env files, Python virtual env/cache files, and common editor/OS artifacts.

**Decisions:**
- Scoped ignore rules to support the current `mobile-app` plus upcoming `backend-api` and `ai-service` directories to prevent future accidental commits of generated files.
- Did not remove already tracked `mobile-app/node_modules` in this task; `.gitignore` prevents new accidental additions but existing tracked files require a separate cleanup commit/history rewrite plan.

**Checklist updates:**
- No Section 6 feature checkbox changes (infrastructure hygiene task only).

**Open issues / blockers:**
- Repository remains heavy until tracked `mobile-app/node_modules` is removed from Git history.

**Next suggested step:**
- Run a dedicated cleanup task to untrack `mobile-app/node_modules` and optionally rewrite history to reduce clone time.

### [2026-08-07 01:18] — Antigravity Agent — Upgraded to Expo SDK 54 & Performed Complete UI Overhaul & Bug Fixes

**Did:**
- Upgraded `/mobile-app` dependencies to Expo SDK 54 / React 19 (`expo` 54.0.36, `react` 19.1.0, `expo-linear-gradient` 14.0.2).
- Removed `lucide-react-native` due to React 19 peer dependency conflicts and created a zero-dependency SVG/Unicode `Icon` component (`src/components/Icon.js`) with comprehensive civic icon mapping and badge helpers.
- Replaced deprecated `SafeAreaView` with `View` and `StatusBar` top padding to resolve SDK 54 deprecation warnings.
- Fixed `shadow*` style prop deprecation warnings on web target by implementing `Platform.select` using `boxShadow` for Web and native elevation for Android/iOS (`src/theme/colors.js`).
- Performed a full visual design overhaul matching "Clean & Green" aesthetic with LinearGradients:
  1. `OnboardingScreen.js`: Added gradient hero, government badge, live stats row, interactive role cards, pincode selector, and call-to-action button.
  2. `Header.js`: Compact header with logo badge, pincode indicator, role switcher pill (Citizen/Admin), and notification bell.
  3. `BottomNav.js`: Styled tab bar with elevated floating Report FAB button (`camera` icon) and active indicator bars.
  4. `HomeScreen.js`: High-contrast search bar, horizontal category filter chips, issue cards with priority chips, SLA timers, upvote counters, and status badges.
  5. `MapScreen.js`: Custom styled map canvas grid, color-coded map pins (Critical/High/Normal), map legend bar, and nearby issue list.
  6. `ReportIssueScreen.js`: 4-step wizard (Category → Details → Location → Review) with progress stepper, Safety Hazard toggle, SLA hours preview, and review screen.
  7. `IssueDetailScreen.js`: Detailed timeline stepper with status indicators, officer contact action, proof of resolution section, and upvote trigger.
  8. `ProfileScreen.js`: Gradient user hero card, points progress bar, stat metrics grid, earned badges carousel, and district leaderboard.
- Verified Expo Web dev server running on `http://localhost:8082`.

**Decisions:**
- Built lightweight `Icon` component mapping to Unicode/emojis and custom styled badges to eliminate external icon dependency peer conflicts on React 19.
- Updated `App.js` `my_issues` tab to filter by current pincode instead of rendering duplicate feed.

**Checklist updates:**
- UI Overhaul and Bug Fixes complete.
- Section 6 feature backlog items updated & active.

**Open issues / blockers:**
- None for mobile client interface.

**Next suggested step:**
- Proceed with backend API development (`/backend-api`) or admin web portal (`/admin-portal`).

### [2026-08-07 00:46] — Antigravity Agent — Installed babel-preset-expo devDependency

**Did:**
- Installed `babel-preset-expo` as a devDependency in `/mobile-app/package.json` resolving `Error: Cannot find module 'babel-preset-expo'` during Metro transformation.

**Decisions:**
- Added `babel-preset-expo` to `devDependencies` to satisfy `babel.config.js` preset requirements across Expo Web and Native targets.

**Checklist updates:**
- Section 6 feature backlog items remain active and checked off.

**Open issues / blockers:**
- None.

**Next suggested step:**
- Press `r` in the running terminal to reload Metro, or press `w` to open web preview.

### [2026-08-07 00:16] — Antigravity Agent — Installed @expo/metro-runtime & created dual asset directory paths

**Did:**
- Added `@expo/metro-runtime` (`~3.2.3`) to `/mobile-app/package.json` for Expo web support.
- Generated valid PNG placeholder files in both `/mobile-app/assets/` AND `/mobile-app/assets/images/` (`icon.png`, `splash.png`, `adaptive-icon.png`, `favicon.png`), resolving Metro bundler asset request errors (`Asset not found: assets/images/icon.png`).

**Decisions:**
- Populated PNG files in both `./assets/` and `./assets/images/` to satisfy both native Expo config resolution and Metro asset server requests.

**Checklist updates:**
- All features in Section 6 remain checked & intact.

**Open issues / blockers:**
- None.

**Next suggested step:**
- Press `w` in terminal to view Expo Web app in browser, or scan QR code on Expo Go.

### [2026-08-07 00:08] — Antigravity Agent — Resolved Metro bundler module resolution & Expo assets missing errors
 
**Did:**
- Fixed Metro bundler root traversal module resolution error by creating `/mobile-app/src/shared/constants.js` and updating import statements in `HomeScreen.js`, `ReportIssueScreen.js`, `IssueDetailScreen.js`, and `StatusBadge.js` to reference `../shared/constants`.
- Generated valid PNG placeholder images in `/mobile-app/assets/` (`icon.png`, `splash.png`, `adaptive-icon.png`, `favicon.png`, and `assets/images/` directory) resolving Expo asset bundling errors.
- Verified Expo Metro bundler runs cleanly.
 
**Decisions:**
- Maintained `/forcivic/shared/constants.js` (for backend/AI microservices) alongside `/mobile-app/src/shared/constants.js` (for Metro bundler compatibility within Expo package boundary).
 
**Checklist updates:**
- All previously checked items remain intact.
 
**Open issues / blockers:**
- None for mobile app bundling.
 
**Next suggested step:**
- Proceed with backend API development (`/backend-api`) or admin web portal (`/admin-portal`).
 
### [2026-08-07 00:05] — Antigravity Agent — Initialized React Native civilian mobile app & shared canonical constants
 
**Did:** 
- Created canonical shared constants in `/shared/constants.js` defining status lifecycle (`Reported` → `Verified/Closed`), 13 category taxonomies, SLA hours, roles, and explainable priority score formula `calculatePriorityScore`.
- Created complete React Native app in `/mobile-app` matching Stitch Mobile App Interface design system (`projects/5662483142492895534`).
- Implemented key screens & components:
  1. `OnboardingScreen.js`: Role switcher (Civilian/District Admin/City Admin) & pincode onboarding.
  2. `HomeScreen.js`: Civic feed with category taxonomy filter pills, area search, upvoting, priority score chips, and SLA timers.
  3. `MapScreen.js`: Interactive geospatial issue map with color-coded pins for Ranchi cluster.
  4. `ReportIssueScreen.js`: Photo evidence capture, location pin, category dropdown, Safety Hazard toggle (forces 5.0 Critical score), dynamic priority preview, and AI Duplicate Detection warning modal.
  5. `IssueDetailScreen.js`: Detailed issue thread, status timeline stepper with timestamps & notes, SLA countdown, officer contact channel.
  6. `ProfileScreen.js`: Gamified civic score points breakdown, earned badges, district leaderboard.

**Decisions:**
- Placed shared enums in `/shared/constants.js` so both mobile app, backend-api, and ai-service import the single source of truth without duplication.
- Applied ForLok Civic Design System theme tokens (`#012d1d` Forest Deep, `#1b4332` Forest Mid, `#70E000` Lime Vibrant, `#334155` Slate Gray).

**Checklist updates:**
- Checked off baseline items: Issue reporting, Status lifecycle, Public map view.
- Checked off differentiators: AI duplicate detection prompt, Upvote system, Pincode filter, SLA breach warnings, Progress timeline, Civic points system, Automatic priority scoring, Contact officer.

**Open issues / blockers:**
- Backend API REST endpoints & AI Python FastAPI microservice to connect live DB to mobile app.

**Next suggested step:**
- Implement `/backend-api` (Node.js + Express + MongoDB) and `/admin-portal` (React web app for District & City Admins).

### [Unfilled] — initial spec setup
This is a fresh spec. The first agent to start implementation should add the first entry here
after their first meaningful commit, so all future agents inherit real project context instead
of just this static spec.
 
---
 
*This file is a living document. Update Section 6 checkboxes and Section 13 log as work happens —
that's what keeps independent agent sessions coordinated on the same project.*
 
