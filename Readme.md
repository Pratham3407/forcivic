# ForLok
 
**Theme:** Clean & Green Technology | **Category:** Software
 
---
## 1. What We're Trying to Achieve
 
Close the loop between "a citizen notices a broken city" and "the city government fixes it and can prove it did."
 
- **Civilian goal:** Report an issue in seconds, see that others reported the same one, get a transparent status, earn recognition for participating, and know exactly who to contact if it's stuck.
- **Government goal:** Turn thousands of unstructured complaints into a prioritized, auto-routed, accountable workload — with a paper trail for every decision.
**Success metrics:** faster average resolution time, higher % of issues actually resolved (not just filed), and visible proof of responsiveness that rebuilds civic trust.
 
---
 
## 2. Roles
 
| Role | Surface | Core responsibilities |
|---|---|---|
| **Civilian** | Mobile app | Report issues, upvote/confirm existing ones, track status, give feedback, earn points, contact officer |
| **District Admin** | Web portal | Manage issues within their area, assign/reassign workers, update progress, respond to escalations |
| **City Admin** | Web portal | City-wide oversight, cross-district reassignment, analytics, SLA enforcement across all districts |
 
Escalation path: Civilian → District Admin → (SLA breach or civilian escalation) → City Admin.
 
---
 
## 3. Core Feature Set
 
### Baseline (expected of any such system)
- Issue reporting with photo/video + geo-tag
- Status lifecycle: Reported → Acknowledged → Assigned → In Progress → Resolved → Verified/Closed
- Push/SMS notifications on status change
- Public map view of open issues
### Differentiators (your additions)
- **AI-based duplicate merging** — cluster reports by location + category + time window, confirm via text/image similarity, merge into one thread
- **Upvote/confirm system** — Reddit-style, also feeds the priority score
- **Pincode filter + area search** — with opt-in civilian location access
- **SLA breach alerts** — auto-escalate if a category's time budget is exceeded
- **Worker reassignment** — if assigned worker is unavailable/has left, admin gets prompted, reassignment logged on issue timeline
- **Progress updates visible to all civilians** on that issue thread
- **Points/civic score system** — for reporting, and a bonus when a report is verified/resolved
- **Feedback on work + worker profiles** — post-resolution rating, aggregated into a worker's public track record
- **Automatic priority assignment** — weighted score, not a static lookup (see §5)
- **Contact officer / follow-up** — direct channel from civilian to the responsible admin
- **Nearby-user alerts** — notify others in the same/surrounding area when a new issue is reported
---
 
## 4. Category Taxonomy (maps to department routing)
 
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
 
---
 
## 5. Automatic Priority Scoring
 
```
priority_score = f(
  base_severity[category],        // static weight from the table above
  upvotes / duplicate_reports,     // more people affected → more urgent
  proximity_to_sensitive_site,     // school, hospital, main road within Xm
  time_open,                       // escalates the longer it sits unresolved
  safety_flag                      // exposed wires, open manholes → force Critical
)
```
 
This gives a defensible, explainable "AI-driven prioritization" story rather than a hardcoded if/else — worth emphasizing to judges since it's explicitly called out as a differentiator in the official problem statement.
 
---
 
## 6. Suggested Tech Stack
 
Chosen to match your existing MERN background so you can move fast during the hackathon, while covering the geospatial and AI needs the problem demands.
 
| Layer | Choice | Why |
|---|---|---|
| Mobile app (Civilian) | **React Native** | Reuses JS/React skills, single codebase for Android/iOS |
| Web portals (Admin) | **React.js** | Consistent with mobile, fast to build dashboards |
| Backend API | **Node.js + Express** | Matches your MERN internship experience |
| Database | **MongoDB** with `2dsphere` geospatial indexes | Native geo-queries for pincode/area/radius search; fits MERN stack. (Alternative: PostgreSQL + PostGIS if you want heavier geo-analytics) |
| AI/ML microservice | **Python + FastAPI** | Handles duplicate-detection (text/image embedding similarity) and priority scoring; called via REST from the Node backend |
| Real-time updates | **Socket.io** | Live status updates, nearby-user alerts |
| Push notifications | **Firebase Cloud Messaging** | Cross-platform mobile push |
| Media storage | **Cloudinary or AWS S3** | Photo/video proof uploads |
| Maps | **Mapbox or Google Maps API** | Map view, geo-tagging, area search |
| Auth | **JWT + role-based access control** | Civilian / District Admin / City Admin permission tiers |
| Hosting (demo) | **Render/Vercel (web) + Railway/AWS (API + AI service)** | Quick to deploy for a hackathon demo |
 
