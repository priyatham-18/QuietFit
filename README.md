# QuietFit

QuietFit helps gym members check live capacity, plan visits, record strength sessions and review progress. A TypeScript client talks to an Express API backed by SQLite for local development or MySQL for deployment.

## Run locally

Use Node.js 22.17 or a compatible newer LTS release and npm. From the repository root, run the following in PowerShell.

```powershell
cd backend
npm ci
$env:DB_MODE = "sqlite"
$env:JWT_SECRET = node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
node server.js
```

In a second terminal, start the frontend from the repository root.

```powershell
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. The development proxy forwards requests under `/api` to port 5000. Local SQLite creates missing tables automatically. The example secret lasts for the shell session. Use a stable secret from your hosting environment in production.

## Training log

1. Register or sign in and open **Training log** from the dashboard. You can also select an exercise from the workout library.
2. Select a date, choose Push, Pull, Legs or Core, or enter a custom title. Save the plan or start immediately.
3. Log one set at a time. Enter zero for bodyweight movements. The rest timer starts after the server saves the set. You can leave the page and resume saved sessions from another sign-in.
4. Finish to update the weekly chart and personal records. Select a completed session to reuse its title and notes. Export completed sets from **Session history**.

Weeks run from Monday through Sunday using local calendar dates. Starting a plan moves it to the current day. Volume sums the entered kilograms multiplied by repetitions. Bodyweight movements count toward sets and repetitions. The elapsed clock includes time away from the page. Rest countdowns reset when you switch sessions or leave the page.

## Deployment

Set `JWT_SECRET`, `DB_MODE=mysql` and `MYSQL_URL` in the backend environment. For an existing MySQL database, apply [the training migration](backend/migrations/001_training_sessions.sql) once before releasing this version. Check that `users.id` is a signed integer matching the foreign key. For a fresh database the backend supports `DB_AUTO_INIT=true` during initialization. Ensure the gym capacity is configured for the actual location. Keep credentials out of Git.

The root Vercel configuration routes the frontend and API separately. Check `GET /api/health`, then test sign-in and saving a session with a staging member. The general health check does not check the training table.

## Verification

```powershell
cd backend
node --test tests/training.test.js
cd ../frontend
npm run build
```

The training integration test starts an isolated in-memory SQLite database and exercises the authenticated API. It covers session transitions, invalid inputs, member isolation, stale revisions and deletion.
