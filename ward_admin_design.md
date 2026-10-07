# Ward Admin Role & Workflow Design

## 1. Understanding the Objective
Based on your description, the goal is to introduce a localized, department-specific government administrator role—the **Ward Admin**. 

In the real world (like with MGVCL in Gujarat for electricity), issues aren't just thrown into a massive district-wide pool. They are assigned to local government subdivisions (wards). The Ward Admin acts as the localized manager or "government contractor" responsible for fixing issues in their specific ward, for their specific department.

## 2. New Hierarchy & Scope
Currently, the system hierarchy is:
`Super Admin (State) -> City Admin (City) -> District Admin (Zone) -> Worker`

**Proposed Hierarchy:**
`Super Admin (State) -> City Admin (City) -> District Admin (Zone) -> **Ward Admin (Ward)** -> Worker`

* **Scope:** A Ward Admin's jurisdiction is strictly bounded by a `wardId` and their specific `department` (e.g., Electricity, Sanitation, Water Board).
* **Routing:** When a civilian reports a broken streetlight, the system geo-locates the issue to a specific **Ward**. It is automatically routed to the Ward Admin for Electricity in that Ward.

## 3. Core Responsibilities of a Ward Admin
- **Dashboard Access (Web App):** They log into the web portal and only see issues that fall within their `wardId` and `department`.
- **Issue Management:** They acknowledge the problem, transition it to "In Progress", and can either fix it directly (acting as the field authority) or assign it to specific field workers under them.
- **Verification:** Once fixed, they mark the issue as "Resolved", triggering notifications back to the citizen.

## 4. Required System Changes (Data Model)

To support this, we need to add the Ward concept to the database.

**A. New Collection: `Ward`**
- `id`
- `name` (e.g., "Ward No. 5")
- `zoneId` (Links the ward to a parent district/zone)
- `cityId`, `stateCode`
- `boundary` (GeoJSON polygon for auto-routing civilian issues into this ward based on coordinates)
- `isActive`

**B. Updates to `Admin` & `Worker` Models**
- Add `'ward_admin'` to the allowed `role` enum.
- Add `wardId` to the `Admin` model (so we know which ward they manage).
- Add `wardId` to the `Worker` model (so workers belong to a specific ward).

**C. Updates to `Issue` Model**
- Add `wardId` to the issue schema.
- Update the geospatial routing logic: When an issue is reported, find which Ward polygon the GPS coordinates fall into and assign the `wardId`.

## 5. Implementation Procedure (Once Approved)

If this design aligns with your vision, the implementation will follow these steps:

### Phase 1: Backend API
1. **Models:** Create the `Ward` model. Update `Admin`, `Worker`, and `Issue` models to include `wardId`. Add `ward_admin` to the roles enum.
2. **Routing Logic:** Update the `locationController` and `issueController` so that new issues are geo-tagged with a `wardId`.
3. **RBAC (Role-Based Access Control):** Update middleware so `ward_admin` can only fetch issues, workers, and stats where `issue.wardId === admin.wardId` AND `issue.department === admin.department`.

### Phase 2: Web App (Admin Portal)
1. **Auth & Routing:** Allow `ward_admin` to log in.
2. **Dashboard:** Create a simplified dashboard for Ward Admins. Keep it simple and focused:
   - "My Ward's Open Issues"
   - "Assign Worker / Update Status"
3. **Super Admin / City Admin views:** Add the ability for higher admins to create Ward Admins and define Wards.

### Phase 3: Mobile App & AI
1. (Minimal changes required) Ensure issue timeline reflects actions taken by the "Ward Admin".

---
**Next Steps:**
Please review this design. Does this capture exactly how you want the Ward Admin to function? Let me know if you want to refine the hierarchy (e.g., does a Ward Admin manage multiple departments, or strictly one like MGVCL?) or if you want to proceed with this implementation plan!