---
 
## 7. Rough Data Model
 
- **User** (civilian): id, name, contact, points, verified_reports, pincode
- **Admin**: id, role (district/city), assigned_area, department
- **Worker**: id, department, status (active/on_leave/left), assigned_issues[]
- **Issue**: id, category, description, media[], location (geo), status, priority_score, reported_by[], upvotes, assigned_worker, timeline[], sla_deadline
- **Feedback**: issue_id, worker_id, rating, comment
- **Notification**: user_id, issue_id, type, read_status
---
 
## 8. Suggested Build Order (for hackathon time constraints)
 
1. Core reporting + status lifecycle (civilian app + admin portal skeleton)
2. Category taxonomy + manual routing
3. Geospatial features: map view, pincode/area filter
4. Upvote + duplicate merging (start rule-based on location+category, layer AI similarity if time allows)
5. Automatic priority scoring
6. Worker assignment/reassignment + SLA alerts
7. Points system + feedback/ratings
8. Contact officer + nearby-user alerts
9. Polish: notifications, analytics dashboard for City Admin
---

## 9. Recent Updates

**Worker Profile, RBAC & Test Seeding**
- **Worker Management**: Created a premium, single-column `WorkerForm` for capturing worker credentials.
- **Security & UX**: Implemented auto-generation for highly secure 9-character passwords and Worker IDs, complete with copy-to-clipboard functionality.
- **Role-Based Access Control (RBAC)**: Enforced strict backend-level isolation for Zone Ministers (`district_admin`), ensuring they can only access, view, and manage workers assigned specifically to their zone.
- **City Admin Oversight**: Upgraded the `CityZoneManagement` interface with drill-down functionality, allowing Super Admins to dynamically filter the `WorkforceOperations` view to a specific zone.
- **Test Seeding**: Generated a robust seeding script (`seed-vadodara-workers-and-issues.js`) that provisions 5 test workers (spanning all 5 categories) exclusively for Zone 5, along with correctly mapped and assigned civic issue tickets.

**National-Scale Geographic Mapping & Routing**
- **LGD Automated Boundaries**: Upgraded the City schema and created a seeder (seedLGD.js) to automatically provision massive, mathematically perfect GeoJSON boundaries using official Local Government Directory (LGD) datasets.
- **Fail-Safe Routing Engine**: Enhanced issueRouting.js to cascade through geometric checks (Zone -> City Boundary -> Pincode fallback). 100% guarantees no issues are orphaned, even if a city hasn't formally mapped its internal zones yet.
- **Smart Zone UI**: Redesigned the Ward Admin Creation map. Replaced error-prone manual polygon drawing with a precision map where City Admins instantly toggle/select pre-existing officially drawn Zones to assign jurisdictions.

**Issue Resolution & Geographic Verification Workflow**
- **Resolution Verification**: A resolution report is rejected unless it carries an 'After' photo (issueController.js). The photo's capture location is deliberately NOT verified — a worker may take the photo on site and upload it to the ward office afterwards.
- **Resolution Proofs**: Built the Verification UI for Zone Admins to review mandated 'After-Photos' and execution details before a ticket can be permanently closed.

**Government Department vs Contractor Workflow Delegation**
- **Hierarchical Routing**: Enabled Ward Admins (representing specialized Gov Departments like Electricity or Water Board) to span multiple geographic Zones.
- **Split Queue Dashboard**: Refined the IssueManagementAudit page by injecting a specialized tab system that instantly filters the workload for Zone Admins into 'Government-Handled' vs 'Contractor-Handled' civic issues.


**Role Refactoring & Mutual Exclusivity**
- **Worker to Contractor Migration**: Completely phased out the standalone Worker role, transforming it into a full-fledged Contractor role nested securely under the unified Admin schema.
- **Mutual Exclusivity Enforcement**: Implemented strict backend validations to ensure a Contractor and a Ward Admin (Government) cannot be concurrently assigned to the same department within the same geographic zone, preventing jurisdictional collisions.
- **Admin Dashboard UI Overhaul**: Replaced all Worker-centric components in the web portal with dedicated ContractorOperations interfaces for Zone Admins to seamlessly recruit, manage, and dispatch contractors.
- **Dynamic KPI & Map Scoping**: Upgraded the City Admin dashboard to automatically ingest official City GeoJSON boundaries on login, perfectly centering the live map. Ensured the 3 primary KPI metrics dynamically filter to display only statistics relevant to the authenticated City Admin's jurisdiction.

