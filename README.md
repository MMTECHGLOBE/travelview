# Travel View Hotel — Multi-Branch Hospitality Platform

Multi-branch hotel booking and operations platform for **Travel View Hotel**. Built with Next.js, Express, TypeScript, Prisma, and PostgreSQL.

## Repository & Workspaces

- **Repository**: [`https://github.com/MMTECHGLOBE/travelview.git`](https://github.com/MMTECHGLOBE/travelview.git)
- **Workspaces**:
  - `shared/` (`@travelview/shared`) — Shared TypeScript types, Zod schemas, RBAC helpers, and website CMS defaults
  - `backend/` (`@travelview/backend`) — Express + Prisma REST API (deployed via `backend/Dockerfile`)
  - `frontend/` (`@travelview/frontend`) — Next.js App Router guest storefront and staff dashboards (deployed on Vercel)

## Local Development

```bash
# Install dependencies
npm install

# Build shared types
npm run build:shared

# Generate Prisma client
npm run prisma:generate

# Run backend and frontend
npm run dev:backend
npm run dev:frontend
```

## Production Builds

```bash
npm run build:shared
npm run build:backend
npm run build:frontend
```
