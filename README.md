# ArachNITT

This is the code for **ArachNITT**, the order tracking system at Orbit Express.

You have been hired as their first DevOps engineer. Read `TASK.md` for what you need to do. The full task document has the story, the rules and how we grade.

## What is in here

```
services/
  api/        Node + Express API 
  worker/     Node worker, picks up new orders from a Redis list
  frontend/   Small static site 
TASK.md       Your checklist
```

## How it works

1. The frontend calls the API (`/api/orders`).
2. The API saves the order in Postgres and pushes an event into the Redis list `order_events`.
3. The worker takes the event from Redis and updates the order in Postgres.

Postgres needs its tables created first. The SQL files are in `services/api/migrations/`.

## Running parts locally (without Docker)

You need Node 18+, Postgres and Redis running on your machine.

```bash
cd services/api && npm install && npm run migrate && npm start
cd services/worker && npm install && npm start
cd services/frontend && npm run build && npm start
```

The API listens on port 3000 and the frontend on 8080.

## Your repo

Fork this repo and start working... Put your GitHub username in your `/version` endpoint, as the task asks.

Good luck... Continue weaving..

## Level 0: risk table (L0.3)

| Problem | Severity | How found | What I did |
|---|---|---|---|
| Planted `.env.production` containing DB password and GitHub token in upstream commit `753b60b` | High | Git history inspection | Not my secret; planted in the original repository. DB password replaced with a new one from `.env`. Token never used. Not removed from history to avoid diverging from upstream. GitLeaks finding allow-listed by fingerprint in `.gitleaksignore`. |
| Database password hardcoded | High | Code review | Moved to environment variables |
| SQL injection in `?status=` | High | Code review | Parameterised query |
| Stored XSS on the order board | High | Code review | Render user input as text |
| Secrets written to logs | High | Code review | Removed config logging |
| Vulnerable express and lodash | High | npm audit | Upgraded express, removed lodash |
| Worker memory leak | High | Code review | Removed the growing history array |
| One bad event crash-loops the worker | High | Testing | Bad events move to `failed_events` |
| No authentication on the API | High | Code review | Not fixed: needs user accounts, a product decision |
| Order event lost if the worker dies mid-job | Medium | Code review | Processing queue and `processed_events` table |
| Migrations fail when run twice | Medium | Code review | Track applied files in `schema_migrations` |
| Stack traces sent to clients | Medium | Code review | Generic error message, details in server log |
| Path traversal in frontend server | Medium | Code review | Removed the custom server in L1.5; Nginx serves the files |
| Order saved but not queued if Redis is down | Medium | Code review | Not fixed: needs an outbox |
| `/health` does not check Postgres or Redis | Medium | Code review | Fixed in L1.2: checks both, returns 503 if either is down |
| API exposed directly, frontend calls `localhost:3000` | Medium | Code review | Fixed in L1.6: only Nginx is published and it proxies `/api` |
| Non-numeric order ID returns 500 | Low | Code review | Not fixed: minor, needs input validation |
| Orders never reach `delivered` on their own | Low | Code review | Not fixed: product logic |
| `NOTES.md` named in the task is missing | Low | Code review | Noted |
## Level 1: containers and Nginx

### Run it
1. Copy `.env.example` to `.env` and set `DB_PASSWORD`.
2. Set `GIT_SHA`, `BUILD_TIME` and `GITHUB_USER` (used by `/version`).
3. Run `docker compose up -d --build` and open http://localhost:8080.

### How a request travels
Browser -> Nginx (only published port) -> `/` goes to the frontend, `/api` goes to the API.
The API writes to Postgres and pushes an event to Redis. The worker reads the event and updates the order.

### Image sizes (L1.5)
Size = unpacked filesystem (`du`), because `docker images` reports differently on Docker Desktop and Linux.
Baseline = a simple single-stage Dockerfile on `node:22.21.1`, or the standard `nginx` image. I built it only for comparison.

| Image | Baseline MB | Final MB | Limit MB | Why it shrank |
|---|---|---|---|---|
| api | 1169 | 174 | 200 | Alpine base, multi-stage, production dependencies only |
| worker | 1163 | 170 | 200 | Same as the API |
| frontend | 1156 | 55 | 70 | Static files on Nginx, no Node at runtime (was 164 MB on Node Alpine) |
| nginx | 166 | 55 | 70 | Alpine unprivileged image |

Check the limits with `sh scripts/check-image-sizes.sh`. Postgres and Redis use unmodified official images with pinned versions.

### Decisions
1. Unprivileged Nginx over the standard image, so it does not run as root.
2. Frontend served by Nginx over a custom Node server, which is smaller and removes code we had to secure.
3. Rate limit of 10 requests/s per IP with a burst of 20: one open board polls every 5 s, so normal use stays far below it.
4. CSS and JS cached for 5 minutes because file names are not hashed; HTML is revalidated and API replies are never stored.
5. `/health` checks Postgres and Redis with a 2 s timeout, so a hung dependency cannot hang the check.
6. Pinned image versions over `latest`, so a rebuild gives the same versions.
7. Redis append-only file on a named volume, so queued orders survive a restart.
8. Nginx resolves service names at run time, so a recreated container is found without reloading Nginx.
9. `init: true` on api and worker. Node as PID 1 does not get default SIGTERM handling. With tini as PID 1, `docker stop` dropped from 3.4 s to 0.33 s and the exit code is 143 (clean). This matters for deploys and the container-crash drill, where stopping an old container must be fast.

### Known gaps
- Users behind one campus IP share one rate limit.
- HSTS has no effect until HTTPS is added in L3.2.
- The Nginx image is single-stage because there is nothing to build.
- The API and worker images still contain npm.
