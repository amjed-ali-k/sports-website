# 🏆 College Sports Event Manager

A comprehensive platform for managing college-level sports, games, and arts events. Built with modern web technologies and optimized for mobile-first experience.

## 📱 Key Features

- 📊 Real-time sports scores and results tracking
- 🎯 Individual and group event management
- 🏃 Support for multiple event categories:
  - Athletics (Track & Field)
  - Team Sports
  - Arts & Cultural Events
- 📜 Automated certificate generation
- 👥 Participant management with unique chest numbers
- 📊 Department-wise scoring and tracking
- 📱 Mobile-optimized interface, in English and Malayalam
- 🗓️ Public schedule with times and venues
- 🎓 Certificate download by chest number, with a QR code to check each one
- 🔔 Alerts for starts and results, and reminders
- 🖼️ Share cards, records, past champions, and a big screen view

![Alt](https://repobeats.axiom.co/api/embed/364d3f7618fb2f6f1865e91f83b3d4b384c45486.svg "Repobeats analytics image")

## 🏗️ Project Structure

The project is organized as a monorepo using Turborepo:

### 📱 Apps

- `apps/api`: Hono-based Backend API server (Cloudflare compatible)
- `apps/admin`: Admin dashboard for event management
- `apps/web`: Mobile-first public site for participants and viewers

### 📦 Packages

- `packages/database`: Shared database schema and utilities (Cloudflare D1 + Drizzle)
- `packages/ui`: Shared shadcn/ui components and Tailwind theme

## 🛠️ Tech Stack

- **Frontend**: ⚛️ Vite + React + shadcn/ui
- **Backend**: ☁️ Hono (Cloudflare-optimized)
- **Database**: 💾 Cloudflare D1 + Drizzle ORM
- **Infrastructure**: ☁️ Cloudflare Platform
- **Build System**: 🏎️ Turborepo

## 🎯 Supported Events

### 🏃 Athletics
- Individual Track Events (100m to 10000m)
- Field Events (Long Jump, High Jump, etc.)
- Relay Events (4x100m, 4x400m)

### ⚽ Games
- Team Sports (Football, Cricket, etc.)
- Individual Sports (Badminton, Table Tennis)

### 🎨 Arts
- Cultural Events
- Competitions

## 🚀 Getting Started

Requires [Bun](https://bun.sh) 1.4+ and Node.js 22.19+ (used by Wrangler and Vite).

1. Clone the repository and install dependencies:
```bash
git clone [repository-url]
cd sports-website
bun install
```

2. Create the local configuration from the examples:
```bash
cp apps/api/wrangler.toml.example apps/api/wrangler.toml
cp apps/admin/.env.example apps/admin/.env
cp apps/web/.env.example apps/web/.env
```

3. Create the local database:
```bash
bun run migrate
```

4. Start everything:
```bash
bun run dev
```

5. Create the first admin. This works only once, while there are no admins:
```bash
curl -X POST http://localhost:8787/auth/setup \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"change-me-please","name":"Admin","role":"controller","orgName":"My College"}'
```

## 💻 Development

- Admin dashboard: `http://localhost:3000`
- Public site: `http://localhost:3001` (mobile-optimized)
- API server: `http://localhost:8787`

| Command | Does |
| --- | --- |
| `bun run build` | Type-checks and builds every package |
| `bun run lint` | Runs ESLint |
| `bun run test` | Runs the API tests against a local D1 database |
| `bun run generate` | Generates a migration from `packages/database/schema.ts` |
| `bun run migrate` | Applies migrations to the local database |

To apply migrations to the deployed database, run `bun run db:migrate:remote` in `apps/api`.

## 🗄️ Database

Uses Cloudflare D1 with Drizzle ORM for:
- Participant management
- Event results tracking
- Certificate generation
- Score calculations

## 🤝 Contributing

1. Create a new branch for your feature
2. Make your changes
3. Submit a pull request

## 📄 License

[Your License Here]

## 👥 Admin Roles

- 👤 Rep: Adds and edits participants, registers them for items, generates certificates
- 👨‍💼 Manager: Also edits items, updates or removes registrations, and removes results
- 👑 Controller: Also adds results and manages events, items, sections, admins and the organization
- 🛡️ Super admin: Also manages other super admins

An admin of any role but super admin can be kept to certain events. They can then only
change those events, and not participants, departments, admins or the organization.
`apps/api/src/middleware/event-scope.ts` decides this: a new route that changes
something is closed to them until it has a rule there. A disabled admin is signed out at
once and can't sign in.

Every change is recorded with the name of the admin who made it. Managers and above
see them on the Activity page, and each program lists its own under Scores.

### Chest numbers

Each event has its own, and nobody shares one within an event. Somebody without a number
gets the next one of their department when they are entered in a program. To use the
numbers of another event, choose Copy chest numbers on the Participants page. Copying
again fills in people who were added since.

### Entering scores

Open a program from the first page of the dashboard. Type a chest number and press
Enter to fill a place, type the time or distance, and press Enter for the next place.
Nothing is published before you save. If somebody else changed the program meanwhile,
the save is refused and the sheet says who it was.

### Printing certificates

Certificates, or the Certificates tab of a program, makes one A4 PDF for many people.
It is drawn in the browser with Takumi (`apps/admin/src/certificates`), not by
`cert-image`. Certificates that don't exist yet are first registered with `cert-gen`,
which needs its `/generate-certs` route, so that their QR codes work. The fonts are
copies of those in `cert-image`; add a new one in both.

## 🚢 Deployment

Pushing to the `production` branch deploys all apps to Cloudflare. Add these under
Settings → Secrets and variables → Actions:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Token from https://dash.cloudflare.com/profile/api-tokens with Cloudflare Pages, Workers Scripts and D1 edit permissions |
| `CLOUDFLARE_ACCOUNT_ID` | Shown on the overview page of your Cloudflare dashboard |
| `JWT_SECRET` | Long random string that signs admin sessions |
| `IMGBB_API_KEY` | Key for image uploads |
| `CERT_KEY` | Key shared with the certificate service |
| `API_URL` | URL of the deployed API, used by the public site |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Key pair for alerts, from `bun run push:keys` in `apps/api`. Alerts stay hidden without it |
| `VAPID_SUBJECT` | `mailto:` or `https:` address where push services can reach you |

Deploying doesn't migrate the database. When a release adds migrations, run
`bun run db:migrate:remote` in `apps/api` for each database **before** pushing.

## 📣 Public Site

- **Schedule**: set a start time and venue on an item's edit page.
- **Records**: choose how an item is measured on its edit page, then enter the time or distance with each result.
- **Certificates**: appear for an item once its status is *Finished*. Participation certificates for individual items also need the registration marked as *participated*.
- **Alerts**: sent when an item's status becomes *On Going*, when a result is added, and 10 minutes before the start time.
- **Big screen**: open `/<event id>/screen`.
