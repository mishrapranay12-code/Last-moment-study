import React, { useState, useRef, useEffect } from "react";

// ---------------------------------------------------------------------------
// FIREBASE SETUP — paste your own project config below to make uploads real
// ---------------------------------------------------------------------------
// 1. Go to https://console.firebase.google.com → Add project (free "Spark" plan,
//    no credit card needed).
// 2. In your project: Build → Firestore Database → Create database (start in
//    test mode for now, tighten rules before going fully public).
// 3. Build → Storage → Get started (same test-mode approach).
// 4. Project settings (gear icon) → General → "Your apps" → Web app (</>) →
//    copy the firebaseConfig object it gives you and paste it below.
// 5. In your own project folder: npm install firebase
//
// Firebase is loaded lazily (dynamic import), only when a real config is
// present AND an upload/fetch actually happens. This means the file works
// everywhere out of the box — including previews where the "firebase"
// package isn't installed — and never throws a "module not supported" error.
// Until you paste real values here, the app stays in local-only demo mode.
const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
};

const FIREBASE_ENABLED = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let _firebasePromise = null;
function getFirebase() {
  if (!FIREBASE_ENABLED) return Promise.resolve(null);
  if (!_firebasePromise) {
    _firebasePromise = Promise.all([
      import("firebase/app"),
      import("firebase/firestore"),
      import("firebase/storage"),
      import("firebase/auth"),
      import("firebase/functions"),
    ]).then(([appMod, fsMod, storeMod, authMod, fnMod]) => {
      const app = appMod.initializeApp(firebaseConfig);
      return {
        db: fsMod.getFirestore(app),
        storage: storeMod.getStorage(app),
        collection: fsMod.collection,
        addDoc: fsMod.addDoc,
        getDocs: fsMod.getDocs,
        query: fsMod.query,
        where: fsMod.where,
        orderBy: fsMod.orderBy,
        serverTimestamp: fsMod.serverTimestamp,
        doc: fsMod.doc,
        setDoc: fsMod.setDoc,
        storageRef: storeMod.ref,
        uploadBytes: storeMod.uploadBytes,
        getDownloadURL: storeMod.getDownloadURL,
        // Auth
        auth: authMod.getAuth(app),
        GoogleAuthProvider: authMod.GoogleAuthProvider,
        signInWithPopup: authMod.signInWithPopup,
        createUserWithEmailAndPassword: authMod.createUserWithEmailAndPassword,
        signInWithEmailAndPassword: authMod.signInWithEmailAndPassword,
        signOut: authMod.signOut,
        onAuthStateChanged: authMod.onAuthStateChanged,
        RecaptchaVerifier: authMod.RecaptchaVerifier,
        signInWithPhoneNumber: authMod.signInWithPhoneNumber,
        // Cloud Functions (Razorpay backend)
        functions: fnMod.getFunctions(app),
        httpsCallable: fnMod.httpsCallable,
      };
    }).catch((e) => {
      _firebasePromise = null; // allow retry on next call
      throw e;
    });
  }
  return _firebasePromise;
}

/* Suggested Firestore rules (Firebase console → Firestore → Rules).
   - notes: public notes readable by everyone; private notes readable only by
     their owner. Once a note is public it can never be flipped back to
     private (no update allowed on visibility at all — uploads are immutable).
   - purchases: a simple "buy intent" log (see PURCHASE HISTORY note below) —
     each user can only read/write their own records.

   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /notes/{noteId} {
         allow read: if resource.data.visibility == "public"
                     || (request.auth != null && request.auth.uid == resource.data.uploaderId);
         allow create: if request.auth != null
                       && request.resource.data.subject is string
                       && request.resource.data.uniId is string
                       && request.resource.data.uploaderId == request.auth.uid
                       && request.resource.data.visibility in ["public", "private"];
         allow update, delete: if false;
       }
       match /purchases/{purchaseId} {
         allow read, create: if request.auth != null
                              && request.resource.data.buyerId == request.auth.uid;
         allow update, delete: if false;
       }
       match /users/{userId} {
         allow read: if request.auth != null && request.auth.uid == userId;
         allow write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }

   Suggested Storage rules (Firebase console → Storage → Rules) — cap file size
   at 20MB and require a PDF content type:

   rules_version = '2';
   service firebase.storage {
     match /b/{bucket}/o {
       match /notes/{allPaths=**} {
         allow read: if true;
         allow write: if request.auth != null
                      && request.resource.size < 20 * 1024 * 1024
                      && request.resource.contentType == 'application/pdf';
       }
     }
   }

   IMPORTANT — Auth setup in Firebase console:
   - Authentication → Sign-in method → enable "Google" and "Email/Password".
   - For Phone (OTP) sign-in: enable "Phone" too. Phone OTP uses Google's own
     SMS infrastructure via Firebase, but real SMS delivery requires the
     "Blaze" (pay-as-you-go) plan — the Spark free plan only allows a handful
     of test phone numbers you register yourself in the console. Google/Email
     login work fully on the free Spark plan.

   HONESTY NOTE — "Purchase history": there is no real payment gateway wired
   up (Paid Notes still just opens a Telegram chat to arrange payment
   manually). What this file logs as "purchase history" is really a
   *buy-intent log* — a record of which items a signed-in user clicked
   "Message to Buy" on, not a confirmed/paid transaction. Label it honestly
   in your own UI, or integrate Razorpay/Stripe later for real payments.
*/


// ---------------------------------------------------------------------------
// MOCK DATA — replace with real DB / API calls in production
// ---------------------------------------------------------------------------

const UNIVERSITIES = [
  { id: "rgpv", name: "RGPV Bhopal", full: "Rajiv Gandhi Proudyogiki Vishwavidyalaya", city: "Bhopal, Madhya Pradesh", estd: 1998, type: "Govt", branches: ["CSE", "IT", "Mechanical", "Civil", "Electrical"], pyqSource: "https://www.rgpvonline.com/" },
  { id: "aktu", name: "AKTU Lucknow", full: "Dr. A.P.J. Abdul Kalam Technical University", city: "Lucknow, Uttar Pradesh", estd: 2000, type: "Govt", branches: ["CSE", "IT", "ECE", "Mechanical"], pyqSource: "https://aktu.ac.in/old-question-paper.html" },
  { id: "amity", name: "Amity University", full: "Amity University Noida", city: "Noida, Uttar Pradesh", estd: 2005, type: "Private", branches: ["CSE", "IT", "Biotech", "Mechanical"], pyqSource: "https://www.google.com/search?q=Amity+University+previous+year+question+papers+pdf" },
  { id: "cu", name: "Chandigarh University", full: "Chandigarh University", city: "Mohali, Punjab", estd: 2012, type: "Private", branches: ["CSE", "AIML", "ECE", "Civil"], pyqSource: "https://www.google.com/search?q=Chandigarh+University+previous+year+question+papers+pdf" },
];

const TYPE_COLOR = { Govt: "var(--blue)", Private: "var(--amber)", Deemed: "var(--violet)" };

const IIT_GROUP = [
  { id: "iitb", name: "IIT Bombay", full: "Indian Institute of Technology Bombay", city: "Mumbai, Maharashtra", estd: 1958, type: "Govt", nirf: 3, branches: ["CSE", "Mechanical", "Electrical", "Civil"], pyqSource: "https://www.google.com/search?q=IIT+Bombay+previous+year+question+papers+pdf" },
  { id: "iitd", name: "IIT Delhi", full: "Indian Institute of Technology Delhi", city: "New Delhi", estd: 1961, type: "Govt", nirf: 2, branches: ["CSE", "ECE", "Chemical", "Textile"], pyqSource: "https://www.google.com/search?q=IIT+Delhi+previous+year+question+papers+pdf" },
  { id: "iitm", name: "IIT Madras", full: "Indian Institute of Technology Madras", city: "Chennai, Tamil Nadu", estd: 1959, type: "Govt", nirf: 1, branches: ["CSE", "Mechanical", "Aerospace", "Civil"], pyqSource: "https://www.google.com/search?q=IIT+Madras+previous+year+question+papers+pdf" },
  { id: "iitk", name: "IIT Kanpur", full: "Indian Institute of Technology Kanpur", city: "Kanpur, Uttar Pradesh", estd: 1959, type: "Govt", nirf: 4, branches: ["CSE", "Mechanical", "Electrical", "Aerospace"], pyqSource: "https://www.google.com/search?q=IIT+Kanpur+previous+year+question+papers+pdf" },
  { id: "iitkgp", name: "IIT Kharagpur", full: "Indian Institute of Technology Kharagpur", city: "Kharagpur, West Bengal", estd: 1951, type: "Govt", nirf: 6, branches: ["CSE", "Mechanical", "Civil", "Mining"], pyqSource: "https://www.google.com/search?q=IIT+Kharagpur+previous+year+question+papers+pdf" },
  { id: "iitr", name: "IIT Roorkee", full: "Indian Institute of Technology Roorkee", city: "Roorkee, Uttarakhand", estd: 1847, type: "Govt", nirf: 7, branches: ["CSE", "Civil", "Electrical", "Mechanical"], pyqSource: "https://www.google.com/search?q=IIT+Roorkee+previous+year+question+papers+pdf" },
  { id: "iitg", name: "IIT Guwahati", full: "Indian Institute of Technology Guwahati", city: "Guwahati, Assam", estd: 1994, type: "Govt", nirf: 8, branches: ["CSE", "ECE", "Mechanical", "Civil"], pyqSource: "https://www.google.com/search?q=IIT+Guwahati+previous+year+question+papers+pdf" },
  { id: "iith", name: "IIT Hyderabad", full: "Indian Institute of Technology Hyderabad", city: "Hyderabad, Telangana", estd: 2008, type: "Govt", nirf: 9, branches: ["CSE", "ECE", "Mechanical", "Civil"], pyqSource: "https://www.google.com/search?q=IIT+Hyderabad+previous+year+question+papers+pdf" },
  { id: "iitbhu", name: "IIT (BHU) Varanasi", full: "Indian Institute of Technology (BHU) Varanasi", city: "Varanasi, Uttar Pradesh", estd: 1919, type: "Govt", nirf: 12, branches: ["CSE", "Electrical", "Mechanical", "Metallurgy"], pyqSource: "https://www.google.com/search?q=IIT+BHU+previous+year+question+papers+pdf" },
];

const IIT_IDS = IIT_GROUP.map((u) => u.id);
const IIT_TILE = {
  id: "iit-group",
  name: "IIT (All Campuses)",
  full: "Indian Institutes of Technology",
  city: "Multiple Cities, India",
  type: "Govt",
  isGroup: true,
  memberCount: IIT_IDS.length,
  branches: [],
};

const ALL_COLLEGES = [...UNIVERSITIES, ...IIT_GROUP];

const YEARS_DATA = [
  {
    year: 1,
    label: "1st Year",
    semesters: [
      { sem: 1, label: "Semester 1", subjects: ["Engineering Chemistry", "Mathematics-I", "English for Communication", "Basic Electrical & Electronics Engineering", "Engineering Graphics", "Manufacturing Practices"] },
      { sem: 2, label: "Semester 2", subjects: ["Engineering Physics", "Mathematics-II", "Basic Mechanical Engineering", "Basic Civil Engineering & Mechanics", "Basic Computer Engineering", "Language Lab & Seminars"] },
    ],
  },
  {
    year: 2,
    label: "2nd Year",
    semesters: [
      { sem: 3, label: "Semester 3", subjects: ["Data Structures & Algorithms", "Digital Logic Design", "Discrete Mathematics"] },
      { sem: 4, label: "Semester 4", subjects: ["Object Oriented Programming", "Computer Organization", "Electronic Devices & Circuits"] },
    ],
  },
  {
    year: 3,
    label: "3rd Year",
    semesters: [
      { sem: 5, label: "Semester 5", subjects: ["Operating Systems", "Design & Analysis of Algorithms", "Theory of Computation"] },
      { sem: 6, label: "Semester 6", subjects: ["Database Management Systems", "Computer Networks", "Software Engineering"] },
    ],
  },
  {
    year: 4,
    label: "4th Year",
    semesters: [
      { sem: 7, label: "Semester 7", subjects: ["Machine Learning", "Compiler Design", "Major Project"] },
      { sem: 8, label: "Semester 8", subjects: ["Cloud Computing", "Cyber Security", "Open Elective"] },
    ],
  },
];

function getSemester(year, sem) {
  const y = YEARS_DATA.find((y) => y.year === year);
  return y.semesters.find((s) => s.sem === sem) || y.semesters[0];
}

const EXAM_YEARS = [2024, 2023, 2022, 2021, 2020];

