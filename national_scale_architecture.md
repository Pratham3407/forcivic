# National-Scale Architecture & Provisioning Design

When scaling ForCivic to handle an entire country like India or a massive state like Gujarat, the system must seamlessly handle the onboarding of new cities, the delegation of power, and—most importantly—prevent issues from getting "lost" if a city hasn't been fully configured yet (e.g., the "Anand City" visibility problem).

This document outlines the structured flow of how administrative entities are created, and how we solve the problem of issues disappearing.

---

## 1. The "Anand City" Visibility Problem (Why issues disappear)

**What is happening right now?**
When a citizen in Anand reports an issue, the mobile app captures their GPS and Pincode. The backend tries to find a `Zone` boundary that matches the GPS. 
- If the Super Admin hasn't created Anand City or drawn its Zones yet, the geo-lookup fails.
- The system falls back to the Pincode, marking the issue as `geolocated` (it knows it's in Gujarat/Anand), but `cityId` and `zoneId` are `null`.
- **The Bug:** Because the City Admin's dashboard only loads issues matching their specific `cityId` in the database, these `null` issues become completely invisible to everyone except the database administrator.

**The Solution:**
We need an **"Unmapped / Orphaned Issues"** queue for the Super Admin, and a way to retroactively assign issues when a city is officially onboarded.

---

## 2. The Structured Provisioning Flow (Top-Down)

To manage India/Gujarat effectively, we must strictly follow this top-down provisioning chain:

### Step 1: Super Admin Onboards a City (State Level)
The Super Admin is the highest authority. They do not manage daily civic issues; they manage **infrastructure**.
1. Super Admin navigates to **City Management**.
2. They click "Onboard New City" (e.g., Anand).
3. They define the **City Boundary** on a high-level map and save it. This creates a valid `City` entity in the database with a unique `cityId`.
4. *Automated Action:* The backend immediately searches the database for all past "Orphaned" issues in the Anand pincode area and injects this new `cityId` into them.

### Step 2: Super Admin Creates the City Admin
1. Super Admin goes to **Admin Management**.
2. They create a "City Admin" profile and link it to the newly created "Anand" `cityId`.
3. The Super Admin's job for Anand is now permanently done.

### Step 3: City Admin Divides the City into Zones
1. The new City Admin logs in. They see the boundaries of Anand City that the Super Admin drew.
2. They navigate to **Zone Management**.
3. They slice their city into smaller chunks by drawing polygons (Zone 1, Zone 2, Zone 3). This creates `Zone` entities.
4. They create **Zone Admins** and assign one to each Zone.

### Step 4: City Admin Maps the Government Wards
1. The City Admin navigates to **Ward Management**.
2. They create a Ward Admin for a specific department (e.g., *MGVCL - Electricity*).
3. Using the new system we just designed, they select which Zones this Ward Admin will cover.

---

## 3. How Issues Flow in this New Structure

With the structure fully provisioned, here is what happens when an issue is reported:

- **Scenario A (Perfect Flow):** A pothole is reported in Zone 1. It geographically intersects Zone 1's boundary. It is instantly visible to the Zone 1 Admin and the Anand City Admin.
- **Scenario B (Government Flow):** A broken streetlight is reported in Zone 2. It geographically intersects Zone 2. It is instantly visible to the Zone 2 Admin (for oversight) and the Electricity Ward Admin (for fixing).
- **Scenario C (Unmapped Area / City Expansion):** A citizen reports an issue on the extreme outskirts of Anand, outside the drawn Zone boundaries, but within the Anand City boundary.
  - *Result:* The issue is assigned to the `cityId`, but `zoneId` is null. 
  - *Visibility:* The **City Admin** sees it in a special "Unzoned Issues" queue and can manually assign it to a Zone Admin, telling them to expand their zone boundaries.
- **Scenario D (Completely New Unregistered City):** A citizen in a random rural village uses the app. The city doesn't exist in our DB at all.
  - *Result:* `cityId` and `zoneId` are null.
  - *Visibility:* The **Super Admin** sees it in a global "Unmapped Demands" queue. If they see 500 issues originating from this village, it signals the Super Admin that they need to officially onboard that village as a new City in Step 1!

---

## 4. Implementation Action Plan

To implement this structure and fix the missing data problems, here is the roadmap:

1. **Fix the Routing Engine (`issueRouting.js`):** 
   - Ensure that if an issue fails the Zone polygon check, it actively searches for a `City` polygon check so that `cityId` is populated.
2. **Build the Super Admin "Orphaned Queue":**
   - Add a dashboard for the Super Admin to view all issues where `cityId` is null, grouped by State/Pincode, so they know where demand is coming from.
3. **Build the City Admin "Unzoned Queue":**
   - Add a tab for City Admins to see issues that fell inside their city, but outside any specific Zone.
4. **Retroactive Assignment Script:**
   - Write a database hook so that when a Super Admin creates a new City, the system auto-claims all historical issues from that region.

Please review this structural flow. If you agree that this perfectly models the national-scale expansion and solves the "missing issues" bug, I will begin implementing the Routing Engine fixes and the Orphaned Queues!