**Verified & Closed Issues Archive (Investigation & Audit System)**
- **Immutable Chain of Custody**: Created the Investigation Archive (`/archive`) which displays a permanent, uneditable timeline of all actions taken on a closed ticket.
- **Geospatial Hotspot Mapping**: Integrated Leaflet maps to toggle a geospatial view of closed issues, helping city planners visually identify areas with high structural failure rates.
- **SLA Penalty Tracking & Weather Context**: Backend now calculates financial penalties for SLA breaches upon resolution and securely records the ambient weather conditions when the issue was reported and resolved.
- **Data Integrity Fix**: Rewrote the issue resolution image uploader to convert images to Base64 strings, permanently fixing broken `blob:` URLs in the Verification Queue.

**Admin Profile Persistence & Multi-Zone Contractor Upgrades**
- **Profile Image Persistence**: Completely refactored the image upload logic across `CityAdminForm.jsx`, `WardAdminForm.jsx`, and `ContractorForm.jsx`. Replaced transient `URL.createObjectURL` logic with robust `FileReader` Base64 encoding. Updated the `Admin` backend schema and controllers to reliably persist these as `avatarUrl`, ensuring profile photos actually survive page reloads and render everywhere.
- **Contractor Multi-Zone Support**: Upgraded the `Admin` schema to support an array of `zoneIds` for Contractors (previously restricted to a single zone). A large contractor can now span multiple administrative zones within a city.
- **Super Admin Contractor Creation**: Overhauled the contractor creation form by adding cascading **State** and **City Filter** dropdowns. Super Admins can now explicitly drill down to a specific city before assigning the new multi-select zone checkboxes, preventing them from seeing a statewide dump of all zones.
- **Routing & UI Fixes**: Fixed a `404` navigation bug by redirecting the Contractor cancellation button to `/contractors` instead of the deprecated `/workforce` route. Re-styled the `View Details` and `Edit` action buttons on the Contractor Operations dashboard to seamlessly match the broader UI theme (`contractor-action-btn`).

---

## 10. Development — one-command launcher

From the repo root:

| Command | What it does |
|---|---|
| `npm run install:all` | Installs deps for root, `backend-api`, `web-app/Admin`, `mobile-app`, and creates `ai-service/.venv` + installs `requirements.txt` (idempotent). |
| `npm run dev` | **backend + AI + web in a single terminal** — labeled, color-coded logs (`BACKEND`/`AI`/`WEB`) via `concurrently`. Ctrl+C stops everything. Mobile is **not** included here (Expo needs an interactive terminal). |
| `npm run dev:terminals` | **Everything including mobile, one window/tab per service** (backend, ai, web, mobile). Mobile runs fully interactive — Expo QR code, key menu, live reload. **This is the recommended way to run the Expo app.** |
| `npm run dev:backend` / `dev:ai` / `dev:web` / `dev:mobile` | Start a single service. `dev:mobile` runs `expo start --offline` interactively (QR + key menu), exactly like `npx expo start`. |

Ports (unchanged): backend-api `5000`, ai-service `8000`, web-app/Admin `5173`, mobile-app `8081`.

`npm run dev` runs a warn-only pre-flight first (`npm run preflight`): checks shared-constants sync, `node_modules`/Python venv presence, `.env` files + required keys (names only — values are never printed), and whether the four ports are free (naming the occupying process when not). Warnings print the exact fix command but **never block startup**.

Notes:
- Expo's QR code and interactive key menu need a real terminal, which is why `dev:terminals` (or standalone `dev:mobile`) is the right way to work on the mobile app; the combined `npm run dev` deliberately leaves mobile out.
- Works on Windows, macOS and Linux — the AI launcher picks `python`/`python3` and the venv's `Scripts/` or `bin/` interpreter automatically; `dev:terminals` uses Windows Terminal (`wt`) or classic `cmd` on Windows, Terminal.app on macOS, and `gnome-terminal`/`x-terminal-emulator` on Linux.

