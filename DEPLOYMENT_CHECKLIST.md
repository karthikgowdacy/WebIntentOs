# WebIntentOS MongoDB Atlas & Deployment Readiness Guide (`SNH-WD-05`)

## 1. Environment Variable Matrix

### Backend (`server/.env` & Render Environment Variables)
| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `MONGODB_URI` | **Yes (Dev & Prod)** | `""` | MongoDB Atlas SRV connection string targeting database `webintentos` |
| `JWT_SECRET` | **Yes (16+ chars in Prod)** | Dev fallback in dev | Signing key for JWT auth & Socket.IO handshakes |
| `GEMINI_API_KEY` | Yes for live AI | `""` | Server-side Google Gemini API key (never exposed to client) |
| `PORT` | Recommended | `5000` | Express HTTP + Socket.IO server port |
| `NODE_ENV` | **Yes (`production`)** | `development` | Enables strict startup guards, CORS allowlisting, production rate limits |
| `CLIENT_URL` | **Yes** | `http://localhost:5173` | Comma-separated allowed CORS origins for REST & Socket.IO |
| `JWT_EXPIRES_IN` | Recommended | `7d` | JWT expiration duration |
| `GEMINI_MODEL` | Recommended | `gemini-3.5-flash-lite` | Gemini model ID passed to `@google/generative-ai` |
| `GEMINI_TIMEOUT_MS` | Optional | `18000` | Upstream Gemini API request timeout (ms) |
| `ALLOW_DETERMINISTIC_FALLBACK` | Recommended `false` | `false` | Optional fallback parser when Gemini is unavailable |
| `CONFIRM_SEED_RESET` | Optional | `false` | Set `true` (or pass `--force`) to reset an existing database on seed |
| `CONFIRM_PRODUCTION_SEED` | Optional | `false` | Explicit guard for production database resets |

### Frontend (`client/.env` & Vercel Environment Variables)
| Variable | Required in Prod | Default (Dev) | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | **Yes** | `/api` | Deployed Render backend API URL (`https://<render-service>.onrender.com/api`) |
| `VITE_SOCKET_URL` | **Yes** | `/` | Deployed Render backend origin (`https://<render-service>.onrender.com`) |

---

## 2. MongoDB Atlas Setup & Verification

1. Create a **MongoDB Atlas** M0/M10+ cluster and create a least-privilege database user with `readWrite` permissions scoped specifically to the **`webintentos`** database.
2. Add your current workstation IP (and Render outbound IPs in production) under **Atlas -> Network Access**.
3. Copy your SRV connection string into `server/.env` (using database name `webintentos`):
   ```env
   MONGODB_URI=mongodb+srv://<db_user>:<db_password>@<cluster-host>/webintentos?retryWrites=true&w=majority
   JWT_SECRET=<generate-64-char-random-secret>
   GEMINI_API_KEY=<your-google-ai-studio-key>
   PORT=5000
   NODE_ENV=development
   CLIENT_URL=http://localhost:5173
   ```
4. Verify live Atlas connectivity and safe temporary record CRUD:
   ```bash
   npm run verify:atlas
   ```
5. Seed demonstration data safely (skips if records already exist unless `--force` is passed):
   ```bash
   npm run seed
   ```
   Seeded demo credentials (password for all demo users: `WebIntent@2026`):
   - **Admin**: `aarav.admin@webintentos.dev`
   - **Managers**: `priya.manager@webintentos.dev`, `vikram.manager@webintentos.dev`
   - **Members**: `rahul@webintentos.dev`, `ananya@webintentos.dev`, `rohan@webintentos.dev`, `sneha@webintentos.dev`, `kabir@webintentos.dev`, `meera@webintentos.dev`, `devansh@webintentos.dev`

---

## 3. Production Deployment Readiness (Render + Vercel)

### Atlas Network Access for Render
- **Preferred**: Copy your Render Web Service's **Outbound Static IP Addresses** from the Render Dashboard (**Networking / Connect -> Outbound IP Addresses**) and add ONLY those IPs to MongoDB Atlas **Network Access**.
- **Avoid permanent `0.0.0.0/0`**: Do not leave `0.0.0.0/0` enabled permanently in production. If used briefly during an initial smoke test on Render free/starter tiers without static outbound IPs, remove it or restrict it to Render outbound IPs immediately afterward and always rely on TLS (`mongodb+srv://`), strong database user credentials, and `readWrite` scoping to `webintentos`.

### Backend on Render (`render.yaml`)
- Root Directory: `server`
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/api/health`
- Required Render Secret Env Vars:
  - `NODE_ENV=production`
  - `MONGODB_URI` (Atlas SRV string targeting `webintentos`)
  - `JWT_SECRET` (minimum 16 characters; `render.yaml` sets `generateValue: true`)
  - `GEMINI_API_KEY`
  - `CLIENT_URL` (`https://<your-vercel-domain>.vercel.app`)
  - `ALLOW_DETERMINISTIC_FALLBACK=false`
- Production startup strictly aborts if `MONGODB_URI` is missing, `USE_IN_MEMORY_DB=true` is set, or `JWT_SECRET` is weak.

### Frontend on Vercel (`client/vercel.json`)
- Root Directory: `client`
- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`
- Env Vars:
  - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
  - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
- Verify CORS preflight, JWT authentication, Socket.IO `"Live"` connection, and `/api/health` (`"status": "healthy"`, `"database": "connected"`).
