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
| `.env.production` with password and GitHub token committed | High | Code review | Removed from tracking and ignored. Still in Git history, so treated as leaked |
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
| Path traversal in frontend server | Medium | Code review | Normalise the URL path |
| Order saved but not queued if Redis is down | Medium | Code review | Not fixed: needs an outbox |
| `/health` does not check Postgres or Redis | Medium | Code review | To fix in L1.2 |
| API exposed directly, frontend calls `localhost:3000` | Medium | Code review | To fix in L1.6 with Nginx |
| Non-numeric order ID returns 500 | Low | Code review | Not fixed: minor, needs input validation |
| Orders never reach `delivered` on their own | Low | Code review | Not fixed: product logic |
| `NOTES.md` named in the task is missing | Low | Code review | Noted |