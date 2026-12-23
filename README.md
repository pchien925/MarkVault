# MarkVault

Upload Markdown files from a laptop or phone and read them comfortably on any screen.
Next.js 16 (App Router) · React 19 · Tailwind CSS v4 · React Query · zod. Everything is stored as files in `.data/`.

## Run it

```bash
cp .env.example .env.local   # set ADMIN_PASSWORD (at least 8 characters)
npm install
npm run dev                  # http://localhost:3000, admin at /admin
```

To open it from a phone on the same Wi-Fi, use the "Network" address that `next dev` prints.

Checks: `npm run check` (lint + typecheck + test). Production build: `npm run build`.

Deploy to a VPS with systemd + Nginx (build on Windows via Git Bash): see [docs/deploy.md](docs/deploy.md). In short: fill `scripts/deploy/deploy.env` from `deploy.env.example`, set up once with `scripts/deploy/setup-server.sh`, then run `scripts/deploy/deploy.sh` after each change.

## Public demo

`DEMO_MODE=true` opens the admin to everyone, caps storage, and **wipes `DATA_DIR` and restores the sample docs in `demo/` on every start**. It refuses to wipe a folder it did not create. Never set it on a site with real documents. Setup: [docs/deploy.md](docs/deploy.md).

## Folder access

Each folder is one of:

| Access | Meaning |
|---|---|
| **Inherit** (default) | Takes the setting of the nearest parent folder; the top level is public. |
| **Public** | Anyone with the link can read it. |
| **Private** | A password set by the admin is required. |

- Unlocking a private folder also opens its subfolders set to *Inherit*. A subfolder with its own *Private* setting needs its own password.
- Changing a folder's password locks out everyone who unlocked it with the old one.
- The admin can read everything without folder passwords.
- Images in a doc follow the access of that doc's folder.
- Locked docs and folders never show up in lists, search results or images. Their names inside a locked folder stay hidden too.

## Where the data lives (`.data/`)

```
docs.json, docs/<id>.md      docs and their content
folders.json                 folders (passwords stored as scrypt hashes)
media.json, media/<uuid>.*   images
sessions.json                admin sessions and folder unlocks
```