const UNIT_TOPICS = {
  "Engineering Chemistry": ["Water — Analysis & Treatment", "Boiler Problems & Softening Methods", "Lubricants & Lubrication", "Polymers & Polymerization", "Phase Equilibrium, Corrosion & Spectroscopy"],
  "Mathematics-I": ["Calculus & Mean Value Theorems", "Definite Integrals, Beta & Gamma Functions", "Sequences & Series", "Vector Spaces", "Matrices & Eigenvalues"],
  "English for Communication": ["Common Errors in Writing", "Vocabulary & Comprehension", "Communication Fundamentals", "Writing & Report Skills", "Business Correspondence"],
  "Basic Electrical & Electronics Engineering": ["D.C. Circuits", "1-Phase & 3-Phase A.C. Circuits", "Magnetic Circuits & Transformers", "Electrical Machines", "Basic Electronics & Logic Gates"],
  "Engineering Graphics": ["Orthographic Projections", "Projection of Solids", "Sections of Solids", "Isometric Projections", "Computer-Aided Drafting"],
  "Manufacturing Practices": ["Manufacturing Methods Overview", "Machine Shop & Fitting", "Carpentry & Electrical Shop", "Welding & Casting", "Smithy & Plastic Moulding"],
  "Engineering Physics": ["Quantum Mechanics & Schrödinger Equation", "Wave Optics", "Introduction to Solids", "Lasers & Fiber Optics", "Electrostatics & Maxwell's Equations"],
  "Mathematics-II": ["Ordinary Differential Equations I", "Ordinary Differential Equations II", "Partial Differential Equations", "Functions of Complex Variables", "Vector Calculus"],
  "Basic Mechanical Engineering": ["Engineering Materials", "Measurement & Production Engineering", "Fluids", "Thermodynamics & Steam Engineering", "Reciprocating Machines"],
  "Basic Civil Engineering & Mechanics": ["Building Materials & Construction", "Surveying & Positioning", "Mapping & Sensing", "Forces & Equilibrium", "Centre of Gravity & Moment of Inertia"],
  "Basic Computer Engineering": ["Computer Fundamentals & Operating Systems", "Algorithms & Programming (C++ Basics)", "OOP Concepts & Data Structures", "Computer Networking & Security", "DBMS & Cloud Computing"],
  "Language Lab & Seminars": ["General / Not Unit-based"],
  "Data Structures & Algorithms": ["Arrays & Linked Lists", "Stacks & Queues", "Trees & Binary Search Trees", "Graphs & Traversals", "Sorting & Searching"],
  "Digital Logic Design": ["Number Systems & Boolean Algebra", "Combinational Circuits", "Sequential Circuits", "Counters & Registers", "Memory & Programmable Logic"],
  "Discrete Mathematics": ["Set Theory & Relations", "Propositional Logic", "Combinatorics", "Graph Theory", "Group Theory & Algebraic Structures"],
  "Object Oriented Programming": ["Classes & Objects", "Inheritance & Polymorphism", "Abstraction & Encapsulation", "Exception Handling", "Templates / Generics & File I/O"],
  "Computer Organization": ["Basic Computer Architecture", "Instruction Set & Addressing Modes", "CPU Control Unit Design", "Memory Organization", "I/O Organization & Pipelining"],
  "Electronic Devices & Circuits": ["Semiconductor Diodes", "Bipolar Junction Transistors", "Field Effect Transistors", "Amplifiers & Feedback", "Oscillators"],
  "Operating Systems": ["Process Management", "CPU Scheduling", "Process Synchronization & Deadlocks", "Memory Management & Paging", "File Systems & I/O Management"],
  "Design & Analysis of Algorithms": ["Asymptotic Analysis & Recurrences", "Divide & Conquer", "Greedy Algorithms", "Dynamic Programming", "NP-Completeness"],
  "Theory of Computation": ["Finite Automata & Regular Languages", "Context-Free Grammars & PDA", "Turing Machines", "Decidability", "Computational Complexity"],
  "Database Management Systems": ["ER Model & Relational Model", "SQL & Relational Algebra", "Normalization", "Transactions & Concurrency Control", "Indexing & File Organization"],
  "Computer Networks": ["Network Models (OSI/TCP-IP)", "Data Link Layer", "Network Layer & Routing", "Transport Layer", "Application Layer Protocols"],
  "Software Engineering": ["SDLC Models", "Requirements Engineering", "Software Design & Architecture", "Testing Strategies", "Project Management & Agile"],
  "Machine Learning": ["Introduction & Linear Regression", "Classification Algorithms", "Neural Networks Basics", "Unsupervised Learning & Clustering", "Model Evaluation & Ensemble Methods"],
  "Compiler Design": ["Lexical Analysis", "Syntax Analysis & Parsing", "Semantic Analysis", "Intermediate Code Generation", "Code Optimization & Generation"],
  "Major Project": ["General / Not Unit-based"],
  "Cloud Computing": ["Cloud Fundamentals & Models", "Virtualization", "Cloud Service Models (IaaS/PaaS/SaaS)", "Cloud Security", "Containers & Orchestration"],
  "Cyber Security": ["Security Fundamentals & Cryptography", "Network Security", "Web & Application Security", "Malware & Threats", "Security Policies & Ethical Hacking"],
  "Open Elective": ["General / Not Unit-based"],
};

// Real RGPV B.Tech 1st Year syllabus, extracted from the official RGPV scheme document
// (New Scheme as per AICTE Flexible Curricula, w.e.f. July 2022). Only Semesters I & II
// are covered by the source document. Group A branches (CS, IT, EE, etc.) take Chemistry
// in Sem 1 & Physics in Sem 2; Group B branches (AD, CE, EC, ME, etc.) take it the other
// way round — noted in the caption.
const RGPV_SYLLABUS = [
  {
    semester: 1,
    subjects: [
      { code: "BT101", name: "Engineering Chemistry", scheme: "3L-0T-2P", credits: 4 },
      { code: "BT102", name: "Mathematics-I", scheme: "3L-1T-0P", credits: 4 },
      { code: "BT103", name: "English for Communication", scheme: "3L-0T-2P", credits: 4 },
      { code: "BT104", name: "Basic Electrical & Electronics Engineering", scheme: "2L-0T-2P", credits: 3 },
      { code: "BT105", name: "Engineering Graphics", scheme: "2L-0T-2P", credits: 3 },
      { code: "BT106", name: "Manufacturing Practices", scheme: "0L-0T-2P", credits: 1 },
      { code: "BT107", name: "Internship-I (60 Hrs, evaluated in Sem III)", scheme: "DLC-1", credits: 0 },
      { code: "BT108", name: "Swachh Bharat Summer Internship / Unnat Bharat Abhiyan", scheme: "DLC-2", credits: 2 },
    ],
  },
  {
    semester: 2,
    subjects: [
      { code: "BT201", name: "Engineering Physics", scheme: "2L-1T-2P", credits: 4 },
      { code: "BT202", name: "Mathematics-II", scheme: "3L-1T-0P", credits: 4 },
      { code: "BT203", name: "Basic Mechanical Engineering", scheme: "3L-0T-2P", credits: 4 },
      { code: "BT204", name: "Basic Civil Engineering & Mechanics", scheme: "3L-0T-2P", credits: 4 },
      { code: "BT205", name: "Basic Computer Engineering", scheme: "3L-0T-2P", credits: 4 },
      { code: "BT206", name: "Language Lab & Seminars", scheme: "0L-0T-2P", credits: 1 },
      { code: "BT107", name: "Internship-I (carried forward, evaluated in Sem III)", scheme: "DLC-1", credits: 0 },
    ],
  },
];

function buildPYQs(year, sem) {
  const semester = getSemester(year, sem);
  return semester.subjects.map((s) => ({
    subject: s,
    semester: semester.sem,
    years: EXAM_YEARS,
  }));
}

function buildNotes(year, sem) {
  const semester = getSemester(year, sem);
  return semester.subjects.map((s, i) => ({
    subject: s,
    chapters: 6 + (i % 5),
    pages: 40 + i * 11,
  }));
}

// Real, verified topic-wise notes sources — checked by web search rather than guessed.
// Subjects not listed here fall back to a live Google search (still real, never a dead link).
const NOTES_SOURCES = {
  "Data Structures & Algorithms": "https://www.geeksforgeeks.org/data-structures/",
  "Object Oriented Programming": "https://www.geeksforgeeks.org/interview-prep/object-oriented-programming-oop-tutorial/",
  "Operating Systems": "https://www.geeksforgeeks.org/operating-systems/operating-systems/",
  "Database Management Systems": "https://www.geeksforgeeks.org/dbms/dbms/",
  "Computer Networks": "https://www.geeksforgeeks.org/computer-networks/computer-network-tutorials/",
  "Software Engineering": "https://www.geeksforgeeks.org/software-engineering/software-engineering/",
  "Compiler Design": "https://www.geeksforgeeks.org/compiler-design/compiler-design-tutorials/",
};

function notesLinkFor(subject) {
  return NOTES_SOURCES[subject] || `https://www.google.com/search?q=${encodeURIComponent(subject + " notes pdf")}`;
}

// Curated paid notes that apply to a subject+topic across EVERY university (not tied to
// one college's uploads). Add a "url" once the PDF is hosted somewhere reachable from the
// live site (Firebase Storage, Google Drive share link, etc.) — this repo can't serve raw
// files itself once deployed, so the placeholder below must be swapped for a real link.
const GLOBAL_NOTES = {
  "Engineering Graphics": [
    {
      topic: "Computer-Aided Drafting",
      title: "Engineering Graphics — CAD Theory (63-page notes)",
      desc: "Editing & drawing commands, transformations, layering, zoom, coordinate entry, UCS, plotting, viewports, 3D modeling, visualization, BIM, dialog boxes — full theory with diagrams.",
      price: "₹49",
      // TODO: replace with a real hosted link (Firebase Storage / Drive share link) before publishing.
      url: "https://t.me/lastmomentstudy",
    },
  ],
};

const TEST_SERIES_LINKS = [
  { name: "GATE Free Test Series", platform: "GeeksforGeeks", subject: "CSE core subjects — full-length & subject-wise", url: "https://www.geeksforgeeks.org/gate/gate-2025-online-test-series-free/" },
  { name: "GATE CSE Test Series", platform: "Testbook", subject: "129 tests — chapter, subject & full tests", url: "https://testbook.com/gate-cs/test-series" },
  { name: "GATE Practice Mock Tests", platform: "NPTEL (Official)", subject: "All GATE branches — registered learners", url: "https://gate.nptel.ac.in/exam.html" },
  { name: "Topic-wise Mock Tests", platform: "PracticePaper.in", subject: "DSA, OS, DBMS, CN & more — topic-wise", url: "https://practicepaper.in/" },
  { name: "GATE CSE Full Mocks", platform: "GO Classes", subject: "17 full-length tests + weekly quizzes", url: "https://www.goclasses.in/s/pages/gate-cse-test-series" },
  { name: "Subject-wise Mock Kit", platform: "Adda247", subject: "CSE, ECE, Mechanical, Civil", url: "https://www.adda247.com/gate-and-ese/mock-tests-kit" },
];

const TABS = [
  { id: "notes", label: "Free Notes", color: "var(--teal)" },
  { id: "paidnotes", label: "Paid Notes", color: "var(--gold)" },
  { id: "testseries", label: "Test Series", color: "var(--violet)" },
  { id: "pyqs", label: "PYQs", color: "var(--amber)" },
  { id: "syllabus", label: "Syllabus", color: "var(--rose)" },
  { id: "about", label: "About", color: "var(--paper-dim)" },
];

const PAID_NOTES = [
  { name: "Topper's Handwritten Notes — Full Semester", desc: "Scanned handwritten notes, all core subjects, exam-ready", price: "₹149" },
  { name: "Last-Minute Revision Bundle", desc: "Formula sheets + crisp short notes for quick revision", price: "₹99" },
  { name: "Solved PYQs with Explanations (5 yrs)", desc: "Step-by-step solved answers, not just question papers", price: "₹199" },
  { name: "Unit-wise Concept Notes (All 4 Years)", desc: "Detailed, unit-wise typed notes with diagrams", price: "₹249" },
];

function getFeatures(uniName) {
  return [
    { icon: "◈", title: "Everything For This College", text: `PYQs, notes, test series and syllabus for ${uniName} — all in one place, no bouncing between other sites.` },
    { icon: "✦", title: "AI Doubt Solver", text: "Stuck on a topic? Ask the assistant and get pointed to exactly what to read, in what order." },
    { icon: "▤", title: "Organized Year-wise", text: "PYQs and notes split by 1st to 4th year, so you only see what's actually on your syllabus." },
    { icon: "✓", title: "Free Test Series", text: "Timed mock papers to check where you stand before the real exam." },
  ];
}

const QUICK_LINKS = ["Suggest a College", "Report an Issue"];

function Logo({ size = 26, idSuffix = "a" }) {
  const gradId = `lms-grad-${idSuffix}`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40">
          <stop stopColor="#F5A623" />
          <stop offset="1" stopColor="#4FD1C5" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="17" stroke={`url(#${gradId})`} strokeWidth="3" />
      <path d="M22 7 L12.5 22.5 H19 L17 33 L29 16.5 H21.5 L22 7 Z" fill={`url(#${gradId})`} />
    </svg>
  );
}

function HallTicket({ uni, onOpen }) {
  return (
    <button onClick={() => onOpen(uni)} className="vg-ticket" aria-label={`Open ${uni.name}`} style={{ "--type-color": TYPE_COLOR[uni.type] }}>
      <div className="vg-ticket-glow" />
      <div className="vg-ticket-head">
        <span className="vg-type-pill">{uni.type}</span>
        <span className="vg-rank">
          {uni.isGroup ? `${uni.memberCount} CAMPUSES` : uni.nirf ? `NIRF #${uni.nirf}` : "STATE UNIV."}
        </span>
      </div>
      <div className="vg-ticket-name">{uni.name}</div>
      <div className="vg-ticket-city">{uni.city}</div>
      <div className="vg-ticket-tear" />
      <div className="vg-ticket-foot">
        <span>ESTD. {uni.isGroup ? "VARIOUS" : uni.estd}</span>
        <span className="vg-ticket-cta">{uni.isGroup ? "CHOOSE CAMPUS →" : "TAP TO OPEN →"}</span>
      </div>
    </button>
  );
}

function YearPills({ selectedYear, setSelectedYear }) {
  return (
    <div className="vg-year-pills">
      {YEARS_DATA.map((y) => (
        <button
          key={y.year}
          className={`vg-year-pill ${selectedYear === y.year ? "vg-year-pill-active" : ""}`}
          onClick={() => setSelectedYear(y.year)}
        >
          {y.label}
        </button>
      ))}
    </div>
  );
}

