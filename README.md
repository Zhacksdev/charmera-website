# Charmera Photobooth

A self-service photobooth for events. Guests pick a frame, take their photos, and leave with a printed 4R strip and a QR code for downloading the photos, a GIF and a live photo.

The booth is local-first. Sessions, rendering and printing all run on the booth laptop, so it keeps working when the venue has no internet. Results sync to the cloud once a connection is available.

## Architecture

```mermaid
flowchart LR
  subgraph Booth["Booth laptop (works offline)"]
    KIOSK["Kiosk<br/>Next.js"] --> API["Booth API<br/>Express + SQLite"]
    API --> RENDER["Render worker<br/>Sharp + ffmpeg"]
    RENDER --> PRINT["4R printer"]
    API --> SYNC["Sync worker"]
  end
  subgraph Cloud
    CLOUD["Cloud API<br/>Express"] --> STORE[("Supabase + S3 storage")]
    DL["Download page<br/>Next.js"] --> STORE
    ADMIN["Admin dashboard<br/>Next.js"] --> STORE
  end
  SYNC -- "when online" --> CLOUD
```

| Path | What it does |
|---|---|
| `apps/kiosk` | Guest screens: frame choice, camera, countdown, preview, QR code |
| `apps/booth-api` | Local API on `127.0.0.1` for sessions, rendering, printing and sync |
| `apps/cloud-api` | Public, device and admin endpoints |
| `apps/download` | The page behind the QR code |
| `apps/admin` | Frames, sessions, revenue, timers and booth status |
| `packages/frame-engine` | Finds the photo slots in a frame and places the photos in them |
| `packages/shared` | Shared types, Zod schemas and constants |

## Design decisions

- **Changes go to a queue first.** The booth writes each change to an `outbox` table in SQLite. A worker sends them in priority order and waits longer after each failure, up to 60 seconds. Guests never wait for the network.
- **No extra services on the laptop.** The render, print and sync queues all live in the same SQLite database, so there is no Redis to install.
- **Frames need no manual setup.** Designers paint the photo areas green. The frame engine finds those areas, including soft edges, and unit tests cover the detection.
- **Data access is limited in the database.** Row level security is enabled on every Supabase table, and managing admin accounts requires a login with verified MFA.

## Run it locally

You need Node.js 20, pnpm and ffmpeg. A 4R printer is only needed for real prints.

```bash
pnpm install
pnpm dev
```

| App | Address |
|---|---|
| Kiosk | `http://localhost:3000` |
| Booth API | `http://127.0.0.1:4000` |
| Download page | `http://localhost:3001` |
| Admin | `http://localhost:3002` |
| Cloud API | `http://localhost:4001` |

Each app reads its own `.env` file. The variables are listed in [`guide/12-SETUP.md`](guide/12-SETUP.md). Never commit real values.

## Tests

```bash
pnpm test                                    # unit tests for the frame engine
pnpm --filter @chamera/booth-api test:e2e    # checks a running booth API
```

The second command needs a separate data folder and a few variables. They are described at the top of [`apps/booth-api/scripts/e2e-check.mjs`](apps/booth-api/scripts/e2e-check.mjs).

## Documentation

The product and technical documents are in [`guide/`](guide/), written in Indonesian. Start with [architecture](guide/03-ARCHITECTURE.md), or [running the booth on a tablet](guide/RUNNING-TABLET.md).
