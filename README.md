# WebIntentOS — AI-Powered Intent-Based Web Operating System

> **Stop Navigating. Start Intending.**  
> Hackathon Track 2 – Web Development (`SNH-WD-05`)

WebIntentOS is an enterprise AI workspace that transforms natural-language objectives into **permission-validated, approval-gated, verifiable MongoDB workflows** with adaptive UI rendering and full audit history.

---

## Core Architecture

```
USER INTENT
  → AI UNDERSTANDING (Google Gemini Structured JSON / Deterministic Fallback)
  → WORKFLOW GENERATION (8-Stage Ordered Execution Plan)
  → PERMISSION VALIDATION (JWT + Server-Side RBAC Middleware)
  → HUMAN APPROVAL GATE (Approval Center + Stale Snapshot Defense)
  → SECURE TOOL EXECUTION (Allowlisted Tool Registry Only)
  → RESULT VERIFICATION (Post-Write MongoDB Re-Query)
  → DYNAMIC UI RENDERING (Overdue Tables, Workload Charts, Reports, Diffs)
  → IMMUTABLE AUDIT HISTORY (AuditLog Collection)
```

### Security Model
- **Zero Direct DB Access for AI**: Gemini never receives MongoDB credentials or generates executable queries/code.
- **Restricted Tool Registry**: Only 11 explicitly registered tools validated via Zod schemas can execute (`getOverdueTasks`, `getProjectDetails`, `getTeamWorkload`, `getMyTasks`, `assignTask`, `updateTaskStatus`, `createTask`, `generateReport`, `getProjectStatistics`, `searchEmployees`, `deleteProject`).
- **Server-Derived Identity**: User identity and RBAC roles (`Admin`, `Manager`, `Member`) are extracted exclusively from verified JWT tokens.
- **Human-in-the-Loop Write Gate**: All state-changing operations (`assignTask`, `updateTaskStatus`, `createTask`, `deleteProject`) pause at `Awaiting Approval`, capture an entity snapshot, prevent stale or duplicate execution, and revalidate permissions before executing.

---

## Tech Stack

- **Frontend**: React.js, Vite, Tailwind CSS v4, Lucide React, React Router, Axios, Recharts, Framer Motion, Socket.IO Client
- **Backend**: Node.js, Express.js, Socket.IO, Zod, Helmet, Express Rate Limit, JWT, bcryptjs
- **Database**: MongoDB Atlas & Mongoose
- **AI**: Google Gemini API (`@google/generative-ai`) server-side integration

---

## Folder Structure

```
spectov/
├── .env.example
├── package.json
├── render.yaml
├── README.md
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vercel.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── command/DynamicResultRenderer.jsx
│       │   ├── layout/AppLayout.jsx
│       │   └── ui/{Badges,ConfirmDialog,EmptyState,Skeleton}.jsx
│       ├── context/{AuthContext,SocketContext,ThemeContext,ToastContext}.jsx
│       ├── pages/
│       │   ├── LandingPage.jsx
│       │   ├── AuthPage.jsx
│       │   ├── DashboardPage.jsx
│       │   ├── CommandCenterPage.jsx
│       │   ├── WorkflowsPage.jsx
│       │   ├── ProjectsPage.jsx
│       │   ├── TasksPage.jsx
│       │   ├── AnalyticsPage.jsx
│       │   ├── ApprovalsPage.jsx
│       │   ├── ActivityHistoryPage.jsx
│       │   └── SettingsPage.jsx
│       └── services/api.js
└── server/
    ├── package.json
    ├── vitest.config.js
    ├── tests/webintentos.test.js
    └── src/
        ├── app.js
        ├── index.js
        ├── config/{db.js,env.js}
        ├── middleware/{auth.js,validate.js}
        ├── models/{Approval,AuditLog,Counter,Project,Task,User,WorkflowRun}.js
        ├── routes/{analytics,approval,audit,auth,dashboard,intent,project,task,user,workflow}Routes.js
        ├── seed/{seed.js,seedData.js}
        ├── services/{aiIntentEngine,projectProgressService,rbacService,toolRegistry,workflowEngine}.js
        └── utils/{auditLogger.js,errors.js}
```

