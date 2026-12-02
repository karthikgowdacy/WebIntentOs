# WebIntentOS Deployment & Release Checklist (`SNH-WD-05`)

## 1. Environment Variable Matrix (Verified Against Source Code)

### Backend (`server/src/config/env.js`, `server/src/seed/seed.js`)
| Variable | Required in Prod | Default (Dev) | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | Optional | `5000` | HTTP + Socket.IO server port (Render sets automatically) |
| `NODE_ENV` | Yes (`production`) | `development` | Enables strict startup guards, CORS allowlisting, production rate limits |
| `MONGODB_URI` | Yes | `""` | MongoDB Atlas SRV connection string (`mongodb+srv://...`) |
| `USE_IN_MEMORY_DB` | Must be `false` | `false` | Blocked in `production`; local ephemeral testing only |
| `JWT_SECRET` | Yes (16+ chars) | Dev fallback | Signing secret for JWT auth & Socket.IO handshake |
| `JWT_EXPIRES_IN` | Recommended | `7d` | Token lifetime |
| `GEMINI_API_KEY` | Yes | `""` | Server-side Google Gemini API key (never exposed to client) |
| `GEMINI_MODEL` | Recommended | `gemini-2.5-flash` | Gemini model ID passed to `@google/generative-ai` |
| `GEMINI_TIMEOUT_MS` | Optional | `18000` | Upstream Gemini request timeout in ms |
| `ALLOW_DETERMINISTIC_FALLBACK` | Recommended `false` | `false` | Auto-fallback to rule-based NLU if Gemini fails |
| `CLIENT_URL` | Yes | `http://localhost:5173` | Allowed CORS origin(s) for REST & Socket.IO |
| `CONFIRM_PRODUCTION_SEED` | Optional | `false` | Set `true` (or pass `--force`) to reset a production DB |

### Frontend (`client/src/services/api.js`, `client/src/context/SocketContext.jsx`)
| Variable | Required in Prod | Default (Dev) | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Yes | `/api` | Backend REST base URL (`https://<render-app>.onrender.com/api`) |
| `VITE_SOCKET_URL` | Yes | `/` | Backend Socket.IO origin (`https://<render-app>.onrender.com`) |

---

## 2. Step-by-Step Deployment Checklist

### A. MongoDB Atlas
- [ ] Provision Atlas cluster and create database user with readWrite role on `webintentos` DB.
- [ ] Configure Atlas Network Access (Render outbound IPs or temporary `0.0.0.0/0` for hackathon demo).
- [ ] Set `MONGODB_URI` in `.env` and run `npm run seed` once (`CONFIRM_PRODUCTION_SEED=true` if resetting).
- [ ] Verify `/api/health` shows `"database": "connected"` and data persists across backend restarts.

### B. Google Gemini API
- [ ] Generate a valid Google AI Studio / Gemini API key and set `GEMINI_API_KEY` on Render only.
- [ ] Submit a natural-language intent in `/command` and verify `"interpretationSource": "gemini"` in the workflow JSON/timeline.
- [ ] Verify `assignTask`, `updateTaskStatus`, and `deleteProject` still route through `Approval` + RBAC checks.

### C. Backend on Render (`render.yaml`)
- [ ] Connect Git repo to Render (`rootDir: server`, `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /api/health`).
- [ ] Populate secret env vars (`MONGODB_URI`, `GEMINI_API_KEY`, `CLIENT_URL`).
- [ ] Confirm `GET https://<render-service>.onrender.com/api/health` returns `200 OK` with `"status": "healthy"`.

### D. Frontend on Vercel (`client/vercel.json`)
- [ ] Import Git repo in Vercel (`Root Directory: client`, `Framework: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
- [ ] Set `VITE_API_URL` and `VITE_SOCKET_URL` to your Render backend URL.
- [ ] Verify SPA routing (`vercel.json` rewrite), Socket.IO `"Live"` status pill, login, AI Command Center, and Approval Center end-to-end.
