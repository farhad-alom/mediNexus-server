# MediNexus Server

Backend REST API for the **Borno Healthcare & Diagnostic Center Management System (MediNexus)** built with **Express.js**, **TypeScript**, and a **modular architecture**.

## Tech Stack

- **Runtime:** Node.js (LTS)
- **Framework:** Express.js v5 + TypeScript
- **Validation:** Zod
- **Security & HTTP Middleware:** Helmet, CORS, Cookie Parser, Morgan
- **Testing:** Vitest + Supertest
- **Code Quality:** ESLint + Prettier

## Project Structure (Modular Pattern)

```text
server/
├── src/
│   ├── app.ts                  # Express application & middleware pipeline
│   ├── server.ts               # HTTP server bootstrap & graceful shutdown
│   ├── config/                 # Environment & CORS configuration
│   ├── middleware/             # Request ID, Zod validation, 404 & error handlers
│   ├── modules/                # Feature modules (route, controller, service, validation)
│   │   └── health/
│   ├── routes/                 # Central API router (/api/v1)
│   └── shared/                 # AppError classes, API response helpers, shared types
├── tests/                      # Automated integration & unit tests
├── .env.example                # Environment variable template
├── eslint.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

## API Response Convention

### Success
```json
{
  "success": true,
  "message": "Server is healthy",
  "data": {}
}
```

### Error
```json
{
  "success": false,
  "message": "Validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": []
  },
  "requestId": "..."
}
```

## Local Setup

1. Copy `.env.example` to `.env` and adjust values if needed.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
4. Verify health endpoint:
   `GET http://localhost:5000/api/v1/health`

## Available Scripts

- `npm run dev` — Start development server with hot reload (`tsx watch`)
- `npm run build` — Compile TypeScript and resolve path aliases (`dist/`)
- `npm start` — Run compiled production server (`node dist/server.js`)
- `npm run typecheck` — Run TypeScript compiler check
- `npm run lint` — Run ESLint
- `npm run format:check` — Check Prettier formatting
- `npm test` — Run Vitest test suite
- `npm run prisma:generate` — Generate Prisma Client
- `npm run prisma:migrate` — Apply Prisma migrations (`prisma migrate deploy`)
- `npm run prisma:seed` — Seed fictional demo accounts and doctors

## Database Setup & Seeding

1. Ensure PostgreSQL is running and set `DATABASE_URL` in `server/.env`.
2. Generate Prisma Client and apply migrations:
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   ```
3. Seed fictional demo data (idempotent — safe to run repeatedly):
   ```bash
   npm run prisma:seed
   ```
4. Reset local development database (destructive — drops & re-applies migrations + seed):
   ```bash
   npx prisma migrate reset
   ```

### Fictional Demo Accounts (Password: `Demo@1234`)
- **Patient**: `patient.demo@medinexus.local` / `Demo@1234`
- **Receptionist**: `receptionist.demo@medinexus.local` / `Demo@1234`
- **Doctor (Cardiology)**: `doctor.cardiology@medinexus.local` / `Demo@1234`
- **Lab Staff**: `lab.demo@medinexus.local` / `Demo@1234`

Legacy @mail.com demo accounts (Patient@mail.com, Receptionist@mail.com, Doctor@mail.com, Doctor.medicine@mail.com, Lab@mail.com) are preserved by the seed script and continue to work with their original email-matching passwords.