---

## Installation & Setup

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in the workspace root (or `server/.env`) and `client/.env.example` to `client/.env`.

**Server variables (`.env`):**
- `PORT=5000`
- `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/webintentos?retryWrites=true&w=majority`
- `USE_IN_MEMORY_DB=false` *(set `true` only if running locally without MongoDB Atlas)*
- `JWT_SECRET=<strong-random-secret>`
- `JWT_EXPIRES_IN=7d`
- `GEMINI_API_KEY=<your-google-gemini-api-key>`
- `GEMINI_MODEL=gemini-2.5-flash`
- `ALLOW_DETERMINISTIC_FALLBACK=false`
- `CLIENT_URL=http://localhost:5173`

**Client variables (`client/.env`):**
- `VITE_API_URL=http://localhost:5000/api`
- `VITE_SOCKET_URL=http://localhost:5000`

### 3. Seed MongoDB Database
Populates 10 users (Admin, Managers, Members including Rahul Sharma), 5 projects (including Project Alpha), 36 tasks (including Task #15 and Task #20), sample workflow runs, pending approval, and audit logs:
```bash
npm run seed
```

**Seeded Demo Credentials** (Password for all: `WebIntent@2026`):
- **Admin**: `aarav.admin@webintentos.dev`
- **Manager**: `priya.manager@webintentos.dev`
- **Member**: `rahul@webintentos.dev`

### 4. Run Locally
```bash
# Terminal 1 — Backend API + Socket.IO
npm run dev:server

# Terminal 2 — Frontend Vite Dev Server
npm run dev:client
```

### 5. Run Automated Tests
```bash
npm test
```

---

## API Documentation

### Authentication
- `POST /api/auth/register` — Register a new Member account (password policy enforced)
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Fetch authenticated user profile

### Dashboard & Users
- `GET /api/dashboard` — Live MongoDB KPIs, charts, deadlines, and recent workflows
- `GET /api/users` — List active workspace employees
- `PATCH /api/users/:id/role` — Update user role *(Admin only)*

### Projects & Tasks
- `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, `PUT /api/projects/:id`, `DELETE /api/projects/:id`
- `GET /api/tasks`, `POST /api/tasks`, `GET /api/tasks/:id`, `PUT /api/tasks/:id`, `DELETE /api/tasks/:id`

### AI Intent & Workflows
- `POST /api/intent/plan` — Convert natural-language command into a structured workflow plan
- `POST /api/workflows/:id/execute` — Validate permissions, execute read steps, or pause writes for approval
- `GET /api/workflows` — List workflow runs
- `GET /api/workflows/:id` — Inspect 8-stage workflow timeline

### Approvals, Analytics & Audit
- `GET /api/approvals` — List approval requests
- `POST /api/approvals/:id/approve` — Revalidate RBAC + snapshot freshness and execute write tool
- `POST /api/approvals/:id/reject` — Reject proposed action and halt workflow
- `GET /api/analytics/overview`, `GET /api/analytics/workload`, `GET /api/analytics/projects`
- `GET /api/audit` — Query backend audit logs

---

## Deployment

### MongoDB Atlas
1. Create a free M0/dedicated cluster on MongoDB Atlas.
2. Add a database user and allowlist your Render outbound IP / `0.0.0.0/0` (for Render dynamic egress).
3. Copy the SRV connection string into `MONGODB_URI` and run `npm run seed` once against Atlas.

### Backend (Render)
1. Connect repository to Render using `render.yaml` (Root Directory: `server`, Build: `npm install`, Start: `npm start`).
2. Configure `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and `CLIENT_URL` (your Vercel domain) in Render Environment Variables.

### Frontend (Vercel)
1. Import repository in Vercel with Root Directory set to `client`.
2. `client/vercel.json` handles SPA client-side routing rewrites automatically.
3. Set `VITE_API_URL=https://<your-render-service>.onrender.com/api` and `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`.
