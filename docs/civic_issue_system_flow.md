# Civic Issue Reporting System --- System Flow and Architecture

## 1. Civilian Mobile App Flow

### Authentication

1.  Start
2.  Open Mobile App
3.  Check whether the citizen is already registered.
4.  If **No**:
    -   Register
    -   Enter Details
    -   Email Verification
    -   Login
5.  If **Yes**:
    -   Login
    -   Email Verification if required
6.  Continue to the Home Feed (Instagram-like Civic Feed).

### Home Feed / Main Features

The civilian mobile application provides:

-   Report Issue
-   View My Reports
-   Nearby Issues
-   Notifications
-   Leaderboard
-   Rewards
-   Profile
-   Settings

### Report Issue Flow

A citizen can report an issue using:

-   Upload Photo / Video
-   Enter Description
-   Select Category
-   Location:
    -   GPS
    -   Landmark
    -   Address
-   Anonymous reporting option
-   Emergency option

The report then goes through AI processing.

### AI Processing During Reporting

The system performs:

1.  Image Processing
2.  NLP Processing
3.  Category & Priority Prediction
4.  Duplicate Detection

#### Duplicate Found

If a duplicate issue is detected:

-   Show the existing issue.
-   Ask whether the citizen wants to join/upvote the existing issue.
-   Increase the existing report count / upvote count.

#### No Duplicate

If no duplicate is found:

-   Create a new issue.

After processing:

-   Issue is submitted.
-   Citizen receives acknowledgement.

### Issue Tracking

Citizens can track an issue through stages:

1.  Issue Assigned
2.  Worker Started
3.  Worker Uploaded Proof
4.  Issue Resolved
5.  Verification Requested
6.  Receive real-time notifications

### Resolution / Citizen Action

After the issue is resolved, the citizen can:

-   Verify
-   Reject
-   Upload New Photo
-   Rate Worker
-   Write Feedback

If verified:

-   Citizen earns points/rewards.
-   Issue proceeds toward closure.

If rejected:

-   The issue can be reopened for review.

------------------------------------------------------------------------

## 2. Government Web Portal Flow

### Authentication

1.  Start
2.  Open Web Portal
3.  Check whether officer is registered.
4.  If **No**:
    -   Register as Officer
    -   Provide Details
    -   Email Verification
    -   Login
5.  If **Yes**:
    -   Login
6.  Role Selection

### Roles

The government portal supports:

-   District Admin
-   City Admin
-   Worker App / Portal

------------------------------------------------------------------------

## 3. District Admin Flow

### Dashboard

The District Admin dashboard provides:

-   New Complaints
-   Assigned Issues
-   SLA Alerts
-   Worker Management
-   Reports
-   Analytics

### Complaint Processing

1.  View New Complaint
2.  Review AI Result:
    -   Category
    -   Duplicate detection
    -   Priority
    -   Department
3.  Approve Complaint

If **Rejected**:

-   Reject Complaint
-   Provide rejection reason

If **Approved**:

-   Assign to Worker
-   Worker Updates Progress
-   Monitor Progress & SLA
-   Work Completed
-   Submit for Citizen Verification

### Citizen Verification

If the citizen verifies the issue:

-   Close Issue

If the citizen rejects verification:

-   Reopen Issue
-   Review Again

### Other District Admin Actions

District Admin can:

-   Assign Worker
-   Reassign Worker
-   Change Priority
-   Merge Complaints
-   Escalate to City Admin
-   Add Internal Notes

------------------------------------------------------------------------

## 4. City Admin Flow

### City Admin Dashboard

The City Admin has access to:

-   All District Overview
-   SLA Breach Overview
-   Analytics & Reports
-   Heatmap View
-   Department Performance
-   Manage Admins

### City Admin Actions

City Admin can:

-   Reassign issues between districts
-   Manage departments
-   Create District Admin
-   Modify category routing
-   Create citywide announcements
-   Manage system settings

------------------------------------------------------------------------

## 5. Worker App / Portal Flow

Worker authentication:

1.  Login
2.  View Assigned Issues
3.  Navigate to Issue Location using Map
4.  Start Work
    -   Update Status
5.  Upload Progress Photo
6.  Add Optional Notes
7.  Mark as Completed
8.  Submit for Verification

------------------------------------------------------------------------

## 6. AI Processing Flow

The AI service processes newly submitted reports.

### Input Data

The system receives:

-   Image
-   Text / Description
-   Location

### AI Analysis

Three primary analysis pipelines are used:

#### Image Analysis

Technology:

-   CNN / computer vision

Purpose:

-   Analyze uploaded images.
-   Identify visual characteristics of the reported issue.

#### Text Analysis

Technology:

-   NLP

Purpose:

