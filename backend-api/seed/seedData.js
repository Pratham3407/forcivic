const path = require("path");
const dotenv = require("dotenv");
const connectDB = require("../config/db");
const Admin = require("../models/Admin");
const Worker = require("../models/Worker");
const Issue = require("../models/Issue");
const Setting = require("../models/Setting");
const { ESCALATION } = require("../../shared/constants");

const seedIssues = [
  {
    ticketId: "TKT-2026-834001-094",
    category: "Roads & Infrastructure",
    categoryId: "roads_infra",
    title: "Severe Pothole & Caved Asphalt near Main Road Crossing",
    description:
      "Deep caved-in pothole near Albert Ekka Chowk causing severe traffic slowdowns and two-wheeler accidents during monsoon rains.",
    locationName: "Albert Ekka Chowk, Main Road, Ranchi",
    pincode: "834001",
    location: { type: "Point", coordinates: [85.325, 23.37] },
    photoUrl:
      "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80",
    status: "In Progress",
    priorityScore: 4.6,
    isSafetyHazard: true,
    reportedBy: { name: "Rahul Sharma", pincode: "834001" },
    upvotes: 42,
    duplicateReports: 3,
    department: "PWD / Roads",
    assignedWorker: {
      name: "Vikram Singh (Junior Engineer, PWD)",
      contact: "+91 94311 00291",
    },
    officerInCharge: {
      name: "Er. A. K. Verma (District Executive Engineer)",
      contact: "+91 94311 00100",
    },
    slaHoursTotal: 48,
    slaHoursRemaining: 14,
    reportedAt: "2026-08-05T09:30:00.000Z",
    timeline: [
      {
        status: "Reported",
        time: "Aug 5, 09:30 AM",
        note: "Issue reported by Rahul Sharma + 3 nearby citizens.",
      },
      {
        status: "Acknowledged",
        time: "Aug 5, 11:15 AM",
        note: "Acknowledged by Ranchi District Admin Portal.",
      },
      {
        status: "Assigned",
        time: "Aug 5, 02:00 PM",
        note: "Assigned to PWD Ward 12 Road Repair Team.",
      },
      {
        status: "In Progress",
        time: "Aug 6, 08:30 AM",
        note: "Work crew deployed. Cold-mix asphalt patch filling in progress.",
      },
    ],
  },
  {
    ticketId: "TKT-2026-834001-112",
    category: "Public Safety Hazards",
    categoryId: "safety_hazards",
    title: "Exposed High-Voltage Cable & Open Junction Box",
    description:
      "Electric transformer box door is broken and high voltage wires are hanging low near a public school entrance. Immediate hazard to children.",
    locationName: "Near Zilla School, Circular Road, Ranchi",
    pincode: "834001",
    location: { type: "Point", coordinates: [85.331, 23.375] },
    photoUrl:
      "https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&w=800&q=80",
    status: "Assigned",
    priorityScore: 5.0,
    isSafetyHazard: true,
    reportedBy: { name: "Priya Mahato", pincode: "834001" },
    upvotes: 89,
    duplicateReports: 7,
    department: "Electricity Board (JBVNL)",
    assignedWorker: {
      name: "Sanjay Hembrom (Line Inspector)",
      contact: "+91 94311 55410",
    },
    officerInCharge: {
      name: "Er. S. N. Roy (Assistant Electrical Engineer)",
      contact: "+91 94311 55001",
    },
    slaHoursTotal: 6,
    slaHoursRemaining: 2,
    reportedAt: "2026-08-06T01:15:00.000Z",
    timeline: [
      {
        status: "Reported",
        time: "Aug 6, 01:15 PM",
        note: "Critical Safety Hazard flagged. Priority set to 5.0.",
      },
      {
        status: "Acknowledged",
        time: "Aug 6, 01:22 PM",
        note: "Auto-acknowledged due to Critical Safety override.",
      },
      {
        status: "Assigned",
        time: "Aug 6, 01:45 PM",
        note: "Assigned to JBVNL Emergency Line Response Unit.",
      },
    ],
  },
  {
    ticketId: "TKT-2026-831001-045",
    category: "Sanitation & Waste",
    categoryId: "sanitation_waste",
    title: "Overflowing Garbage Bin & Illegal Waste Dump",
    description:
      "Municipal garbage dump bin has overflowed onto the road. Bad odor and health hazard for residents of Sakchi Market area.",
    locationName: "Sakchi Market, Jamshedpur",
    pincode: "831001",
    location: { type: "Point", coordinates: [86.2029, 22.8046] },
    photoUrl:
      "https://images.unsplash.com/photo-1530587191325-3db32d826c18?auto=format&fit=crop&w=800&q=80",
    status: "Resolved",
    priorityScore: 3.4,
    isSafetyHazard: false,
    reportedBy: { name: "Amit Kumar", pincode: "831001" },
    upvotes: 24,
    duplicateReports: 1,
    department: "Sanitation (JNACO)",
    assignedWorker: {
      name: "Rameshwar Oraon (Sanitation Supervisor)",
      contact: "+91 94313 11200",
    },
    officerInCharge: {
      name: "M. K. Singh (Sanitation Officer)",
      contact: "+91 94313 11000",
    },
    slaHoursTotal: 24,
    slaHoursRemaining: 0,
    reportedAt: "2026-08-04T10:00:00.000Z",
    resolutionPhotoUrl:
      "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=800&q=80",
    timeline: [
      { status: "Reported", time: "Aug 4, 10:00 AM", note: "Reported by Amit Kumar." },
      {
        status: "Acknowledged",
        time: "Aug 4, 11:30 AM",
        note: "Acknowledged by Jamshedpur Municipal Corp.",
      },
      {
        status: "Assigned",
        time: "Aug 4, 01:00 PM",
        note: "Assigned to Sakchi Sector Sanitation Crew.",
      },
      {
        status: "In Progress",
        time: "Aug 4, 04:00 PM",
        note: "Compactor vehicle deployed.",
      },
      {
        status: "Resolved",
        time: "Aug 5, 09:00 AM",
        note: "Garbage cleared, bin disinfected.",
      },
      {
        status: "Verified/Closed",
        time: "Aug 5, 02:00 PM",
        note: "Verified by citizen upvoters.",
      },
    ],
  },
];