function SemesterPills({ year, selectedSemester, setSelectedSemester }) {
  const semesters = YEARS_DATA.find((y) => y.year === year).semesters;
  return (
    <div className="vg-sem-pills">
      {semesters.map((s) => (
        <button
          key={s.sem}
          className={`vg-sem-pill ${selectedSemester === s.sem ? "vg-sem-pill-active" : ""}`}
          onClick={() => setSelectedSemester(s.sem)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

function SubjectPage({ uni, year, sem, subject, uploadedNotes, notesLoading, onBack, onOpenUpload, panelRef, onBuyClick, currentUser, onNeedSignIn }) {
  const semLabel = getSemester(year, sem).label;
  const key = `${uni.id}::${subject}`;
  const mine = uploadedNotes[key] || [];
  const pyqHref = `${uni.pyqSource}${uni.pyqSource.includes("google.com") ? "+" + encodeURIComponent(subject) : ""}`;
  const units = UNIT_TOPICS[subject] || [];

  return (
    <div className="vg-section" style={{ padding: "0 24px" }} ref={panelRef}>
      <button className="vg-back" onClick={onBack}>← Back to {uni.name}</button>

      <div className="vg-subject-page-head">
        <div className="vg-eyebrow">{semLabel.toUpperCase()} · {uni.name}</div>
        <div className="vg-subject-detail-title">{subject}</div>
      </div>

      <div className="vg-panel">
        {units.length > 0 && (
          <div className="vg-subject-section">
            <div className="vg-subject-block-title" style={{ "--tab-color": "var(--rose)" }}>Topics / Units</div>
            {notesLoading && <div className="vg-notes-loading">Loading…</div>}
            <div className="vg-topic-blocks">
              {units.map((u, i) => {
                const topicNotes = mine.filter((up) => up.topic && up.topic.toLowerCase() === u.toLowerCase());
                const globalNotes = (GLOBAL_NOTES[subject] || []).filter((g) => g.topic.toLowerCase() === u.toLowerCase());
                const topicSearchHref = `https://www.google.com/search?q=${encodeURIComponent(subject + " " + u + " notes pdf")}`;
                return (
                  <div key={i} className="vg-topic-block">
                    <div className="vg-unit-item">
                      <span className="vg-unit-num">{i + 1}</span> {u}
                    </div>
                    <div className="vg-topic-note-row">
                      <a className="vg-note-card vg-note-link vg-topic-note" href={topicSearchHref} target="_blank" rel="noopener noreferrer">
                        <div className="vg-note-subject">🆓 Free Notes <span className="vg-ext-arrow">↗</span></div>
                        <div className="vg-note-meta">Search source for this topic</div>
                      </a>
                      {globalNotes.map((g, k) => (
                        <a
                          key={`g-${k}`}
                          className="vg-note-card vg-card-gold vg-topic-note"
                          href={g.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (!currentUser) {
                              e.preventDefault();
                              onNeedSignIn && onNeedSignIn();
                              return;
                            }
                            onBuyClick && onBuyClick(`${g.title} (${subject})`);
                          }}
                        >
                          <div className="vg-note-subject">💰 {g.title} <span className="vg-ext-arrow">↗</span></div>
                          <div className="vg-note-meta">{g.desc}</div>
                          <div className="vg-paid-row" style={{ marginTop: 8 }}>
                            <span className="vg-price-tag">{g.price}</span>
                            <span className="vg-mono" style={{ fontSize: 10, color: "var(--paper-dim)" }}>
                              {currentUser ? "Tap to buy" : "🔒 Sign in to buy"}
                            </span>
                          </div>
                        </a>
                      ))}
                      {topicNotes.length > 0 ? (
                        topicNotes.map((up, j) => (
                          <a key={j} className="vg-note-card vg-card-gold vg-topic-note" href={up.url} target="_blank" rel="noopener noreferrer">
                            <div className="vg-note-subject">💰 {up.name} <span className="vg-ext-arrow">↗</span></div>
                            <div className="vg-note-meta">Paid — uploaded by a student</div>
                          </a>
                        ))
                      ) : globalNotes.length === 0 ? (
                        <div className="vg-note-card vg-topic-note vg-topic-note-empty">
                          <div className="vg-note-subject">💰 Paid Notes</div>
                          <div className="vg-note-meta">None uploaded for this topic yet</div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="vg-subject-section">
          <div className="vg-subject-block-title" style={{ "--tab-color": "var(--amber)" }}>PYQs</div>
          <a className="vg-note-card vg-note-link" href={pyqHref} target="_blank" rel="noopener noreferrer">
            <div className="vg-note-subject">{uni.name} — last 5 years <span className="vg-ext-arrow">↗</span></div>
            <div className="vg-note-meta">{EXAM_YEARS.join(", ")}</div>
          </a>
        </div>

        <div className="vg-subject-section">
          <div className="vg-subject-block-title" style={{ "--tab-color": "var(--violet)" }}>Test Series</div>
          <div className="vg-grid-cards">
            {TEST_SERIES_LINKS.slice(0, 3).map((r, i) => (
              <a key={i} className="vg-note-card vg-note-link vg-card-violet" href={r.url} target="_blank" rel="noopener noreferrer">
                <div className="vg-note-subject">{r.name} <span className="vg-ext-arrow">↗</span></div>
                <div className="vg-note-meta">{r.platform}</div>
              </a>
            ))}
          </div>
        </div>

        <div className="vg-subject-section">
          <div className="vg-subject-block-title" style={{ "--tab-color": "var(--gold)" }}>Paid Notes — Curated Packages</div>
          {!currentUser && (
            <p className="vg-caption" style={{ margin: "0 0 12px" }}>Sign in first to purchase — your purchase gets saved to your account.</p>
          )}
          <div className="vg-grid-cards">
            {PAID_NOTES.map((r, i) => (
              <div key={i} className="vg-note-card vg-card-gold">
                <div className="vg-note-subject">{r.name}</div>
                <div className="vg-note-meta">{r.desc}</div>
                <div className="vg-paid-row">
                  <span className="vg-price-tag">{r.price}</span>
                  <a
                    className="vg-buy-btn"
                    href="https://t.me/lastmomentstudy"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (!currentUser) {
                        e.preventDefault();
                        onNeedSignIn && onNeedSignIn();
                        return;
                      }
                      onBuyClick && onBuyClick(`${r.name} (${subject})`);
                    }}
                  >
                    {currentUser ? "Message to Buy" : "🔒 Sign In to Buy"}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="vg-subject-section" style={{ marginBottom: 0 }}>
          <button className="vg-upload-banner-btn" style={{ width: "100%" }} onClick={onOpenUpload}>
            ⇧ Upload Notes for {subject}
          </button>
        </div>
      </div>
    </div>
  );
}

function ResourceTable({ tab, uni, selectedYear, setSelectedYear, selectedSemester, setSelectedSemester, uploadedNotes, notesLoading, onOpenUpload, onBuyClick }) {
  const [syllabusRevealed, setSyllabusRevealed] = useState(false);
  useEffect(() => {
    setSyllabusRevealed(false);
  }, [uni.id]);

  if (tab === "pyqs") {
    const rows = buildPYQs(selectedYear, selectedSemester);
    return (
      <ResourceShell title="Previous Year Question Papers" caption={`Last 5 years (${EXAM_YEARS[EXAM_YEARS.length - 1]}–${EXAM_YEARS[0]}) · "PDF" opens ${uni.name}'s real paper source in a new tab.`}>
        <YearPills selectedYear={selectedYear} setSelectedYear={setSelectedYear} />
        <SemesterPills year={selectedYear} selectedSemester={selectedSemester} setSelectedSemester={setSelectedSemester} />
        <table className="vg-table">
          <thead><tr><th>Subject</th><th>Semester</th><th>Years Available</th><th></th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.subject}</td>
                <td className="vg-mono">Sem {r.semester}</td>
                <td className="vg-mono">{r.years.join(", ")}</td>
                <td>
                  <a
                    className="vg-pill"
                    href={`${uni.pyqSource}${uni.pyqSource.includes("google.com") ? "+" + encodeURIComponent(r.subject) : ""}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    PDF ↗
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ResourceShell>
    );
  }
  if (tab === "notes") {
    const rows = buildNotes(selectedYear, selectedSemester);
    return (
      <ResourceShell
        title="Free Study Notes"
        caption="Opens real notes/tutorials in a new tab. Looking for handwritten or premium notes? Check the Paid Notes tab."
      >
        <YearPills selectedYear={selectedYear} setSelectedYear={setSelectedYear} />
        <SemesterPills year={selectedYear} selectedSemester={selectedSemester} setSelectedSemester={setSelectedSemester} />
        <div className="vg-grid-cards">
          {rows.map((r, i) => (
            <a
              key={i}
              className="vg-note-card vg-note-link"
              href={notesLinkFor(r.subject)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <div className="vg-note-subject">{r.subject} <span className="vg-ext-arrow">↗</span></div>
              <div className="vg-note-meta">{r.chapters} chapters · {r.pages} pages · tap to search</div>
            </a>
          ))}
        </div>
      </ResourceShell>
    );
  }
  if (tab === "paidnotes") {
    const rows = buildNotes(selectedYear, selectedSemester);
    const uploadedRows = rows.filter((r) => (uploadedNotes[`${uni.id}::${r.subject}`] || []).length > 0);
    return (
      <ResourceShell
        title="Paid Notes"
        caption={
          FIREBASE_ENABLED
            ? "Student-uploaded notes, organized subject-wise and saved to the shared database · message on Telegram to buy · payment not yet wired up."
            : "Demo mode (no Firebase configured yet) — uploads only visible in this browser tab. Student-uploaded notes, organized subject-wise · message on Telegram to buy."
        }
        action={<button className="vg-upload-btn" onClick={onOpenUpload}>⇧ Upload Your Notes</button>}
      >
        <YearPills selectedYear={selectedYear} setSelectedYear={setSelectedYear} />
        <SemesterPills year={selectedYear} selectedSemester={selectedSemester} setSelectedSemester={setSelectedSemester} />

        {notesLoading && <div className="vg-notes-loading">Loading saved notes…</div>}

        {uploadedRows.length > 0 && (
          <>
            <div className="vg-syllabus-sem-title" style={{ marginTop: 4 }}>Uploaded for this semester</div>
            <div className="vg-grid-cards" style={{ marginBottom: 22 }}>
              {uploadedRows.map((r) =>
                uploadedNotes[`${uni.id}::${r.subject}`].map((up, j) => (
                  <a key={`${r.subject}-${j}`} className="vg-note-card vg-card-gold" href={up.url} target="_blank" rel="noopener noreferrer">
                    <div className="vg-note-subject">{r.subject} <span className="vg-ext-arrow">↗</span></div>
                    <div className="vg-note-meta">Topic: {up.topic}</div>
                    <div className="vg-note-meta">{up.name}</div>
                    <div className="vg-uploaded-tag">{FIREBASE_ENABLED ? "Student upload" : "Uploaded by you"}</div>
                  </a>
                ))
              )}
            </div>
          </>
        )}

        <div className="vg-syllabus-sem-title">Curated packages</div>
        <div className="vg-grid-cards">
          {PAID_NOTES.map((r, i) => (
            <div key={i} className="vg-note-card vg-card-gold">
              <div className="vg-note-subject">{r.name}</div>
              <div className="vg-note-meta">{r.desc}</div>
              <div className="vg-paid-row">
                <span className="vg-price-tag">{r.price}</span>
                <a className="vg-buy-btn" href="https://t.me/lastmomentstudy" target="_blank" rel="noopener noreferrer">
                  Message to Buy
                </a>
              </div>
            </div>
          ))}
        </div>
      </ResourceShell>
    );
  }
  if (tab === "testseries") {
    return (
      <ResourceShell title="Test Series" caption="Real, free test-series platforms trusted by GATE/placement aspirants — opens in a new tab.">
        <div className="vg-grid-cards">
          {TEST_SERIES_LINKS.map((r, i) => (
            <a key={i} className="vg-note-card vg-note-link vg-card-violet" href={r.url} target="_blank" rel="noopener noreferrer">
              <div className="vg-note-subject">{r.name} <span className="vg-ext-arrow">↗</span></div>
              <div className="vg-note-meta">{r.platform}</div>
              <div className="vg-note-meta">{r.subject}</div>
            </a>
          ))}
        </div>
      </ResourceShell>
    );
  }
  if (tab === "syllabus") {
    const yearData = YEARS_DATA.find((y) => y.year === selectedYear);
    const showRealRGPVDetail = uni.id === "rgpv" && selectedYear === 1;
    const currentSemData = showRealRGPVDetail
      ? RGPV_SYLLABUS.find((s) => s.semester === selectedSemester) || RGPV_SYLLABUS[0]
      : yearData.semesters.find((s) => s.sem === selectedSemester) || yearData.semesters[0];

    function handleYearTap(y) {
      setSelectedYear(y);
      setSyllabusRevealed(true);
    }

    return (
      <ResourceShell
        title={syllabusRevealed ? `Syllabus — ${yearData.label}` : "Syllabus"}
        caption={
          !syllabusRevealed
            ? "Tap a year below to view its syllabus."
            : showRealRGPVDetail
            ? "Extracted from the official RGPV scheme (AICTE Flexible Curricula, w.e.f. July 2022). Group B branches (AD, CE, EC, ME, etc.) take Chemistry & Physics in the opposite semester to Group A — subject list is otherwise identical."
            : "Tap a semester below to see just that semester's subjects."
        }
      >
        <YearPills selectedYear={selectedYear} setSelectedYear={handleYearTap} />

        {!syllabusRevealed ? (
          <div className="vg-notes-loading">↑ Tap a year above to load its syllabus.</div>
        ) : (
          <>
            <SemesterPills year={selectedYear} selectedSemester={selectedSemester} setSelectedSemester={setSelectedSemester} />

            {showRealRGPVDetail ? (
              <div className="vg-syllabus-sem">
                <div className="vg-syllabus-sem-title">Semester {currentSemData.semester}</div>
                <table className="vg-table">
                  <thead><tr><th>Code</th><th>Subject</th><th>Scheme</th><th>Credits</th></tr></thead>
                  <tbody>
                    {currentSemData.subjects.map((s, i) => (
                      <tr key={i}>
                        <td className="vg-mono">{s.code}</td>
                        <td>{s.name}</td>
                        <td className="vg-mono">{s.scheme}</td>
                        <td className="vg-mono">{s.credits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="vg-syllabus-sem">
                <div className="vg-syllabus-sem-title">{currentSemData.label}</div>
                <div className="vg-grid-cards">
                  {currentSemData.subjects.map((s, i) => (
                    <div key={i} className="vg-note-card vg-card-rose">
                      <div className="vg-note-subject">{s}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </ResourceShell>
    );
  }
  return (
    <ResourceShell title={`About ${uni.full}`} caption="">
      <div className="vg-about">
        <div><span className="vg-mono vg-amber">TYPE</span><div>{uni.type}</div></div>
        <div><span className="vg-mono vg-amber">ESTABLISHED</span><div>{uni.estd}</div></div>
        <div><span className="vg-mono vg-amber">{uni.nirf ? "NIRF RANK" : "CATEGORY"}</span><div>{uni.nirf ? `#${uni.nirf}` : "State University"}</div></div>
        <div><span className="vg-mono vg-amber">CITY</span><div>{uni.city}</div></div>
        <div><span className="vg-mono vg-amber">BRANCHES</span><div>{uni.branches.join(", ")}</div></div>
      </div>
    </ResourceShell>
  );
}

function ResourceShell({ title, caption, action, children }) {
  return (
    <div>
      <div className="vg-shell-head">
        <div>
          <h3 className="vg-panel-title">{title}</h3>
          {caption && <p className="vg-caption">{caption}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function AIDrawer({ open, onClose, uni, year, sem, subject }) {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Tell me a topic, subject or exam you're stuck on and I'll point you to what to study first." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape" && open) onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    try {
      const curriculumBlock = YEARS_DATA.map((y) =>
        `${y.label}:\n` + y.semesters.map((s) => `  ${s.label}: ${s.subjects.join(", ")}`).join("\n")
      ).join("\n");

      const collegeListBlock = ALL_COLLEGES.map((c) => `${c.name} (${c.type}, ${c.city})`).join(" | ");

      let contextBlock = "";
      if (uni) {
        contextBlock += `\nThe student is currently browsing: ${uni.name} (${uni.type}, ${uni.city}).`;
      }
      if (uni && year) {
        const semLabel = getSemester(year, sem).label;
        contextBlock += ` They are looking at Year ${year}, ${semLabel}.`;
      }
      if (subject) {
        const units = UNIT_TOPICS[subject] || [];
        contextBlock += ` They currently have the subject "${subject}" open${units.length ? `, whose real unit-wise topics on this site are: ${units.join(", ")}.` : "."}`;
      }

      const systemPrompt = `You are the study assistant inside Last Moment Study, a portal for Indian B.Tech students.

FULL 4-YEAR CURRICULUM ON THIS SITE (use this to correctly tell students which year/semester a subject or topic belongs to):
${curriculumBlock}

COLLEGES LISTED ON THIS SITE: ${collegeListBlock}
${contextBlock}

RESOURCE TYPES AVAILABLE PER SUBJECT ON THIS SITE (direct students to these by name):
- Free Notes: real tutorial/search links, organized topic-wise under each subject.
- Paid Notes: student-uploaded and curated notes, organized topic-wise, bought via the "Message to Buy" flow (requires sign-in).
- Test Series: curated external GATE/placement mock-test platforms.
- PYQs: last 5 years of previous year question papers, sourced per college.
- Syllabus: official year/semester-wise syllabus (most detailed for RGPV).

When a student names a topic, identify which subject and which Year/Semester (from the curriculum above) it falls under, suggest a study order, and tell them exactly which resource type on this site to check next (e.g. "open Free Notes under Operating Systems → Process Synchronization & Deadlocks"). Keep answers focused and practical, using short paragraphs or bullet points. This is a demo assistant, so if asked for an actual file, explain what to look for on the site rather than inventing a download link.`;
      const apiMessages = nextMessages.map((m) => ({ role: m.role, content: m.content }));
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 1000,
          system: systemPrompt,
          messages: apiMessages,
        }),
      });
      const data = await response.json();
      if (data.error) {
        setMessages((cur) => [...cur, { role: "assistant", content: "The assistant hit a snag — please try again in a moment." }]);
        return;
      }
      const textOut = (data.content || [])
        .map((b) => (b.type === "text" ? b.text : ""))
        .filter(Boolean)
        .join("\n");
      setMessages((cur) => [...cur, { role: "assistant", content: textOut || "Sorry, I couldn't find an answer just now — try rephrasing." }]);
    } catch (e) {
      setMessages((cur) => [...cur, { role: "assistant", content: "Something went wrong reaching the assistant. Please try again." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`vg-drawer ${open ? "vg-drawer-open" : ""}`}>
      <div className="vg-drawer-head">
        <div>
          <div className="vg-eyebrow">AI STUDY ASSISTANT</div>
          <div className="vg-drawer-title">Find your topic</div>
        </div>
        <button className="vg-close" onClick={onClose} aria-label="Close assistant">✕</button>
      </div>
      <div className="vg-drawer-body" ref={scrollRef}>
        {messages.map((m, i) => (
          <div key={i} className={`vg-msg ${m.role === "user" ? "vg-msg-user" : "vg-msg-ai"}`}>
            {m.content}
          </div>
        ))}
        {loading && (
          <div className="vg-msg vg-msg-ai vg-thinking">
            thinking<span className="vg-dots"><span></span><span></span><span></span></span>
          </div>
        )}
      </div>
      <div className="vg-drawer-input">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="e.g. What should I study before Operating Systems?"
        />
        <button onClick={send} disabled={loading || !input.trim()}>Ask</button>
      </div>
    </div>
  );
}

function AccountModal({ open, onClose, currentUser, purchaseHistory, onSignOut }) {
  if (!open || !currentUser) return null;

  function formatDate(ts) {
    try {
      const d = ts && ts.toDate ? ts.toDate() : null;
      return d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
    } catch (e) {
      return "";
    }
  }

  return (
    <div className="vg-modal-backdrop" onClick={onClose}>
      <div className="vg-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vg-drawer-head">
          <div>
            <div className="vg-eyebrow">ACCOUNT</div>
            <div className="vg-drawer-title">{currentUser.displayName || currentUser.email || currentUser.phoneNumber || "Your account"}</div>
          </div>
          <button className="vg-close" onClick={onClose} aria-label="Close account panel">✕</button>
        </div>
        <div className="vg-modal-body">
          {currentUser.email && <p className="vg-caption" style={{ margin: 0 }}>{currentUser.email}</p>}

          <div className="vg-field-label" style={{ marginTop: 14 }}>Purchase History</div>
          {purchaseHistory.length === 0 ? (
            <p className="vg-modal-note">
              No purchases yet. Note: this logs when you tap "Message to Buy" — it isn't a confirmed
              payment (there's no payment gateway wired up yet), just a record of your interest.
            </p>
          ) : (
            <ul className="vg-purchase-list">
              {purchaseHistory.map((p, i) => (
                <li key={i} className="vg-purchase-item">
                  <span>{p.itemName}</span>
                  <span className="vg-mono vg-purchase-date">{formatDate(p.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}

          <button className="vg-submit-btn" style={{ background: "transparent", border: "1px solid rgba(237,230,214,0.2)", color: "var(--paper)", marginTop: 18 }} onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

function AuthModal({ open, onClose, onSignedIn }) {
  const [method, setMethod] = useState("google"); // google | email | phone
  const [mode, setMode] = useState("signin"); // signin | signup (for email)
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [confirmResult, setConfirmResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const recaptchaRef = useRef(null);

  if (!open) return null;

  async function withFirebase(fn) {
    if (!FIREBASE_ENABLED) {
      setError("Firebase isn't configured yet — see the FIREBASE SETUP comment near the top of the code.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const fb = await getFirebase();
      await fn(fb);
    } catch (e) {
      setError(e.message ? e.message.replace("Firebase: ", "") : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function signInGoogle() {
    withFirebase(async (fb) => {
      const provider = new fb.GoogleAuthProvider();
      await fb.signInWithPopup(fb.auth, provider);
      onSignedIn();
    });
  }

  function submitEmail() {
    withFirebase(async (fb) => {
      if (mode === "signup") {
        await fb.createUserWithEmailAndPassword(fb.auth, email, password);
      } else {
        await fb.signInWithEmailAndPassword(fb.auth, email, password);
      }
      onSignedIn();
    });
  }

  function sendOtp() {
    withFirebase(async (fb) => {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new fb.RecaptchaVerifier(fb.auth, "vg-recaptcha-container", { size: "invisible" });
      }
      const result = await fb.signInWithPhoneNumber(fb.auth, phone, recaptchaRef.current);
      setConfirmResult(result);
      setOtpSent(true);
    });
  }

  function verifyOtp() {
    withFirebase(async () => {
      await confirmResult.confirm(otp);
      onSignedIn();
    });
  }

  return (
    <div className="vg-modal-backdrop" onClick={onClose}>
      <div className="vg-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vg-drawer-head">
          <div>
            <div className="vg-eyebrow">ACCOUNT</div>
            <div className="vg-drawer-title">Sign in</div>
          </div>
          <button className="vg-close" onClick={onClose} aria-label="Close sign in dialog">✕</button>
        </div>
        <div className="vg-modal-body">
          {!FIREBASE_ENABLED && (
            <p className="vg-modal-note">
              Demo mode: sign-in isn't wired up yet — Firebase isn't configured (see the FIREBASE SETUP
              comment near the top of the code).
            </p>
          )}

          <div className="vg-auth-methods">
            <button className={`vg-auth-tab ${method === "google" ? "vg-auth-tab-active" : ""}`} onClick={() => setMethod("google")}>Google</button>
            <button className={`vg-auth-tab ${method === "email" ? "vg-auth-tab-active" : ""}`} onClick={() => setMethod("email")}>Email</button>
            <button className={`vg-auth-tab ${method === "phone" ? "vg-auth-tab-active" : ""}`} onClick={() => setMethod("phone")}>Phone OTP</button>
          </div>

          {method === "google" && (
            <button className="vg-google-btn" onClick={signInGoogle} disabled={busy}>
              {busy ? "Signing in…" : "Continue with Google"}
            </button>
          )}

          {method === "email" && (
            <>
              <div className="vg-auth-mode-row">
                <button className={`vg-auth-mode ${mode === "signin" ? "vg-auth-mode-active" : ""}`} onClick={() => setMode("signin")}>Sign In</button>
                <button className={`vg-auth-mode ${mode === "signup" ? "vg-auth-mode-active" : ""}`} onClick={() => setMode("signup")}>Sign Up</button>
              </div>
              <label className="vg-field-label">Email</label>
              <input className="vg-select" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              <label className="vg-field-label">Password</label>
              <input className="vg-select" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              <button className="vg-submit-btn" onClick={submitEmail} disabled={busy}>
                {busy ? "Please wait…" : mode === "signup" ? "Create Account" : "Sign In"}
              </button>
            </>
          )}

          {method === "phone" && (
            <>
              <label className="vg-field-label">Phone number (with country code)</label>
              <input className="vg-select" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91XXXXXXXXXX" disabled={otpSent} />
              {!otpSent ? (
                <button className="vg-submit-btn" onClick={sendOtp} disabled={busy}>
                  {busy ? "Sending…" : "Send OTP"}
                </button>
              ) : (
                <>
                  <label className="vg-field-label">Enter OTP</label>
                  <input className="vg-select" type="text" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6-digit code" />
                  <button className="vg-submit-btn" onClick={verifyOtp} disabled={busy}>
                    {busy ? "Verifying…" : "Verify & Sign In"}
                  </button>
                </>
              )}
              <div id="vg-recaptcha-container" />
              <p className="vg-modal-note">
                Real SMS delivery needs Firebase's paid "Blaze" plan — the free plan only supports test
                numbers you register yourself in the Firebase console.
              </p>
            </>
          )}

          {error && <div className="vg-form-error">{error}</div>}
        </div>
      </div>
    </div>
  );
}

function UploadModal({ open, onClose, onUpload, defaultUniId, currentUser, onNeedSignIn }) {
  const [uniId, setUniId] = useState(defaultUniId || ALL_COLLEGES[0].id);
  const [year, setYear] = useState(1);
  const yearData = YEARS_DATA.find((y) => y.year === year);
  const [sem, setSem] = useState(yearData.semesters[0].sem);
  const semData = yearData.semesters.find((s) => s.sem === sem) || yearData.semesters[0];
  const semSubjects = semData.subjects;
  const [subject, setSubject] = useState(semSubjects[0]);
  const [topic, setTopic] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setUniId(defaultUniId || ALL_COLLEGES[0].id);
  }, [open, defaultUniId]);

  useEffect(() => {
    const yd = YEARS_DATA.find((y) => y.year === year);
    setSem(yd.semesters[0].sem);
  }, [year]);

  useEffect(() => {
    const yd = YEARS_DATA.find((y) => y.year === year);
    const sd = yd.semesters.find((s) => s.sem === sem) || yd.semesters[0];
    setSubject(sd.subjects[0]);
  }, [year, sem]);

  if (!open) return null;

  if (FIREBASE_ENABLED && !currentUser) {
    return (
      <div className="vg-modal-backdrop" onClick={onClose}>
        <div className="vg-modal" onClick={(e) => e.stopPropagation()}>
          <div className="vg-drawer-head">
            <div>
              <div className="vg-eyebrow">CONTRIBUTE</div>
              <div className="vg-drawer-title">Sign in to upload</div>
            </div>
            <button className="vg-close" onClick={onClose} aria-label="Close">✕</button>
          </div>
          <div className="vg-modal-body">
            <p className="vg-modal-note">
              Uploads are tied to your account (so you can mark them public or private, and see them
              in your history). Please sign in first.
            </p>
            <button className="vg-submit-btn" onClick={() => { onClose(); onNeedSignIn(); }}>Sign In</button>
          </div>
        </div>
      </div>
    );
  }

  function handleFile(e) {
    const f = e.target.files && e.target.files[0];
    if (f && f.type !== "application/pdf") {
      setError("Please choose a PDF file.");
      setFile(null);
      return;
    }
    setError("");
    setFile(f || null);
  }

  async function submit() {
    if (!file) { setError("Please choose a PDF file first."); return; }
    if (!topic.trim()) { setError("Please type the topic name."); return; }
    setSaving(true);
    setError("");
    try {
      await onUpload({ uniId, year, sem, subject, topic: topic.trim(), visibility, file });
      setFile(null);
      setTopic("");
    } catch (e) {
      setError("Upload failed — please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="vg-modal-backdrop" onClick={onClose}>
      <div className="vg-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vg-drawer-head">
          <div>
            <div className="vg-eyebrow">CONTRIBUTE</div>
            <div className="vg-drawer-title">Upload your notes</div>
          </div>
          <button className="vg-close" onClick={onClose} aria-label="Close upload dialog">✕</button>
        </div>
        <div className="vg-modal-body">
          <label className="vg-field-label">University</label>
          <select className="vg-select" value={uniId} onChange={(e) => setUniId(e.target.value)}>
            {ALL_COLLEGES.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>

          <label className="vg-field-label">Year</label>
          <select className="vg-select" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {YEARS_DATA.map((y) => <option key={y.year} value={y.year}>{y.label}</option>)}
          </select>

          <label className="vg-field-label">Semester</label>
          <select className="vg-select" value={sem} onChange={(e) => setSem(Number(e.target.value))}>
            {yearData.semesters.map((s) => <option key={s.sem} value={s.sem}>{s.label}</option>)}
          </select>

          <label className="vg-field-label">Subject</label>
          <select className="vg-select" value={subject} onChange={(e) => setSubject(e.target.value)}>
            {semSubjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>

          <label className="vg-field-label">Topic Name</label>
          <input
            className="vg-select"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Binary Search Trees, Deadlock Handling..."
          />
          {UNIT_TOPICS[subject] && (
            <div className="vg-topic-suggestions">
              {UNIT_TOPICS[subject].map((t) => (
                <button key={t} type="button" className="vg-topic-chip" onClick={() => setTopic(t)}>{t}</button>
              ))}
            </div>
          )}

          <label className="vg-field-label">Visibility</label>
          <div className="vg-visibility-row">
            <button
              type="button"
              className={`vg-visibility-btn ${visibility === "public" ? "vg-visibility-active" : ""}`}
              onClick={() => setVisibility("public")}
            >
              🌐 Public — anyone can see it
            </button>
            <button
              type="button"
              className={`vg-visibility-btn ${visibility === "private" ? "vg-visibility-active" : ""}`}
              onClick={() => setVisibility("private")}
            >
              🔒 Private — only you can see it
            </button>
          </div>
          <p className="vg-modal-note" style={{ marginTop: 4 }}>
            Choose carefully: once a note is made public it can't be switched back to private later.
          </p>

          <label className="vg-field-label">PDF file</label>
          <label className="vg-file-drop">
            <input type="file" accept="application/pdf" onChange={handleFile} hidden />
            {file ? <span>{file.name}</span> : <span>Click to choose a PDF, or drag one here</span>}
          </label>
          {error && <div className="vg-form-error">{error}</div>}

          <p className="vg-modal-note">
            {FIREBASE_ENABLED
              ? "Uploads save to Firebase — visible to every visitor, not just you."
              : "Demo mode: your file stays in this browser tab only (Firebase not configured yet — see the FIREBASE SETUP comment near the top of the code)."}
          </p>
          <button className="vg-submit-btn" onClick={submit} disabled={saving}>
            {saving ? "Uploading…" : "Add to Paid Notes"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LastMomentStudy() {
  const [selectedUni, setSelectedUni] = useState(null);
  const [activeTab, setActiveTab] = useState("notes");
  const [selectedYear, setSelectedYearRaw] = useState(1);
  const [selectedSemester, setSelectedSemester] = useState(1);
  const [aiOpen, setAiOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [showTop, setShowTop] = useState(false);
  const [uploadedNotes, setUploadedNotes] = useState({});
  const [uploadOpen, setUploadOpen] = useState(false);
  const [groupView, setGroupView] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const panelRef = useRef(null);
  const collegeGridRef = useRef(null);
  const [notesLoading, setNotesLoading] = useState(false);
  const [syllabusYear, setSyllabusYearRaw] = useState(1);
  const [syllabusSemester, setSyllabusSemester] = useState(1);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(FIREBASE_ENABLED);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [purchaseHistory, setPurchaseHistory] = useState([]);

  // Keep currentUser in sync with Firebase Auth.
  useEffect(() => {
    if (!FIREBASE_ENABLED) { setAuthLoading(false); return; }
    let unsub = () => {};
    getFirebase().then((fb) => {
      unsub = fb.onAuthStateChanged(fb.auth, (user) => {
        setCurrentUser(user);
        setAuthLoading(false);
      });
    }).catch(() => setAuthLoading(false));
    return () => unsub();
  }, []);

  // Load this user's buy-intent "purchase history" whenever they sign in.
  useEffect(() => {
    if (!FIREBASE_ENABLED || !currentUser) { setPurchaseHistory([]); return; }
    let cancelled = false;
    (async () => {
      try {
        const fb = await getFirebase();
        const q = fb.query(
          fb.collection(fb.db, "purchases"),
          fb.where("buyerId", "==", currentUser.uid),
          fb.orderBy("createdAt", "desc")
        );
        const snap = await fb.getDocs(q);
        if (cancelled) return;
        setPurchaseHistory(snap.docs.map((d) => d.data()));
      } catch (e) { /* ignore — history stays empty */ }
    })();
    return () => { cancelled = true; };
  }, [currentUser && currentUser.uid]);

  async function logPurchaseIntent(item) {
    if (!FIREBASE_ENABLED || !currentUser) return;
    try {
      const fb = await getFirebase();
      await fb.addDoc(fb.collection(fb.db, "purchases"), {
        buyerId: currentUser.uid,
        itemName: item,
        createdAt: fb.serverTimestamp(),
      });
      setPurchaseHistory((cur) => [{ itemName: item, createdAt: { toDate: () => new Date() } }, ...cur]);
    } catch (e) { /* non-critical */ }
  }

  async function signOutUser() {
    if (!FIREBASE_ENABLED) return;
    const fb = await getFirebase();
    await fb.signOut(fb.auth);
    setAccountOpen(false);
    fireToast("Signed out.");
  }

  function setSelectedYear(y) {
    setSelectedYearRaw(y);
    setSelectedSemester(YEARS_DATA.find((yd) => yd.year === y).semesters[0].sem);
    setSelectedSubject(null);
  }

  function setSyllabusYear(y) {
    setSyllabusYearRaw(y);
    setSyllabusSemester(YEARS_DATA.find((yd) => yd.year === y).semesters[0].sem);
  }

  function chooseSemester(s) {
    setSelectedSemester(s);
    setSelectedSubject(null);
  }

  function openCollege(uni) {
    setSelectedUni(uni);
    setActiveTab("notes");
    setSelectedSubject(null);
    setSelectedYear(1);
    setSyllabusYearRaw(1);
    setSyllabusSemester(1);
  }

  function handleTileOpen(uni) {
    if (uni.isGroup) {
      setGroupView(uni.id);
    } else {
      openCollege(uni);
    }
  }

  function goBack() {
    if (selectedUni && IIT_IDS.includes(selectedUni.id)) {
      setSelectedUni(null);
      setGroupView("iit-group");
    } else {
      setSelectedUni(null);
      setGroupView(null);
    }
  }

  // Load this college's notes from Firestore: everyone's public ones, plus the
  // signed-in user's own private ones (two queries merged, since Firestore
  // can't do an OR across different fields in one query).
  useEffect(() => {
    if (!FIREBASE_ENABLED || !selectedUni) return;
    let cancelled = false;
    setNotesLoading(true);
    (async () => {
      try {
        const fb = await getFirebase();
        const queries = [
          fb.getDocs(fb.query(
            fb.collection(fb.db, "notes"),
            fb.where("uniId", "==", selectedUni.id),
            fb.where("visibility", "==", "public"),
            fb.orderBy("createdAt", "desc")
          )),
        ];
        if (currentUser) {
          queries.push(fb.getDocs(fb.query(
            fb.collection(fb.db, "notes"),
            fb.where("uniId", "==", selectedUni.id),
            fb.where("uploaderId", "==", currentUser.uid),
            fb.orderBy("createdAt", "desc")
          )));
        }
        const snaps = await Promise.all(queries);
        if (cancelled) return;
        const seen = new Set();
        const grouped = {};
        snaps.forEach((snap) => {
          snap.forEach((doc) => {
            if (seen.has(doc.id)) return;
            seen.add(doc.id);
            const d = doc.data();
            const key = `${d.uniId}::${d.subject}`;
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push({ name: d.name, url: d.url, topic: d.topic, visibility: d.visibility });
          });
        });
        setUploadedNotes((cur) => ({ ...cur, ...grouped }));
      } catch (e) {
        fireToast("Couldn't load saved notes — check Firebase rules.");
      } finally {
        if (!cancelled) setNotesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedUni && selectedUni.id, currentUser && currentUser.uid]);

  async function handleUpload({ uniId, year, sem, subject, topic, visibility, file }) {
    const uni = ALL_COLLEGES.find((u) => u.id === uniId);
    if (!uni) { fireToast("Please choose a valid university."); return; }
    const key = `${uniId}::${subject}`;

    if (FIREBASE_ENABLED) {
      if (!currentUser) { fireToast("Please sign in to upload."); return; }
      try {
        const fb = await getFirebase();
        const path = `notes/${uniId}/${subject}/${Date.now()}_${file.name}`;
        const fileRef = fb.storageRef(fb.storage, path);
        await fb.uploadBytes(fileRef, file);
        const url = await fb.getDownloadURL(fileRef);
        await fb.addDoc(fb.collection(fb.db, "notes"), {
          uniId, year, sem, subject, topic,
          visibility: visibility || "public",
          uploaderId: currentUser.uid,
          name: file.name,
          url,
          createdAt: fb.serverTimestamp(),
        });
        setUploadedNotes((cur) => {
          const list = cur[key] ? [...cur[key]] : [];
          list.push({ name: file.name, url, topic, visibility: visibility || "public" });
          return { ...cur, [key]: list };
        });
      } catch (e) {
        fireToast("Upload failed — check your Firebase config/rules.");
        return;
      }
    } else {
      // Demo fallback: local-only, visible in this browser tab only.
      const url = URL.createObjectURL(file);
      setUploadedNotes((cur) => {
        const list = cur[key] ? [...cur[key]] : [];
        list.push({ name: file.name, url, topic, visibility: visibility || "public" });
        return { ...cur, [key]: list };
      });
    }

    setSelectedUni(uni);
    setSelectedYearRaw(year);
    setSelectedSemester(sem);
    setSelectedSubject(subject);
    setUploadOpen(false);
    fireToast(`Added to ${uni.name} → Paid Notes → ${subject} (${topic})`);
    setTimeout(() => panelRef.current && panelRef.current.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }

  useEffect(() => {
    document.title = "Last Moment Study — RGPV, AKTU & B.Tech Exam Prep";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="g" x1="0" y1="0" x2="40" y2="40"><stop stop-color="#F5A623"/><stop offset="1" stop-color="#4FD1C5"/></linearGradient></defs><rect width="40" height="40" rx="9" fill="#0B1220"/><circle cx="20" cy="20" r="15" stroke="url(#g)" stroke-width="3"/><path d="M22 7 L12.5 22.5 H19 L17 33 L29 16.5 H21.5 L22 7 Z" fill="url(#g)"/></svg>`;
    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }, []);

  useEffect(() => {
    function onScroll() { setShowTop(window.scrollY > 500); }
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function fireToast(label) {
    setToast(`${label} — coming soon!`);
    setTimeout(() => setToast(""), 2200);
  }

  const displayList = [IIT_TILE, ...UNIVERSITIES.filter((u) => !IIT_IDS.includes(u.id))];

  const filteredUniversities = displayList.filter((u) => {
    const matchesSearch =
      !search.trim() ||
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.full.toLowerCase().includes(search.toLowerCase()) ||
      u.city.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === "All" || u.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const iitMembers = IIT_GROUP;

  return (
    <div className="vg-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');

        html, body {
          overflow-y: auto !important;
          overflow-x: hidden !important;
        }

        .vg-root {
          --ink: #060A14;
          --panel: #131E33;
          --panel-2: #182842;
          --grid-line: rgba(237,230,214,0.06);
          --paper: #EDE6D6;
          --paper-dim: #93A0B8;
          --amber: #F5A623;
          --teal: #4FD1C5;
          --violet: #B98CE0;
          --rose: #F17FA0;
          --gold: #E8C468;
          --blue: #5B9CF6;
          font-family: 'IBM Plex Sans', sans-serif;
          background:
            radial-gradient(ellipse 1300px 850px at 15% -8%, rgba(79,209,197,0.12), transparent 60%),
            radial-gradient(ellipse 1100px 800px at 100% 15%, rgba(245,166,35,0.09), transparent 60%),
            radial-gradient(ellipse 1000px 900px at 50% 110%, rgba(185,140,224,0.10), transparent 60%),
            radial-gradient(ellipse 1600px 1200px at 50% 0%, #101a30 0%, var(--ink) 65%),
            var(--ink);
          color: var(--paper);
          min-height: 100vh;
          position: relative;
          overflow-x: hidden;
          padding: 0 0 0 0;
          perspective: 1000px;
        }
        .vg-root::before {
          content: "";
          position: absolute;
          inset: 0;
          box-shadow: inset 0 0 220px 40px rgba(0,0,0,0.65);
          pointer-events: none;
          z-index: 0;
        }
        .vg-floor {
          position: absolute;
          left: 0;
          right: 0;
          top: 0;
          height: 620px;
          overflow: hidden;
          pointer-events: none;
          z-index: 0;
          -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 55%, transparent 100%);
          mask-image: linear-gradient(180deg, #000 0%, #000 55%, transparent 100%);
        }
        .vg-floor::before {
          content: "";
          position: absolute;
          left: -50%;
          right: -50%;
          top: -20%;
          height: 220%;
          background-image:
            linear-gradient(var(--grid-line) 1.5px, transparent 1.5px),
            linear-gradient(90deg, var(--grid-line) 1.5px, transparent 1.5px);
          background-size: 60px 60px;
          transform: rotateX(62deg);
          transform-origin: top center;
        }
        .vg-glow {
          position: absolute;
          width: 560px;
          height: 560px;
          border-radius: 50%;
          filter: blur(130px);
          opacity: 0.24;
          z-index: 0;
          pointer-events: none;
          animation: vg-float 18s ease-in-out infinite;
        }
        .vg-glow-a { background: radial-gradient(circle at 30% 30%, var(--teal), var(--violet) 75%, transparent 100%); top: -180px; left: -140px; }
        .vg-glow-b { background: radial-gradient(circle at 70% 70%, var(--amber), var(--rose) 75%, transparent 100%); top: 420px; right: -180px; animation-delay: -6s; animation-duration: 22s; }
        .vg-glow-c { background: radial-gradient(circle at 50% 50%, var(--violet), var(--teal) 75%, transparent 100%); bottom: -220px; left: 30%; width: 460px; height: 460px; opacity: 0.18; animation-delay: -11s; animation-duration: 20s; }
        @keyframes vg-float {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(40px, 30px) scale(1.06); }
        }

        .vg-watermark {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'Fraunces', serif;
          font-weight: 300;
          font-style: italic;
          font-size: 19vw;
          letter-spacing: 0.06em;
          color: rgba(237,230,214,0.028);
          pointer-events: none;
          user-select: none;
          z-index: 0;
          white-space: nowrap;
          transform: rotate(-8deg);
        }

        .vg-mono { font-family: 'IBM Plex Mono', monospace; }
        .vg-amber { color: var(--amber); }

        .vg-topnav {
          position: sticky;
          top: 0;
          z-index: 45;
          background: rgba(11,18,32,0.82);
          backdrop-filter: blur(10px);
          border-bottom: 1px solid rgba(237,230,214,0.12);
        }
        .vg-topnav-inner {
          max-width: 1100px;
          margin: 0 auto;
          padding: 14px 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
        }
        .vg-topnav-left { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
        .vg-account-btn {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          font-weight: 500;
          background: var(--panel);
          border: 1px solid rgba(237,230,214,0.2);
          color: var(--paper);
          border-radius: 999px;
          padding: 8px 16px;
          cursor: pointer;
          max-width: 160px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          transition: all 0.15s ease;
        }
        .vg-account-btn:hover { border-color: var(--teal); color: var(--teal); }
        .vg-topnav-brand {
          font-family: 'Fraunces', serif;
          font-weight: 600;
          font-style: italic;
          font-size: 17px;
          background: linear-gradient(90deg, var(--amber), var(--teal));
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .vg-topnav-back {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 13.5px;
          font-weight: 600;
          background: linear-gradient(90deg, var(--amber), #ffb84d);
          color: var(--ink);
          border: none;
          border-radius: 999px;
          padding: 10px 20px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
          box-shadow: 0 6px 16px -6px rgba(245,166,35,0.6);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .vg-topnav-back:hover { transform: translateY(-2px) scale(1.02); box-shadow: 0 10px 22px -6px rgba(245,166,35,0.7); }
        .vg-topnav-back-arrow { font-size: 16px; }
        .vg-topnav-detail {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12.5px;
          color: var(--paper-dim);
          border-left: 1px solid rgba(237,230,214,0.18);
          padding-left: 14px;
        }

        .vg-header {
          position: relative;
          z-index: 1;
          padding: 56px 24px 36px;
          max-width: 1100px;
          margin: 0 auto;
          border-bottom: 1px dashed rgba(237,230,214,0.15);
          transition: padding 0.2s ease;
        }
        .vg-header:has(.vg-sub-compact) { padding: 28px 24px; }
        .vg-sub-compact { max-width: 100%; font-size: 14px; margin-top: 4px; }
        .vg-sub-compact b { color: var(--paper); font-weight: 600; }
        .vg-hero-brand {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          font-family: 'Fraunces', serif;
          font-style: italic;
          font-weight: 600;
          font-size: 19px;
          background: linear-gradient(90deg, var(--amber), var(--teal));
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          margin-bottom: 18px;
        }
        .vg-eyebrow {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.16em;
          color: var(--amber);
        }
        .vg-h1 {
          font-family: 'Fraunces', serif;
          font-weight: 600;
          font-size: clamp(34px, 5.4vw, 56px);
          margin: 12px 0 14px;
          line-height: 1.06;
        }
        .vg-h1 .vg-highlight {
          font-style: italic;
          background: linear-gradient(90deg, var(--amber), var(--teal));
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
        .vg-sub {
          color: var(--paper-dim);
          max-width: 580px;
          font-size: 15.5px;
          line-height: 1.65;
        }
        .vg-stat-row {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          margin-top: 22px;
        }
        .vg-stat-chip {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11.5px;
          border: 1px solid rgba(237,230,214,0.18);
          border-radius: 999px;
          padding: 6px 14px;
          color: var(--paper-dim);
        }
        .vg-stat-chip b { color: var(--paper); font-weight: 500; }
        .vg-hero-cta {
          margin-top: 26px;
          background: linear-gradient(90deg, var(--amber), var(--teal));
          color: var(--ink);
          border: none;
          border-radius: 999px;
          padding: 15px 28px;
          font-family: 'IBM Plex Mono', monospace;
          font-weight: 600;
          font-size: 14px;
          cursor: pointer;
          box-shadow: 0 8px 22px -8px rgba(245,166,35,0.55);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .vg-hero-cta:hover { transform: translateY(-2px) scale(1.02); box-shadow: 0 12px 28px -8px rgba(245,166,35,0.65); }

        .vg-section {
          position: relative;
          z-index: 1;
          max-width: 1100px;
          margin: 44px auto 0;
          padding: 0 24px;
        }
        .vg-section-label {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          letter-spacing: 0.1em;
          color: var(--paper-dim);
          margin-bottom: 18px;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .vg-section-label::after {
          content: "";
          flex: 1;
          height: 1px;
          background: rgba(237,230,214,0.12);
        }

        .vg-ticket-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 18px;
          animation: vg-rise 0.5s ease both;
        }
        @keyframes vg-rise {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .vg-ticket {
          text-align: left;
          background: linear-gradient(160deg, var(--panel), var(--panel-2));
          border: 1px solid rgba(237,230,214,0.14);
          border-radius: 10px;
          padding: 18px 18px 14px;
          cursor: pointer;
          color: var(--paper);
          position: relative;
          transition: transform 0.25s ease, border-color 0.18s ease, box-shadow 0.25s ease;
          overflow: hidden;
          box-shadow: 0 1px 0 rgba(255,255,255,0.06) inset, 0 10px 20px -14px rgba(0,0,0,0.6);
          transform-style: preserve-3d;
        }
        .vg-ticket-glow {
          position: absolute;
          inset: -1px;
          border-radius: 10px;
          background: radial-gradient(160px circle at 0% 0%, var(--type-color), transparent 60%);
          opacity: 0;
          transition: opacity 0.25s ease;
          pointer-events: none;
        }
        .vg-ticket:hover .vg-ticket-glow { opacity: 0.18; }
        .vg-ticket:hover {
          transform: perspective(700px) rotateX(4deg) rotateY(-3deg) translateY(-6px) scale(1.015);
          border-color: var(--type-color);
          box-shadow: 0 1px 0 rgba(255,255,255,0.08) inset, 0 24px 34px -16px rgba(0,0,0,0.65), 0 0 0 1px var(--type-color);
        }
        .vg-ticket:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
        .vg-ticket-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 10px;
          letter-spacing: 0.08em;
          color: var(--paper-dim);
          margin-bottom: 10px;
        }
        .vg-type-pill {
          color: var(--type-color);
          border: 1px solid var(--type-color);
          border-radius: 999px;
          padding: 2px 8px;
        }
        .vg-ticket-name {
          font-family: 'Fraunces', serif;
          font-weight: 700;
          font-size: 21px;
          line-height: 1.15;
          background: linear-gradient(100deg, var(--paper) 30%, var(--type-color, var(--teal)) 120%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          transition: filter 0.2s ease;
        }
        .vg-ticket:hover .vg-ticket-name { filter: brightness(1.25); }
        .vg-ticket-city { color: var(--paper-dim); font-size: 13px; margin-top: 4px; }
        .vg-ticket-tear { border-top: 1px dashed rgba(237,230,214,0.25); margin: 14px 0 10px; }
        .vg-ticket-foot {
          display: flex;
          justify-content: space-between;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          color: var(--paper-dim);
        }
        .vg-ticket-cta { color: var(--amber); }

        .vg-back {
          background: var(--panel);
          border: 1px solid rgba(237,230,214,0.16);
          color: var(--paper);
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12.5px;
          cursor: pointer;
          margin-bottom: 18px;
          padding: 8px 16px;
          border-radius: 999px;
          transition: all 0.15s ease;
        }
        .vg-back:hover { border-color: var(--amber); color: var(--amber); transform: translateX(-2px); }
        .vg-detail-head { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 10px; margin-bottom: 22px; }
        .vg-detail-name { font-family: 'Fraunces', serif; font-size: 30px; font-weight: 600; }
        .vg-detail-meta { color: var(--paper-dim); font-size: 13px; font-family: 'IBM Plex Mono', monospace; }

        .vg-tabs {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          background: var(--panel);
          border: 1px solid rgba(237,230,214,0.12);
          border-radius: 16px;
          padding: 8px;
          margin-bottom: 0;
        }
        .vg-tab {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.02em;
          background: color-mix(in srgb, var(--tab-color, var(--teal)) 12%, transparent);
          border: 1.5px solid color-mix(in srgb, var(--tab-color, var(--teal)) 35%, transparent);
          color: var(--tab-color, var(--paper-dim));
          border-radius: 999px;
          padding: 8px 16px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          transform: scale(0.94);
          transition: all 0.18s ease;
        }
        .vg-tab::before {
          content: "";
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--tab-color, var(--teal));
          flex-shrink: 0;
          opacity: 0.6;
        }
        .vg-tab:hover {
          transform: scale(0.98);
          background: color-mix(in srgb, var(--tab-color, var(--teal)) 22%, transparent);
          color: var(--paper);
        }
        .vg-tab-active {
          background: var(--tab-color, var(--amber));
          border-color: var(--tab-color, var(--amber));
          color: var(--ink);
          font-weight: 700;
          font-size: 13px;
          padding: 10px 20px;
          transform: scale(1.06);
          box-shadow: 0 6px 18px -6px var(--tab-color, var(--amber));
        }
        .vg-tab-active::before { background: var(--ink); opacity: 1; }
        .vg-panel {
          background: linear-gradient(165deg, var(--panel-2), var(--panel));
          border: 1px solid rgba(237,230,214,0.14);
          border-radius: 14px;
          padding: 26px;
          margin-top: 16px;
          box-shadow: 0 1px 0 rgba(255,255,255,0.05) inset, 0 20px 40px -24px rgba(0,0,0,0.7);
        }
        .vg-panel-title { font-family: 'Fraunces', serif; font-size: 20px; font-weight: 600; margin: 0 0 4px; }
        .vg-caption { color: var(--paper-dim); font-size: 12px; margin: 0 0 16px; }

        .vg-locked-box {
          margin: 18px 0 4px;
          background: rgba(237,230,214,0.03);
          border: 1px dashed rgba(237,230,214,0.16);
          border-radius: 12px;
          padding: 16px 20px;
        }
        .vg-locked-heading {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.08em;
          color: var(--paper-dim);
          margin-bottom: 10px;
        }
        .vg-locked-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: 8px 16px;
        }
        .vg-locked-item {
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 13px;
          color: var(--paper-dim);
          display: flex;
          align-items: center;
          gap: 9px;
          user-select: none;
        }
        .vg-locked-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--tab-color, var(--teal)); flex-shrink: 0; }

        .vg-step {
          margin-bottom: 30px;
          padding-left: 18px;
          border-left: 2px solid rgba(237,230,214,0.1);
        }
        .vg-step:last-child { margin-bottom: 0; }
        .vg-step-label {
          display: flex;
          align-items: center;
          gap: 10px;
          font-family: 'Fraunces', serif;
          font-weight: 600;
          font-style: italic;
          font-size: 16px;
          color: var(--paper);
          margin-bottom: 14px;
        }
        .vg-step-num {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          background: linear-gradient(135deg, var(--amber), var(--teal));
          color: var(--ink);
          font-family: 'IBM Plex Mono', monospace;
          font-style: normal;
          font-weight: 700;
          font-size: 12.5px;
          flex-shrink: 0;
        }

        .vg-subject-picker { display: flex; gap: 10px; flex-wrap: wrap; }
        .vg-subject-pick {
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 14px;
          font-weight: 500;
          background: var(--panel);
          border: 1.5px solid rgba(237,230,214,0.16);
          color: var(--paper);
          border-radius: 12px;
          padding: 13px 20px;
          cursor: pointer;
          transition: all 0.18s ease;
        }
        .vg-subject-pick:hover {
          border-color: var(--teal);
          transform: translateY(-3px);
          box-shadow: 0 8px 18px -8px var(--teal);
        }
        .vg-subject-pick-active {
          background: linear-gradient(120deg, var(--teal), #7fe3d8);
          color: var(--ink);
          border-color: var(--teal);
          font-weight: 700;
          transform: scale(1.03);
          box-shadow: 0 8px 20px -8px var(--teal);
        }
        .vg-subject-check { font-size: 12px; margin-right: 2px; }

        .vg-subject-detail {
          margin-top: 6px;
          border-top: 1px dashed rgba(237,230,214,0.16);
          padding-top: 20px;
        }
        .vg-subject-detail-head { margin-bottom: 16px; }
        .vg-subject-detail-title { font-family: 'Fraunces', serif; font-size: 22px; font-weight: 600; margin-top: 4px; }
        .vg-subject-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
        .vg-subject-block-title {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11.5px;
          letter-spacing: 0.06em;
          color: var(--tab-color, var(--teal));
          margin-bottom: 8px;
        }

        .vg-subject-page-head { margin: 18px 0 22px; }

        .vg-subject-section { margin-bottom: 28px; }
        .vg-subject-section:last-child { margin-bottom: 0; }

        .vg-unit-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
        .vg-unit-item {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 13.5px;
          color: var(--paper);
          background: var(--panel);
          border-left: 3px solid var(--rose);
          border-radius: 6px;
          padding: 10px 14px;
        }
        .vg-unit-num {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          color: var(--rose);
          flex-shrink: 0;
        }

        .vg-topic-blocks { display: flex; flex-direction: column; gap: 6px; }
        .vg-topic-block {
          background: var(--panel);
          border: 1px solid rgba(237,230,214,0.1);
          border-radius: 10px;
          padding: 12px 14px 14px;
        }
        .vg-topic-block .vg-unit-item {
          background: none;
          border-left: none;
          padding: 0 0 10px;
          font-weight: 600;
          font-size: 14px;
        }
        .vg-topic-note-row {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 10px;
        }
        .vg-topic-note { padding: 12px; }
        .vg-topic-note .vg-note-subject { font-size: 13px; }
        .vg-topic-note-empty { opacity: 0.55; }
        .vg-topic-note-empty .vg-note-meta { font-style: italic; }

        .vg-year-pills { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
        .vg-year-pill {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 13.5px;
          font-weight: 600;
          background: var(--panel);
          border: 1.5px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 12px;
          padding: 12px 20px;
          cursor: pointer;
          transition: all 0.18s ease;
        }
        .vg-year-pill:hover {
          color: var(--paper);
          border-color: var(--teal);
          transform: translateY(-3px);
          box-shadow: 0 8px 18px -8px var(--teal);
        }
        .vg-year-pill-active {
          background: linear-gradient(120deg, var(--teal), #7fe3d8);
          color: var(--ink);
          border-color: var(--teal);
          transform: scale(1.05);
          box-shadow: 0 8px 20px -8px var(--teal);
        }

        .vg-sem-pills { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 4px; }
        .vg-sem-pill {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12.5px;
          font-weight: 500;
          background: transparent;
          border: 1.5px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 999px;
          padding: 9px 18px;
          cursor: pointer;
          transition: all 0.18s ease;
        }
        .vg-sem-pill:hover {
          color: var(--paper);
          border-color: var(--amber);
          transform: translateY(-2px);
        }
        .vg-sem-pill-active {
          background: linear-gradient(120deg, var(--amber), #ffb84d);
          color: var(--ink);
          border-color: var(--amber);
          font-weight: 700;
          transform: scale(1.05);
          box-shadow: 0 6px 16px -6px var(--amber);
        }

        .vg-table { width: 100%; border-collapse: collapse; font-size: 14px; }
        .vg-syllabus-sem { margin-bottom: 26px; }
        .vg-syllabus-sem:last-child { margin-bottom: 0; }
        .vg-syllabus-sem-title {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          letter-spacing: 0.06em;
          color: var(--rose);
          border-left: 3px solid var(--rose);
          padding-left: 10px;
          margin-bottom: 10px;
        }
        .vg-notes-loading {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          color: var(--paper-dim);
          margin-bottom: 16px;
        }
        .vg-table th {
          text-align: left; font-family: 'IBM Plex Mono', monospace; font-size: 11px;
          letter-spacing: 0.06em; color: var(--paper-dim); padding: 8px 10px;
          border-bottom: 1px solid rgba(237,230,214,0.14);
        }
        .vg-table td { padding: 10px; border-bottom: 1px solid rgba(237,230,214,0.07); }
        .vg-pill {
          font-family: 'IBM Plex Mono', monospace; font-size: 10px;
          background: rgba(245,166,35,0.14); color: var(--amber);
          padding: 4px 9px; border-radius: 3px;
          text-decoration: none; display: inline-block; cursor: pointer;
          border: 1px solid transparent; transition: all 0.15s ease;
        }
        .vg-pill:hover { background: rgba(245,166,35,0.24); border-color: var(--amber); }

        .vg-grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
        .vg-note-card {
          background: var(--panel); border: 1px solid rgba(237,230,214,0.1);
          border-left: 3px solid var(--teal); border-radius: 6px; padding: 14px;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .vg-note-card:hover { transform: translateY(-2px); border-left-color: var(--amber); }
        .vg-note-subject { font-weight: 500; font-size: 14px; margin-bottom: 4px; }
        .vg-note-meta { color: var(--paper-dim); font-size: 12px; }
        .vg-note-link { text-decoration: none; color: var(--paper); display: block; }
        .vg-ext-arrow { color: var(--teal); font-size: 12px; }
        .vg-note-uploaded { border-left-color: var(--amber); background: rgba(245,166,35,0.06); }
        .vg-card-violet { border-left-color: var(--violet); }
        .vg-card-violet:hover { border-left-color: var(--violet); box-shadow: 0 4px 14px -6px rgba(185,140,224,0.5); }
        .vg-card-rose { border-left-color: var(--rose); }
        .vg-card-rose:hover { border-left-color: var(--rose); box-shadow: 0 4px 14px -6px rgba(241,127,160,0.5); }
        .vg-card-gold { border-left-color: var(--gold); }
        .vg-card-gold:hover { border-left-color: var(--gold); box-shadow: 0 4px 14px -6px rgba(232,196,104,0.5); }
        .vg-paid-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-top: 12px;
        }
        .vg-price-tag {
          font-family: 'IBM Plex Mono', monospace;
          font-weight: 600;
          font-size: 15px;
          color: var(--gold);
        }
        .vg-buy-btn {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11.5px;
          background: var(--gold);
          color: var(--ink);
          text-decoration: none;
          border-radius: 999px;
          padding: 7px 14px;
          font-weight: 500;
          white-space: nowrap;
          transition: transform 0.15s ease;
        }
        .vg-buy-btn:hover { transform: translateY(-2px); }
        .vg-uploaded-tag {
          font-family: 'IBM Plex Mono', monospace; font-size: 10px; color: var(--amber);
          margin-top: 6px; letter-spacing: 0.04em;
        }

        .vg-shell-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 4px; }
        .vg-upload-btn, .vg-quick-btn-live {
          font-family: 'IBM Plex Mono', monospace; font-size: 12px;
          background: var(--amber); color: var(--ink); border: none;
          border-radius: 999px; padding: 9px 16px; cursor: pointer;
          white-space: nowrap; transition: transform 0.15s ease;
        }
        .vg-upload-btn:hover, .vg-quick-btn-live:hover { transform: translateY(-2px); }

        .vg-modal-backdrop {
          position: fixed; inset: 0; background: rgba(11,18,32,0.72);
          backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center;
          z-index: 70; padding: 20px;
        }
        .vg-modal {
          background: var(--panel); border: 1px solid rgba(237,230,214,0.16);
          border-radius: 12px; width: 420px; max-width: 100%;
          box-shadow: 0 20px 50px rgba(0,0,0,0.5);
        }
        .vg-modal-body { padding: 20px; display: flex; flex-direction: column; gap: 8px; }
        .vg-field-label { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--paper-dim); letter-spacing: 0.06em; margin-top: 8px; }

        .vg-auth-methods { display: flex; gap: 6px; margin-bottom: 14px; }
        .vg-auth-tab {
          flex: 1;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11.5px;
          background: var(--ink);
          border: 1px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 8px;
          padding: 9px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .vg-auth-tab:hover { color: var(--paper); }
        .vg-auth-tab-active { background: var(--teal); color: var(--ink); border-color: var(--teal); font-weight: 600; }

        .vg-google-btn {
          width: 100%;
          background: #fff;
          color: #1f1f1f;
          border: none;
          border-radius: 6px;
          padding: 12px;
          font-family: 'IBM Plex Sans', sans-serif;
          font-weight: 600;
          font-size: 13.5px;
          cursor: pointer;
          margin-top: 4px;
        }
        .vg-google-btn:disabled { opacity: 0.6; cursor: default; }

        .vg-auth-mode-row { display: flex; gap: 6px; margin-bottom: 4px; }
        .vg-auth-mode {
          flex: 1;
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 12.5px;
          background: none;
          border: 1px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 8px;
          padding: 8px;
          cursor: pointer;
        }
        .vg-auth-mode-active { border-color: var(--teal); color: var(--teal); font-weight: 600; }

        .vg-select {
          background: var(--ink); border: 1px solid rgba(237,230,214,0.18);
          border-radius: 6px; color: var(--paper); padding: 10px 12px;
          font-family: 'IBM Plex Sans', sans-serif; font-size: 13.5px;
        }
        .vg-file-drop {
          border: 1.5px dashed rgba(237,230,214,0.25); border-radius: 8px;
          padding: 22px 14px; text-align: center; cursor: pointer;
          color: var(--paper-dim); font-size: 13px; transition: border-color 0.15s ease;
        }
        .vg-file-drop:hover { border-color: var(--teal); color: var(--paper); }
        .vg-form-error { color: #ff8080; font-size: 12px; }
        .vg-topic-suggestions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
        .vg-topic-chip {
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 11px;
          background: var(--ink);
          border: 1px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 999px;
          padding: 5px 11px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .vg-topic-chip:hover { border-color: var(--gold); color: var(--gold); }
        .vg-visibility-row { display: flex; gap: 8px; flex-wrap: wrap; }
        .vg-visibility-btn {
          flex: 1;
          min-width: 140px;
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 12.5px;
          background: var(--ink);
          border: 1.5px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 8px;
          padding: 10px 12px;
          cursor: pointer;
          text-align: left;
          transition: all 0.15s ease;
        }
        .vg-visibility-btn:hover { border-color: var(--teal); color: var(--paper); }
        .vg-visibility-active { border-color: var(--teal); background: rgba(79,209,197,0.1); color: var(--paper); font-weight: 600; }
        .vg-modal-note { color: var(--paper-dim); font-size: 11.5px; line-height: 1.5; margin-top: 4px; }
        .vg-submit-btn {
          background: var(--amber); color: var(--ink); border: none; border-radius: 6px;
          padding: 12px; font-family: 'IBM Plex Mono', monospace; font-weight: 500;
          font-size: 13px; cursor: pointer; margin-top: 6px;
        }
        .vg-submit-btn:disabled { opacity: 0.6; cursor: default; }

        .vg-about { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 18px; font-size: 15px; }
        .vg-about > div > span { display: block; font-size: 10px; margin-bottom: 4px; }

        /* AI banner */
        .vg-ai-banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 24px;
          flex-wrap: wrap;
          background: linear-gradient(120deg, rgba(79,209,197,0.1), rgba(245,166,35,0.08));
          border: 1px solid rgba(79,209,197,0.28);
          border-radius: 14px;
          padding: 26px 28px;
        }
        .vg-ai-banner-title {
          font-family: 'Fraunces', serif;
          font-size: 22px;
          font-weight: 600;
          margin: 8px 0 6px;
        }
        .vg-ai-banner-sub { color: var(--paper-dim); font-size: 13.5px; max-width: 460px; line-height: 1.55; }
        .vg-ai-banner-btn {
          background: linear-gradient(90deg, var(--teal), #7fe3d8);
          color: var(--ink);
          border: none;
          border-radius: 999px;
          padding: 13px 24px;
          font-family: 'IBM Plex Mono', monospace;
          font-weight: 500;
          font-size: 13px;
          cursor: pointer;
          white-space: nowrap;
          transition: transform 0.15s ease;
        }
        .vg-ai-banner-btn:hover { transform: translateY(-2px); }

        .vg-upload-banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 24px;
          flex-wrap: wrap;
          background: linear-gradient(120deg, rgba(245,166,35,0.12), rgba(185,140,224,0.08));
          border: 1px solid rgba(245,166,35,0.3);
          border-radius: 14px;
          padding: 26px 28px;
        }
        .vg-upload-banner-btn {
          background: linear-gradient(90deg, var(--amber), #ffb84d);
          color: var(--ink);
          border: none;
          border-radius: 999px;
          padding: 16px 30px;
          font-family: 'IBM Plex Mono', monospace;
          font-weight: 600;
          font-size: 14.5px;
          cursor: pointer;
          white-space: nowrap;
          box-shadow: 0 8px 20px -8px rgba(245,166,35,0.6);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .vg-upload-banner-btn:hover { transform: translateY(-2px) scale(1.02); box-shadow: 0 12px 26px -8px rgba(245,166,35,0.7); }

        /* Features section */
        .vg-feature-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
        .vg-feature-card {
          background: rgba(24,40,66,0.55);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(237,230,214,0.12);
          border-radius: 10px;
          padding: 20px;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .vg-feature-card:hover { transform: translateY(-3px); border-color: var(--teal); }
        .vg-feature-icon { font-size: 22px; color: var(--amber); margin-bottom: 10px; display: block; }
        .vg-feature-title { font-family: 'Fraunces', serif; font-size: 17px; font-weight: 600; margin-bottom: 6px; }
        .vg-feature-text { color: var(--paper-dim); font-size: 13.5px; line-height: 1.55; }

        /* Quick links / footer */
        .vg-quick-row { display: flex; gap: 12px; flex-wrap: wrap; }
        .vg-quick-btn {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12.5px;
          background: var(--panel);
          border: 1px solid rgba(237,230,214,0.16);
          color: var(--paper);
          border-radius: 999px;
          padding: 10px 18px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .vg-quick-btn:hover { border-color: var(--amber); color: var(--amber); transform: translateY(-2px); }

        .vg-footer {
          position: relative; z-index: 1;
          max-width: 1100px; margin: 60px auto 0; padding: 28px 24px 60px;
          border-top: 1px dashed rgba(237,230,214,0.15);
          display: flex; justify-content: space-between; flex-wrap: wrap; gap: 14px;
          color: var(--paper-dim); font-size: 12.5px;
        }
        .vg-footer b { color: var(--paper); }
        .vg-footer-brand { display: inline-flex; align-items: center; gap: 8px; }

        .vg-signature {
          position: relative; z-index: 1;
          max-width: 1100px; margin: 0 auto; padding: 0 24px 40px;
          display: flex; align-items: center; gap: 16px;
        }
        .vg-signature-line { flex: 1; height: 1px; background: linear-gradient(90deg, transparent, rgba(237,230,214,0.2), transparent); }
        .vg-signature-text {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          letter-spacing: 0.08em;
          color: var(--paper-dim);
          white-space: nowrap;
        }
        .vg-signature-name {
          font-family: 'Fraunces', serif;
          font-style: italic;
          font-weight: 600;
          font-size: 14px;
          letter-spacing: 0.12em;
          background: linear-gradient(90deg, var(--amber), var(--teal));
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }

        .vg-search-row {
          display: flex;
          flex-direction: column;
          gap: 14px;
          margin-bottom: 24px;
        }
        .vg-search-box {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 12px;
          background: var(--panel);
          border: 1.5px solid rgba(237,230,214,0.16);
          border-radius: 12px;
          padding: 16px 20px;
          transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .vg-search-box:focus-within {
          border-color: var(--teal);
          box-shadow: 0 0 0 4px rgba(79,209,197,0.12);
        }
        .vg-search-icon { color: var(--paper-dim); font-size: 22px; }
        .vg-search-box input {
          flex: 1;
          background: none;
          border: none;
          outline: none;
          color: var(--paper);
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 17px;
        }
        .vg-search-box input::placeholder { color: var(--paper-dim); }
        .vg-search-clear {
          background: rgba(237,230,214,0.08);
          border: none; border-radius: 50%;
          width: 26px; height: 26px;
          color: var(--paper-dim);
          cursor: pointer; font-size: 12px;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        }
        .vg-search-clear:hover { background: rgba(245,166,35,0.2); color: var(--amber); }
        .vg-type-filters { display: flex; gap: 8px; flex-wrap: wrap; }
        .vg-type-filter {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12.5px;
          background: var(--panel);
          border: 1px solid rgba(237,230,214,0.16);
          color: var(--paper-dim);
          border-radius: 999px;
          padding: 9px 16px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .vg-type-filter:hover { color: var(--paper); }
        .vg-type-filter-active {
          background: var(--type-color, var(--teal));
          color: var(--ink);
          border-color: var(--type-color, var(--teal));
          font-weight: 500;
        }

        .vg-empty {
          text-align: center;
          padding: 60px 20px;
          border: 1px dashed rgba(237,230,214,0.16);
          border-radius: 10px;
          color: var(--paper-dim);
        }
        .vg-empty-icon { font-size: 30px; color: var(--teal); margin-bottom: 12px; }
        .vg-empty-title { font-family: 'Fraunces', serif; font-size: 17px; color: var(--paper); margin-bottom: 6px; }
        .vg-empty-text { font-size: 13px; }

        .vg-scrolltop {
          position: fixed;
          bottom: 90px;
          right: 24px;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: var(--panel-2);
          border: 1px solid rgba(237,230,214,0.2);
          color: var(--paper);
          cursor: pointer;
          font-size: 15px;
          z-index: 39;
          transition: all 0.2s ease;
        }
        .vg-scrolltop:hover { border-color: var(--teal); color: var(--teal); transform: translateY(-2px); }

        .vg-toast {
          position: fixed; bottom: 90px; right: 24px; z-index: 60;
          background: var(--panel-2); border: 1px solid var(--amber);
          color: var(--paper); font-family: 'IBM Plex Mono', monospace; font-size: 12.5px;
          padding: 10px 16px; border-radius: 8px;
          box-shadow: 0 8px 20px rgba(0,0,0,0.4);
        }
          position: fixed; bottom: 90px; right: 24px; z-index: 60;
          background: var(--panel-2); border: 1px solid var(--amber);
          color: var(--paper); font-family: 'IBM Plex Mono', monospace; font-size: 12.5px;
          padding: 10px 16px; border-radius: 8px;
          box-shadow: 0 8px 20px rgba(0,0,0,0.4);
        }

        .vg-fab {
          position: fixed; bottom: 24px; right: 24px;
          width: 58px; height: 58px;
          display: flex; align-items: center; justify-content: center;
          background: linear-gradient(135deg, var(--amber), var(--teal));
          color: var(--ink); border: none; border-radius: 50%;
          font-size: 24px; cursor: pointer;
          box-shadow: 0 8px 22px rgba(0,0,0,0.4); z-index: 40;
          transition: transform 0.18s ease, box-shadow 0.18s ease;
          animation: vg-fab-pop 3.2s ease-in-out infinite;
        }
        @keyframes vg-fab-pop {
          0%, 100% { transform: scale(1); }
          8% { transform: scale(1.16); }
          16% { transform: scale(0.96); }
          24% { transform: scale(1.05); }
          32% { transform: scale(1); }
        }
        .vg-fab::before {
          content: "";
          position: absolute;
          inset: -6px;
          border-radius: 50%;
          border: 1.5px solid var(--amber);
          opacity: 0.55;
          animation: vg-pulse-ring 2.2s ease-out infinite;
        }
        @keyframes vg-pulse-ring {
          0% { transform: scale(1); opacity: 0.55; }
          100% { transform: scale(1.35); opacity: 0; }
        }
        .vg-fab:hover { animation-play-state: paused; transform: translateY(-3px) scale(1.1); box-shadow: 0 12px 28px rgba(0,0,0,0.5); }

        .vg-drawer {
          position: fixed; top: 0; right: -420px; width: 380px; max-width: 92vw; height: 100vh;
          background: var(--panel); border-left: 1px solid rgba(237,230,214,0.14);
          display: flex; flex-direction: column; transition: right 0.25s ease; z-index: 50;
        }
        .vg-drawer-open { right: 0; }
        .vg-drawer-head { display: flex; justify-content: space-between; align-items: center; padding: 20px; border-bottom: 1px dashed rgba(237,230,214,0.15); }
        .vg-drawer-title { font-family: 'Fraunces', serif; font-size: 18px; font-weight: 600; }
        .vg-close { background: none; border: none; color: var(--paper-dim); cursor: pointer; font-size: 14px; }
        .vg-drawer-body { flex: 1; overflow-y: auto; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; }
        .vg-msg { font-size: 13.5px; line-height: 1.55; padding: 10px 12px; border-radius: 6px; white-space: pre-wrap; }
        .vg-msg-ai { background: var(--panel-2); border-left: 2px solid var(--teal); align-self: flex-start; max-width: 92%; }
        .vg-msg-user { background: rgba(245,166,35,0.12); color: var(--paper); align-self: flex-end; max-width: 85%; }
        .vg-thinking { color: var(--paper-dim); font-family: 'IBM Plex Mono', monospace; font-size: 12px; display: flex; align-items: center; gap: 2px; }
        .vg-dots { display: inline-flex; gap: 3px; margin-left: 4px; }
        .vg-dots span {
          width: 4px; height: 4px; border-radius: 50%;
          background: var(--teal);
          animation: vg-bounce 1.1s ease-in-out infinite;
        }
        .vg-dots span:nth-child(2) { animation-delay: 0.15s; }
        .vg-dots span:nth-child(3) { animation-delay: 0.3s; }
        @keyframes vg-bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
          30% { transform: translateY(-4px); opacity: 1; }
        }
        .vg-drawer-input { display: flex; gap: 8px; padding: 16px 20px; border-top: 1px dashed rgba(237,230,214,0.15); }
        .vg-drawer-input input {
          flex: 1; background: var(--ink); border: 1px solid rgba(237,230,214,0.18);
          border-radius: 4px; color: var(--paper); padding: 10px 12px; font-size: 13px;
          font-family: 'IBM Plex Sans', sans-serif;
        }
        .vg-drawer-input input:focus { outline: 1px solid var(--teal); }
        .vg-drawer-input button {
          background: var(--amber); border: none; border-radius: 4px; padding: 0 16px;
          font-family: 'IBM Plex Mono', monospace; font-size: 12px; cursor: pointer;
        }
        .vg-drawer-input button:disabled { opacity: 0.5; cursor: default; }
      `}</style>

      <nav className="vg-topnav">
        <div className="vg-topnav-inner">
          {selectedUni ? (
            <div className="vg-topnav-left">
              <button className="vg-topnav-back" onClick={goBack}>
                <span className="vg-topnav-back-arrow">←</span>
                {IIT_IDS.includes(selectedUni.id) ? "Back to IIT Campuses" : "Back to All Colleges"}
              </button>
              <span className="vg-topnav-detail">{selectedUni.name}</span>
            </div>
          ) : (
            <span className="vg-topnav-brand"><Logo size={22} idSuffix="nav" /> Last Moment Study</span>
          )}
          <button className="vg-account-btn" onClick={() => (currentUser ? setAccountOpen(true) : setAuthOpen(true))}>
            {authLoading ? "…" : currentUser ? (currentUser.displayName || currentUser.email || currentUser.phoneNumber || "Account") : "Sign In"}
          </button>
        </div>
      </nav>

      <div className="vg-floor" aria-hidden="true" />
      <div className="vg-glow vg-glow-a" aria-hidden="true" />
      <div className="vg-glow vg-glow-b" aria-hidden="true" />
      <div className="vg-glow vg-glow-c" aria-hidden="true" />
      <div className="vg-watermark" aria-hidden="true">MITHRIL</div>

      <header className="vg-header">
        <div className="vg-hero-brand"><Logo size={32} idSuffix="hero" /> <span>Last Moment Study</span></div>
        {selectedUni ? (
          <p className="vg-sub vg-sub-compact">
            Everything for <b>{selectedUni.name}</b> — notes, PYQs, test series and syllabus, organized by year and semester.
          </p>
        ) : (
          <>
            <div className="vg-eyebrow">भारत · INDIA'S B.TECH EXAM PREP GRID</div>
            <h1 className="vg-h1">Your college. Your papers.<br /><span className="vg-highlight">All mapped out.</span></h1>
            <p className="vg-sub">
              RGPV, AKTU, top IITs/NITs and private universities — pick your college, choose your year,
              and let the AI assistant guide you to exactly what to study next.
            </p>
            <div className="vg-stat-row">
              <span className="vg-stat-chip"><b>{displayList.length}</b> colleges listed</span>
              <span className="vg-stat-chip"><b>4</b> years covered</span>
              <span className="vg-stat-chip"><b>AI</b> assisted search</span>
            </div>
            <button
              className="vg-hero-cta"
              onClick={() => collegeGridRef.current && collegeGridRef.current.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              Choose Your College ↓
            </button>
          </>
        )}
      </header>

      {!selectedUni && !groupView && (
        <div className="vg-section" ref={collegeGridRef}>
          <div className="vg-section-label">SELECT YOUR COLLEGE</div>
          <div className="vg-search-row">
            <div className="vg-search-box">
              <span className="vg-search-icon">⌕</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by college, city..."
                aria-label="Search colleges"
              />
              {search && (
                <button className="vg-search-clear" onClick={() => setSearch("")} aria-label="Clear search">✕</button>
              )}
            </div>
            <div className="vg-type-filters">
              {["All", "Govt", "Private", "Deemed"].map((t) => (
                <button
                  key={t}
                  className={`vg-type-filter ${typeFilter === t ? "vg-type-filter-active" : ""}`}
                  onClick={() => setTypeFilter(t)}
                  style={t !== "All" ? { "--type-color": TYPE_COLOR[t] } : undefined}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {filteredUniversities.length > 0 ? (
            <div className="vg-ticket-grid">
              {filteredUniversities.map((u) => (
                <HallTicket key={u.id} uni={u} onOpen={handleTileOpen} />
              ))}
            </div>
          ) : (
            <div className="vg-empty">
              <div className="vg-empty-icon">◌</div>
              <div className="vg-empty-title">No college matches "{search}"</div>
              <div className="vg-empty-text">Try a different name or city, or clear the filter above.</div>
            </div>
          )}
        </div>
      )}

      {!selectedUni && groupView === "iit-group" && (
        <div className="vg-section" ref={collegeGridRef}>
          <button className="vg-back" onClick={() => setGroupView(null)}>← ALL COLLEGES</button>
          <div className="vg-section-label">SELECT YOUR IIT CAMPUS</div>
          <div className="vg-ticket-grid">
            {iitMembers.map((u) => (
              <HallTicket key={u.id} uni={u} onOpen={openCollege} />
            ))}
          </div>
        </div>
      )}

      {selectedUni && selectedSubject && (
        <SubjectPage
          uni={selectedUni}
          year={selectedYear}
          sem={selectedSemester}
          subject={selectedSubject}
          uploadedNotes={uploadedNotes}
          notesLoading={notesLoading}
          onBack={() => setSelectedSubject(null)}
          onOpenUpload={() => setUploadOpen(true)}
          panelRef={panelRef}
          onBuyClick={logPurchaseIntent}
          currentUser={currentUser}
          onNeedSignIn={() => setAuthOpen(true)}
        />
      )}

      {selectedUni && !selectedSubject && (
        <div className="vg-section" ref={panelRef}>
          <button className="vg-back" onClick={goBack}>
            ← {IIT_IDS.includes(selectedUni.id) ? "ALL IIT CAMPUSES" : "ALL COLLEGES"}
          </button>
          <div className="vg-detail-head">
            <div>
              <div className="vg-detail-name">{selectedUni.name}</div>
              <div className="vg-detail-meta">{selectedUni.city} · ESTD. {selectedUni.estd} · {selectedUni.type.toUpperCase()}</div>
            </div>
          </div>

          <div className="vg-locked-box">
            <div className="vg-locked-heading">Everything below includes</div>
            <ul className="vg-locked-list">
              {TABS.map((t) => (
                <li key={t.id} className="vg-locked-item" style={{ "--tab-color": t.color }}>
                  <span className="vg-locked-dot" /> {t.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="vg-upload-banner" style={{ marginBottom: 20 }}>
            <div className="vg-ai-banner-text">
              <div className="vg-eyebrow">⇧ CONTRIBUTE</div>
              <div className="vg-ai-banner-title">Got notes worth sharing?</div>
              <p className="vg-ai-banner-sub">
                Upload your PDF, pick the year, semester, subject and topic — it lands straight
                under that subject's Paid Notes for everyone to find.
              </p>
            </div>
            <button className="vg-upload-banner-btn" onClick={() => setUploadOpen(true)}>⇧ Upload Your Notes</button>
          </div>

          <div className="vg-panel">
            <div className="vg-step">
              <div className="vg-step-label"><span className="vg-step-num">1</span> Choose Year</div>
              <YearPills selectedYear={selectedYear} setSelectedYear={setSelectedYear} />
            </div>
            <div className="vg-step">
              <div className="vg-step-label"><span className="vg-step-num">2</span> Choose Semester</div>
              <SemesterPills year={selectedYear} selectedSemester={selectedSemester} setSelectedSemester={chooseSemester} />
            </div>
            <div className="vg-step">
              <div className="vg-step-label"><span className="vg-step-num">3</span> Choose Subject</div>
              <div className="vg-subject-picker">
                {getSemester(selectedYear, selectedSemester).subjects.map((s) => (
                  <button
                    key={s}
                    className={`vg-subject-pick ${selectedSubject === s ? "vg-subject-pick-active" : ""}`}
                    onClick={() => setSelectedSubject(s)}
                  >
                    {selectedSubject === s && <span className="vg-subject-check">✓</span>} {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="vg-panel" style={{ marginTop: 20 }}>
            <ResourceTable
              tab="syllabus"
              uni={selectedUni}
              selectedYear={syllabusYear}
              setSelectedYear={setSyllabusYear}
              selectedSemester={syllabusSemester}
              setSelectedSemester={setSyllabusSemester}
              uploadedNotes={uploadedNotes}
              notesLoading={notesLoading}
              onOpenUpload={() => setUploadOpen(true)}
            />
          </div>

          <div className="vg-panel" style={{ marginTop: 20 }}>
            <ResourceTable
              tab="about"
              uni={selectedUni}
              selectedYear={selectedYear}
              setSelectedYear={setSelectedYear}
              selectedSemester={selectedSemester}
              setSelectedSemester={chooseSemester}
              uploadedNotes={uploadedNotes}
              notesLoading={notesLoading}
              onOpenUpload={() => setUploadOpen(true)}
            />
          </div>

          <div className="vg-section" style={{ marginTop: 40, padding: 0 }}>
            <div className="vg-section-label">WHY LAST MOMENT STUDY</div>
            <div className="vg-feature-grid">
              {getFeatures(selectedUni.name).map((f, i) => (
                <div key={i} className="vg-feature-card">
                  <span className="vg-feature-icon">{f.icon}</span>
                  <div className="vg-feature-title">{f.title}</div>
                  <div className="vg-feature-text">{f.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="vg-section" style={{ padding: 0 }}>
            <div className="vg-section-label">QUICK LINKS</div>
            <div className="vg-quick-row">
              <button className="vg-quick-btn vg-quick-btn-live" onClick={() => setUploadOpen(true)}>⇧ Upload Your Notes</button>
              <a className="vg-quick-btn vg-quick-btn-live" href="https://t.me/lastmomentstudy" target="_blank" rel="noopener noreferrer">
                ✈ Join Telegram Group
              </a>
              {QUICK_LINKS.map((label, i) => (
                <button key={i} className="vg-quick-btn" onClick={() => fireToast(label)}>{label}</button>
              ))}
            </div>
          </div>

          <div className="vg-section" style={{ padding: 0 }}>
            <div className="vg-ai-banner">
              <div className="vg-ai-banner-text">
                <div className="vg-eyebrow">✦ AI STUDY ASSISTANT</div>
                <div className="vg-ai-banner-title">Don't know where to start? Just ask.</div>
                <p className="vg-ai-banner-sub">
                  Tell it a topic, a subject, or an exam you're stuck on — it'll break it down and point you
                  to the right PYQs, notes, or test series.
                </p>
              </div>
              <button className="vg-ai-banner-btn" onClick={() => setAiOpen(true)}>Ask AI Now →</button>
            </div>
          </div>
        </div>
      )}

      <div className="vg-footer">
        <div className="vg-footer-brand"><Logo size={16} idSuffix="footer" /> <b>Last Moment Study</b> — built for Indian B.Tech students.</div>
        <div>RGPV · AKTU · IITs · NITs · Private Universities</div>
      </div>
      <div className="vg-signature">
        <span className="vg-signature-line" />
        <span className="vg-signature-text">Crafted with <span className="vg-amber">✦</span> by <span className="vg-signature-name">MITHRIL</span></span>
        <span className="vg-signature-line" />
      </div>

      {toast && <div className="vg-toast" role="status">{toast}</div>}
      {showTop && (
        <button className="vg-scrolltop" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Scroll to top">
          ↑
        </button>
      )}
      <button className="vg-fab" onClick={() => setAiOpen(true)} aria-label="Open AI study assistant">✦</button>
      <AIDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        uni={selectedUni}
        year={selectedYear}
        sem={selectedSemester}
        subject={selectedSubject}
      />
      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={handleUpload}
        defaultUniId={selectedUni ? selectedUni.id : null}
        currentUser={currentUser}
        onNeedSignIn={() => setAuthOpen(true)}
      />
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSignedIn={() => { setAuthOpen(false); fireToast("Signed in!"); }}
      />
      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        currentUser={currentUser}
        purchaseHistory={purchaseHistory}
        onSignOut={signOutUser}
      />
    </div>
  );
}
