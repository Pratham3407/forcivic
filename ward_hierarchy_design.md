# Ward Admin Hierarchy & Issue Routing Design

Based on your explanation of how Indian government bodies (like MGVCL for electricity or municipal water boards) operate, I have refined the architecture to perfectly match this real-world hierarchy.

This document outlines the design for differentiating Government-fixed issues vs Contractor-fixed issues, dynamic departments, and how City, Zone, and Ward admins interact.

---

## 1. The Core Hierarchy (Who Manages What)

### A. Super Admin (Global Setup)
- **Dynamic Departments:** The Super Admin defines the categories of problems and creates **Departments** dynamically (e.g., *MGVCL (Electricity)*, *Water Supply Board*, *PWD*). 
- *Why:* If a new government initiative starts (e.g., *Swachh Bharat Sanitation*), the Super Admin just adds it to the system without changing code.

### B. City Admin (Mapping Wards to Zones)
- The City Admin manages the **Ward Admins**.
- **The Big Change:** Instead of drawing a custom polygon on a map for a Ward Admin, the City Admin **selects existing Zones**. 
- *Example:* If Zone 1 and Zone 2 are very small, the City Admin creates an "Electricity Ward Admin" and assigns *both* Zone 1 and Zone 2 to them. 
- *Result:* That single Ward Admin is now responsible for all electricity issues in both zones.

### C. Zone Admin (The Overseer)
- The Zone Admin manages their specific geographic area.
- They can see which Ward Admins (Government entities) are assigned to their Zone.
- They act as the **final approver** for all work done in their Zone, whether by a contractor or a Ward Admin.

### D. Ward Admin (The Government Fixer)
- Responsible for fixing issues for their specific Department (e.g., Electricity) within the Zones assigned to them.
- They act like a specialized government contractor.

---

## 2. Issue Routing & Resolution Flow

Here is the exact lifecycle when a citizen reports an issue:

1. **Citizen Reports a Problem:** (e.g., a broken street transformer).
2. **Dual-Routing:** The system identifies the location. Because it's an Electricity issue, it instantly appears on the dashboard of:
   - The **Zone Admin** (for oversight).
   - The **Ward Admin** assigned to that Zone for Electricity (for fixing).
3. **The Fix:** The Ward Admin goes to the site, fixes the transformer, and submits the **Resolution Report** (with the After Photo).
4. **The Verification:** The issue enters the Zone Admin's verification queue. The Zone Admin sees the proof and clicks **"Verified/Closed"**.

---

## 3. UI Updates for the Admin Portal

To support this, I propose the following UI additions to the Admin Portal:

### For the Super Admin:
- **Department Management Page:** A simple page to add, edit, or remove Departments (e.g., MGVCL, Water Board).

### For the City Admin:
- **Ward Admin Creation Form Update:** Remove the map drawing tool. Replace it with a multi-select dropdown of all Zones in the City. The City Admin simply checks the boxes for which Zones this Ward Admin will handle.

### For the Zone Admin:
- **Split Dashboard (Gov vs. Contractor):** 
  - On the Zone Admin's `Issue Management` page, we add two tabs or distinct sections:
    1. **"Government / Department Issues"**: Issues assigned to Ward Admins (Electricity, Water). The Zone Admin mainly monitors these and verifies them once resolved.
    2. **"Contractor / General Issues"**: Issues like potholes or garbage that the Zone Admin must manually assign to local `Workers`/contractors.

---

## 4. Suggestions for Improvement

1. **Auto-Assignment for Ward Admins:** 
   - Because Ward Admins are directly mapped to Departments and Zones, we can make the backend **automatically assign** the issue to the correct Ward Admin the moment a citizen reports it. The Zone Admin won't have to manually click "Assign" for government-level problems.
2. **SLA (Time Limit) Differences:**
   - Government departments (Ward Admins) often have strict official SLAs (e.g., MGVCL must fix power outages in 12 hours). We can tie specific SLA timers to the Dynamic Departments created by the Super Admin.

---
**Next Steps:**
Please review this structure. If this accurately reflects the Government vs. Contractor flow and the Zone-mapping logic you want, I will begin implementing:
1. Dynamic Departments.
2. The City Admin's Zone-selection tool for Ward Admins.
3. The Split Queue (Gov vs Contractor) for the Zone Admin.