const seedData = async () => {
  try {
    // Demo dataset: insert each seed issue ONLY if its ticketId is missing.
    // Never deletes or overwrites — real citizen data (e.g. a reporter's own
    // issue) is always preserved, and re-running `npm run seed` is idempotent.
    const existingTickets = await Issue.distinct("ticketId", {
      ticketId: { $in: seedIssues.map((i) => i.ticketId) },
    });
    const missing = seedIssues.filter((i) => !existingTickets.includes(i.ticketId));
    if (missing.length) {
      console.log(`Seeding ${missing.length} missing demo issue(s) into MongoDB...`);
      // Attach denormalized RBAC scope so demo rows participate in the Phase 2
      // multi-state routing/scope model (pincode -> state/city). Zone mapping is
      // out of scope for a static seed; routingStatus stays 'unrouted' until the
      // real geo-routing path assigns a zone.
      const tagged = missing.map((issue) => ({
        ...issue,
        state: "Jharkhand",
        stateCode: "JHARKHAND",
        city: "Ranchi",
        routingStatus: "unrouted",
      }));
      await Issue.insertMany(tagged);
      console.log("Seed completed successfully!");
    } else {
      console.log("All demo issues already present. Skipping issue seed.");
    }

    // NOTE: no default/demo user is seeded, and no default admin/admin123 is
    // created. Every citizen creates a real account via /auth/request-otp +
    // /auth/verify-otp. Admin accounts are provisioned explicitly: the super
    // admin exists only if SEED_SUPER_ADMIN_EMAIL + SEED_SUPER_ADMIN_PASSWORD
    // are set (see .env.example), so an unconfigured install has zero standing
    // credentials.

    if (
      process.env.SEED_SUPER_ADMIN_EMAIL &&
      process.env.SEED_SUPER_ADMIN_PASSWORD &&
      process.env.SEED_SUPER_ADMIN_PASSWORD.length >= 8
    ) {
      const superEmail = String(process.env.SEED_SUPER_ADMIN_EMAIL).toLowerCase().trim();
      const superStateCode = String(process.env.SEED_SUPER_ADMIN_STATE || "JHARKHAND").toUpperCase().trim();
      const existingSuper = await Admin.findOne({ email: superEmail });
      if (!existingSuper) {
        await Admin.create({
          adminId: `ADM-SUPER-${superStateCode}`,
          name: "State Super Admin",
          email: superEmail,
          password: process.env.SEED_SUPER_ADMIN_PASSWORD,
          role: "super_admin",
          department: "State Administration",
          stateCode: superStateCode,
        });
        console.log(`Seeded super admin for ${superStateCode} (${superEmail}).`);
      } else {
        console.log("Super admin already present. Skipping.");
      }
    } else {
      console.log(
        "SEED_SUPER_ADMIN_EMAIL/SEED_SUPER_ADMIN_PASSWORD not configured — no admin account will be created. " +
          "Set them in .env to provision the state super admin (default demo creds admin@forlok.gov.in/admin123 have been removed)."
      );
    }

    // Upsert runtime escalation defaults (Setting-backed so admins can tune
    // them without code changes; consumers fall back to shared constants).
    await Setting.findOneAndUpdate(
      { key: "escalation.defaults" },
      { $set: { value: ESCALATION, description: "Server-side escalation thresholds (cron/slaChecker + issueController)." } },
      { upsert: true, setDefaultsOnInsert: true }
    );
    console.log("Escalation defaults setting guaranteed present.");
  } catch (err) {
    console.error("Error seeding data:", err.message);
  }
};

module.exports = seedData;

// Allow `npm run seed` to run standalone (connect + seed + exit)
if (require.main === module) {
  dotenv.config({ path: path.join(__dirname, "..", ".env") });

  const run = async () => {
    await connectDB();
    await seedData();
    process.exit(0);
  };
  run().catch((err) => {
    console.error("Seed failed:", err.message);
    process.exit(1);
  });
}