-   Analyze the citizen's description.
-   Extract semantic information about the issue.

#### Location Analysis

Technology:

-   Geo Services

Purpose:

-   Analyze the reported location.
-   Determine relevant geographic/departamental information.

### AI Output

The AI generates:

-   Category Prediction
-   Duplicate Detection
-   Priority Score Calculation
-   Department Routing

The results are then:

1.  Stored in the database.
2.  Returned to the backend.
3.  Used to notify the relevant admin/department.

------------------------------------------------------------------------

## 7. Issue Lifecycle

Every reported issue follows a lifecycle:

``` text
Reported (Citizen)
        ↓
AI Processing (Analysis)
        ↓
Acknowledged (System)
        ↓
Assigned (To Worker)
        ↓
In Progress (Worker Started)
        ↓
Completed (Work Done)
        ↓
Verification (Citizen)
        ↓
     ┌──┴──┐
     ↓     ↓
  Verified Rejected
     ↓     ↓
  Closed  Reopen Issue
          (Review Again)
```

### Lifecycle States

1.  **Reported**
    -   Citizen submits the issue.
2.  **AI Processing**
    -   AI analyzes the report.
3.  **Acknowledged**
    -   System acknowledges the report.
4.  **Assigned**
    -   Issue is assigned to a worker.
5.  **In Progress**
    -   Worker has started working.
6.  **Completed**
    -   Worker marks the work as completed.
7.  **Verification**
    -   Citizen verifies the completed work.
8.  **Closed**
    -   Citizen verifies the resolution.
9.  **Reopened**
    -   Citizen rejects the resolution and the issue is sent back for
        review.

------------------------------------------------------------------------

## 8. High-Level System Architecture

### Client Applications

The system consists of:

-   React Native Mobile App
-   React.js Government Web Portal

Both communicate with the backend API.

### Backend

Backend technology:

-   Node.js
-   Express.js

The backend provides the central API layer.

### Database

Database:

-   MongoDB
-   MongoDB Atlas / configured MongoDB environment

The backend communicates with MongoDB for application data.

### AI Service

The backend communicates with an AI service built using:

-   Python
-   FastAPI

The AI service performs:

-   Image analysis
-   NLP analysis
-   Category prediction
-   Duplicate detection
-   Priority prediction
-   Department routing

### Media Storage

Media such as uploaded images/videos are stored in:

-   Cloudinary / S3-compatible media storage

### Notifications

Real-time/push notifications use:

-   Firebase Cloud Messaging (FCM)

### High-Level Architecture

``` text
                 ┌─────────────────────┐
                 │   React Native      │
                 │     Mobile App      │
                 └──────────┬──────────┘
                            │
                            │
                 ┌──────────▼──────────┐
                 │    Backend API      │
                 │   Node.js/Express   │
                 └───────┬───────┬─────┘
                         │       │
             ┌───────────┘       └────────────┐
             │                                │
      ┌──────▼───────┐                ┌──────▼──────┐
      │   MongoDB    │                │ AI Service  │
      │   Database   │                │ Python +    │
      │              │                │ FastAPI     │
      └──────────────┘                └─────────────┘
             │
      ┌──────▼────────┐
      │ Cloudinary /  │
      │ S3 Media     │
      │ Storage      │
      └───────────────┘

                 ┌─────────────────────┐
                 │     React.js        │
                 │  Government Portal  │
                 └──────────┬──────────┘
                            │
                            ▼
                    ┌───────────────┐
                    │ Backend API   │
                    └───────────────┘

Backend / Event System
        ↓
Firebase Cloud Messaging
        ↓
Citizen / Officer / Worker Notifications
```

------------------------------------------------------------------------

## 9. Role Relationships

The system has four primary user roles:

``` text
Citizen
   ↓
District Admin
   ↓
Worker
   ↑
City Admin
```

### Citizen

-   Reports issues
-   Tracks own reports
-   Verifies completed work
-   Rates workers
-   Provides feedback
-   Receives notifications
-   Earns rewards

### District Admin

-   Reviews complaints
-   Approves/rejects complaints
-   Assigns workers
-   Monitors SLA
-   Reassigns workers
-   Changes priority
-   Merges complaints
-   Escalates issues
-   Manages district-level operations

### Worker

-   Views assigned issues
-   Navigates to issue locations
-   Starts work
-   Updates status
-   Uploads progress proof
-   Completes work
-   Submits work for verification

### City Admin

-   Oversees districts
-   Monitors SLA
-   Views analytics
-   Views heatmaps
-   Manages departments
-   Manages administrators
-   Controls citywide settings
-   Performs cross-district reassignment

------------------------------------------------------------------------

## 10. Department Routing

The AI processing pipeline determines the appropriate department based
on the reported issue.

Conceptually:

