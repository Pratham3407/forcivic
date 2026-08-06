# AGENTS.md — SIH25031 Crowdsourced Civic Issue Reporting & Resolution System
 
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
- [ ] Issue reporting with photo/video + geo-tag
- [ ] Status lifecycle with push/SMS notifications on change
- [ ] Public map view of open issues
### Differentiators
- [ ] AI-based duplicate merging (cluster by location + category + time window; confirm via text/image similarity; merge into one thread)
- [ ] Upvote/confirm system (feeds priority score)
- [ ] Pincode filter + area search (opt-in civilian location access)
- [ ] SLA breach alerts (auto-escalate on category time budget overrun)
- [ ] Worker reassignment (admin prompted if worker unavailable/left; logged on issue timeline)
- [ ] Progress updates visible to all civilians on that issue thread
- [ ] Points/civic score system (reporting + verified-resolution bonus)
- [ ] Feedback on work + public worker profiles (aggregated ratings)
- [ ] Automatic priority assignment (weighted score — see Section 7, not a static lookup)
- [ ] Contact officer / direct follow-up channel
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
 
> **Template for new entries — copy this block, fill it in, add to the top of this section:**
>
> ```
> ### [YYYY-MM-DD HH:MM] — <agent/tool name> — <one-line summary of task>
> **Did:** what was built/changed, and which files/dirs
> **Decisions:** any architecture/scope choices made and why
> **Checklist updates:** which Section 6 items were checked off
> **Open issues / blockers:** anything left broken, untested, or ambiguous
> **Next suggested step:** what the next agent should probably tackle
> ```
 
### [Unfilled] — no entries yet
This is a fresh spec. The first agent to start implementation should add the first entry here
after their first meaningful commit, so all future agents inherit real project context instead
of just this static spec.
 
---
 
*This file is a living document. Update Section 6 checkboxes and Section 13 log as work happens —
that's what keeps independent agent sessions coordinated on the same project.*
 
