# Issue Resolution & Verification Workflow

This document outlines the proposed procedure for handling the resolution of civic issues by Ward Admins/Contractors and the subsequent verification by Zone Admins.

## 1. Current State vs. Proposed Workflow

Currently, an issue moves through the lifecycle: `Reported -> Acknowledged -> Assigned -> In Progress -> Resolved -> Verified/Closed`. 

The proposed workflow formalizes the transition from **In Progress** to **Verified/Closed** through a strict accountability chain.

### Step 1: The Resolution Submission (Ward Admin / Worker)
Once the problem is physically fixed, the assigned Worker or Ward Admin must submit a **Resolution Report** through their mobile/web app.

**Resolution Form Fields:**
- **Action Taken Description:** A detailed text description of what was done to fix the problem (e.g., "Replaced the 40W street bulb and fixed the internal wiring").
- **Cost / Resources Used (Optional):** Tracking materials used for future budget analysis.
- **Before Photo:** The original photo from the civilian (or a new one taken right before work started).
- **After Photo (Mandatory):** A live photo taken at the site showing the resolved problem.
- *System Action:* Submitting this form changes the issue status from `In Progress` to `Resolved`.

### Step 2: The Verification Queue (Zone Admin)
The issue does not automatically close. Instead, it enters a **Verification Queue** visible only to the Zone Admin (District Admin).

- The Zone Admin reviews the Resolution Report side-by-side (Before vs. After).
- **Approve:** If the fix is satisfactory, the Zone Admin approves it. The status changes to `Verified/Closed`. The contractor/worker's track record is updated.
- **Reject:** If the fix is incomplete or fraudulent, the Zone Admin rejects it. The status reverts to `In Progress` with a mandatory feedback note (e.g., "Debris was not cleared from the road after filling the pothole"), sending it back to the Ward Admin.

---

## 2. Recommended System Improvements

To make this system highly robust and prevent contractor fraud (a common issue in government contracting), I suggest adding the following advanced features:

### A. Geo-fenced "After" Photos (Anti-Fraud)
- **Improvement:** When the worker takes the "After" photo, the app captures their GPS coordinates. The system strictly verifies that the "After" photo was taken within 50 meters of the original issue's coordinates.
- **Why:** Prevents contractors from uploading photos of a different completed job to claim this one is finished.

### B. Citizen Verification Loop (Transparency)
- **Improvement:** When the worker submits the Resolution Report (Status: `Resolved`), the civilian who originally reported the issue receives a notification with the "After" photo.
- **Action:** The civilian has 24 hours to click **"Looks Good"** or **"Not Fixed"**. 
- **Why:** If the civilian confirms it, the Zone Admin can bulk-approve it safely. If the civilian contests it, the Zone Admin knows to inspect it carefully. This builds massive public trust.

### C. AI Automated Verification (Efficiency)
- **Improvement:** Before passing the report to the Zone Admin, pass the Before and After photos to an AI Vision model. The AI can provide a confidence score (e.g., "95% match - Pothole filled").
- **Why:** If the Zone Admin has hundreds of issues a day, they can automatically trust the AI-approved ones and only manually review the low-confidence ones.

### D. SLA Pause on Verification
- **Improvement:** Stop the Service Level Agreement (SLA) timer as soon as the status hits `Resolved`. 
- **Why:** The worker shouldn't be penalized for the time it takes the Zone Admin to review and verify the work.

---

## 3. Implementation Plan

If you approve of this procedure, here is how we will implement it:
1. **Backend Database:** Update the `Issue` schema to include a `resolutionReport` object (containing description, photos, workerId, timestamps).
2. **Frontend (Workers/Ward Admins):** Build the "Resolve Issue" modal/page where they can upload the After photo and write the description.
3. **Frontend (Zone Admins):** Build a new `VerificationQueue.jsx` dashboard where they can see split-screen comparisons of Before/After photos and click "Approve" or "Reject".

Let me know which of the suggested improvements you like, and we can proceed with the implementation!