``` text
Citizen Report
      ↓
AI Analysis
      ↓
Category Prediction
      ↓
Priority Score
      ↓
Department Routing
      ↓
Relevant Government Department
      ↓
District/Admin Workflow
      ↓
Worker Assignment
```

Possible departments may include categories such as:

-   Roads
-   Water
-   Sanitation
-   Electricity
-   Waste management
-   Public infrastructure
-   Other civic services

Use the actual categories configured by the application rather than
assuming this list is exhaustive.

------------------------------------------------------------------------

## 11. Notification Flow

Notifications are event-driven.

``` text
Event Triggered
       ↓
Backend
       ↓
Firebase Cloud Messaging
       ↓
User Receives Notification
```

Potential notification events include:

-   Issue submitted
-   Issue acknowledged
-   Issue assigned
-   Worker started work
-   Progress update
-   Issue completed
-   Verification requested
-   Citizen verification
-   Issue rejected/reopened
-   Issue closed
-   SLA breach
-   Administrative updates

Notifications should be sent to the appropriate user based on the event.

------------------------------------------------------------------------

## 12. Important Product Behavior

### Issue Location

Every issue should retain its own geographic location.

The system should support:

-   GPS coordinates
-   Address
-   Landmark
-   Pincode
-   Map location

### User Current Location

The civilian mobile app can obtain the user's current location and use
it for:

-   Reporting an issue
-   Determining pincode
-   Nearby issues
-   Map centering
-   Distance calculations
-   Location-based filtering

### Issue Map

The system should support displaying issues geographically.

Each issue should be represented according to:

-   Issue coordinates
-   Priority
-   Category
-   Status
-   Other applicable filters

------------------------------------------------------------------------

## 13. Map and Issue Visualization Requirements

The map should support:

-   Current citizen location
-   Issue markers
-   Issue priority visualization
-   Issue category/status visualization where appropriate
-   Issue marker interaction
-   Filtering
-   Nearby issue discovery
-   Worker navigation to assigned issues
-   Admin heatmap functionality where applicable

The map must distinguish:

``` text
User Location
vs.
Issue Location
```

and must never replace an issue's coordinates with the user's current
coordinates.

------------------------------------------------------------------------

## 14. Core Data Relationships

Conceptually:

``` text
Citizen
   │
   ├── Reports ───────→ Issue
   │                       │
   │                       ├── Location
   │                       ├── Category
   │                       ├── Priority
   │                       ├── Status
   │                       ├── Department
   │                       ├── Assigned Worker
   │                       ├── AI Results
   │                       └── Verification
   │
   └── Notifications
```

``` text
Issue
  │
  ├── AI Analysis
  │     ├── Category
  │     ├── Priority
  │     ├── Duplicate
  │     └── Department
  │
  ├── District Admin
  │
  ├── Worker
  │
  └── Citizen Verification
```

------------------------------------------------------------------------

## 15. Design Principles

When implementing features based on this system flow:

1.  Preserve the existing architecture.
2.  Reuse existing contexts and services.
3.  Avoid duplicate state management.
4.  Keep citizen, worker, district-admin, and city-admin workflows
    separated by role.
5.  Keep issue lifecycle states consistent across mobile and web
    applications.
6.  Use the issue's actual geographic coordinates.
7.  Keep AI processing separate from the main backend business logic.
8.  Treat notifications as event-driven.
9.  Keep database persistence centralized through the backend.
10. Do not hardcode issue locations, pincodes, priorities, or
    categories.
11. Use the existing API/data models whenever possible.
12. Do not introduce duplicate functionality when an equivalent
    implementation already exists.

------------------------------------------------------------------------

## 16. Abbreviations

  Abbreviation   Meaning
  -------------- -----------------------------------
  AI             Artificial Intelligence
  NLP            Natural Language Processing
  SLA            Service Level Agreement
  GPS            Global Positioning System
  CNN            Convolutional Neural Network
  API            Application Programming Interface
  FCM            Firebase Cloud Messaging

------------------------------------------------------------------------

## 17. AI Agent Implementation Context

When an AI coding agent works on this project, it should treat this
document as the **functional system specification**.

Before implementing a feature, determine where that feature belongs in
the flow.

For example:

``` text
Feature: Citizen reports issue
→ Civilian Mobile App Flow

Feature: AI predicts priority
→ AI Processing Flow

Feature: Admin assigns worker
→ Government Portal Flow

Feature: Worker updates status
→ Worker Flow + Issue Lifecycle

Feature: Citizen verifies resolution
→ Resolution + Issue Lifecycle

Feature: Push notification
→ Notification Flow

Feature: Issue displayed on map
→ Issue Location + Map Visualization
```

The agent should preserve the relationships between these flows and
avoid implementing individual features in isolation.
