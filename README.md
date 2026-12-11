# MailBox

[![CI](https://github.com/Baptiste-baba/mailbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Baptiste-baba/mailbox/actions/workflows/ci.yml)

Self-hosted, AI-first email client for Gmail and Outlook. One instance serves one user.

> Under construction: not usable yet.

## Installation

MailBox runs with Docker Compose: PostgreSQL, the api (which also serves the web app) and the worker.
The images are published on the GitHub container registry, for amd64 and arm64; the source code is
not needed.
1. In an empty folder, download `compose.yaml` and the configuration template:

   ```bash
   curl -fsSLO https://raw.githubusercontent.com/Baptiste-baba/mailbox/main/compose.yaml
   curl -fsSL -o .env https://raw.githubusercontent.com/Baptiste-baba/mailbox/main/.env.example
   ```

2. Fill in `.env`. Generate the database password with `openssl rand -hex 32` and the secret key
   with `openssl rand -base64 32`, and keep a copy of that key outside the machine. Set `MAILBOX_URL`
   to the HTTPS address you will open the app at (see below). Keep the database folder on an SSD,
   and the backup folder on another disk when the machine has one.
3. Create both folders, and give the backup folder to the user the worker runs as:

   ```bash
   mkdir -p data/database data/backups
   sudo chown 1000:1000 data/backups
   ```

4. Start everything with `docker compose up --detach`.

The app then listens on `127.0.0.1:3000` (or `MAILBOX_PORT`), reachable from the machine itself
only. Put an HTTPS endpoint in front of it to reach it from other devices, such as the Tailscale
container below, and open the app at the address set in `MAILBOX_URL`. Passkeys are tied to the
host name of that address: changing it later stops every passkey from working.

Each service has a memory and CPU limit (1.4 GB of memory in total, 1.5 GB with Tailscale) and
restarts on its own after a failure. The api, the worker and Tailscale run without any Linux
privilege, the api and the worker on a read-only filesystem.
With a mailbox of 10,000 mails, the api and the worker each use about 70 MB of memory at rest, the
worker up to 130 MB while it copies a mailbox, and the database takes about 80 MB of disk.

### Its own address on a tailnet

With [Tailscale](https://tailscale.com), the app can join your tailnet as a machine of its own,
named `mail`: your devices open it at `https://mail.<your-tailnet>.ts.net`, with a valid HTTPS
certificate, and no one outside the tailnet can reach it. Tailscale need not be installed on the
machine: it runs in a container of MailBox. Before starting the app for the first time:
1. In the Tailscale admin console, on the DNS page, enable MagicDNS and HTTPS certificates, and note
   the name of your tailnet (`<your-tailnet>.ts.net`).
2. In `.env`, set `COMPOSE_PROFILES=tailscale` and `MAILBOX_URL=https://mail.<your-tailnet>.ts.net`.
3. Create the folder holding the identity of the machine on the tailnet, for the user the container
   runs as:

   ```bash
   mkdir -p data/tailscale
   sudo chown 1000:1000 data/tailscale
   ```

4. Start everything with `docker compose up --detach`, then run `docker compose logs tailscale`: its
   last lines show a link, to open within 10 minutes, to sign in to Tailscale and add the machine to
   your tailnet. Past that, the container starts again with a new link.
5. In the admin console, on the Machines page, open the menu of `mail` and choose "Disable key
   expiry". Otherwise Tailscale signs the machine out after 180 days, and the app stays out of reach
   until you sign it in again.

The first visit takes a few seconds, while Tailscale gets the certificate. If your tailnet already
has a machine named `mail`, Tailscale names this one `mail-1`: set `MAILBOX_URL` to match, and run
`docker compose up --detach` again before creating your account.

### Creating your account

On its first start, the app asks for a setup code, which only whoever runs the server can read: the
api writes it to its logs, valid for an hour. Restarting the api (`docker compose restart api`)
writes a new one.

```bash
docker compose logs api | grep "setup code"
```

Then choose a username and a password, set up an authenticator app (the one of your password
manager, Google Authenticator or any other app showing 6-digit codes) and keep the ten recovery
codes somewhere safe. Signing in asks for the password and a code of the app; a recovery code works
once in place of the app, and asks to set up a new one. Setting up a new app signs out every other
device and removes every passkey, in case one of them was lost. A session lasts 30 days after its
last use.

Once signed in, add passkeys in Réglages › Sécurité: a passkey signs in on its own, unlocked with
Face ID, Touch ID or your password manager, from the sign-in button or the suggestions of the
username field. Adding or removing one asks to confirm who you are again, unless you signed in
less than ten minutes ago. Passkeys work at the address set in `MAILBOX_URL` only.

Sessions only work over HTTPS, such as `tailscale serve` gives, or on `localhost`.

### Connecting Gmail

Google has no shared MailBox application: each installation reads Gmail through its own OAuth
client, created once in Google Cloud, free of charge. MailBox only asks Google for the right to
read mail.

Google calls "Personal mode" a client that works for the account that created it and for no other:
it needs no review by Google, shows no warning when you connect, and its access does not expire.
Signed in to Google with the account whose mail you want to read:
1. Open the [Personal mode onboarding](https://console.cloud.google.com/auth/overview/personal)
   page of the Google Cloud console.
2. Leave "Create a new project" selected, and choose the application type **Web application**.
3. Under "Authorized redirect URIs", add the address of `MAILBOX_URL` followed by
   `/mailbox-connection`, such as `https://mail.your-tailnet.ts.net/mailbox-connection`.
4. Accept the user data policy, then Continue. Copy the client ID and the client secret right away:
   Google shows the secret in full only once.
5. Enable the Gmail API in the project just created: menu › APIs & Services › Library, open
   "Gmail API", then Enable.
6. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, then apply with
   `docker compose up --detach`.

Google may take from five minutes to a few hours to apply a change made to the client. The redirect
address must match `MAILBOX_URL` exactly: after changing one, change the other.

Once a mailbox is connected in Réglages › Boîtes mail, the worker copies its mail in the background,
most recent first, leaving out spam, the bin and drafts. Google lets a mailbox be read at about 80
mails a minute: count two hours for 10,000 mails. The copy picks up where it stopped after a
restart, and the mails already copied can be read meanwhile.

From then on, the worker asks Google every minute what changed in the mailbox: new mail, mail
read, archived, filed or deleted there shows in MailBox within a minute or two, without reloading
the page. A change made to many mails at once, such as marking thousands of them as read, is read
at the same pace of about 80 mails a minute; mail that arrives meanwhile shows first. Google keeps
about a week of these changes: after a longer stop of the server, the mailbox is copied again from
the start, which takes as long as the first time.

As such a client serves one Google account, an installation connects the mailbox of one Google
account for now. With a Google Workspace account, the administrator of the domain may have to allow
the app first.

### Lost access

Without the password, or without both the authenticator app and the recovery codes, reset the
access from the server. This erases the password, the authenticator app, the passkeys, the
recovery codes and every session, keeps mailboxes and mail, and prints a new setup code:

```bash
docker compose exec api node dist/reset-auth.js
```

Changing `MAILBOX_SECRET_KEY` makes the stored authenticator secret unreadable: reset the access
afterwards.

### Updating

`MAILBOX_VERSION` chooses what to run: `main` follows every validated change, a version number such
as `0.1.0` stays on that release. To update, pull the new images and recreate the containers, either
with the update button of a Docker interface or with:

```bash
docker compose pull && docker compose up --detach
```

Database migrations run on their own when the api starts. Every image is also tagged
`sha-<commit>`, to go back to an exact earlier version.

## Configuration

Services read their configuration from environment variables, validated at startup: a missing or
invalid variable stops the service with an explicit message. With Docker Compose, `compose.yaml`
sets them from `.env`; the table below matters to run a service on its own.

| Variable               | Used by     | Required | Default     | Purpose                                                        |
| ---------------------- | ----------- | -------- | ----------- | -------------------------------------------------------------- |
| `DATABASE_URL`         | api, worker | yes      |             | PostgreSQL connection string (`postgres://…`)                  |
| `MAILBOX_SECRET_KEY`   | api, worker | yes      |             | 32 bytes in base64 encrypting the secrets kept in the database |
| `MAILBOX_URL`          | api         | yes      |             | HTTPS address the app is opened at (`http` for `localhost`)    |
| `API_HOST`             | api         | no       | `127.0.0.1` | Address the api listens on (`0.0.0.0` inside a container)      |
| `API_PORT`             | api         | no       | `3000`      | Port the api listens on                                        |
| `WEB_DIRECTORY`        | api         | no       |             | Built web app (`apps/web/dist`) to serve; unset, API only      |
| `GOOGLE_CLIENT_ID`     | api, worker | no       |             | OAuth client of this installation at Google, to connect Gmail  |
| `GOOGLE_CLIENT_SECRET` | api, worker | no       |             | Secret of that client; set both, or neither                    |
| `BACKUP_DIRECTORY`     | worker      | yes      |             | Folder receiving the nightly database backups                  |
| `WORKER_HEALTH_PORT`   | worker      | no       | `3001`      | Port of the worker health check, bound to loopback only        |
| `TRUSTED_PROXIES`      | api         | no       |             | Proxies whose `X-Forwarded-For` names the device (see below)   |
| `LOG_LEVEL`            | api, worker | no       | `info`      | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` |
| `TZ`                   | worker      | no       | `UTC`       | Time zone, e.g. `Europe/Paris`; sets the hour of the backup    |

`TRUSTED_PROXIES` lists addresses, subnets (`172.16.0.0/12`) or the names `loopback`, `linklocal`
and `uniquelocal`, separated by commas. Failed sign-ins slow down the device that made them, known
from the `X-Forwarded-For` header of these proxies only; `compose.yaml` trusts the local HTTPS
endpoint in front of the api. Unset, every request counts as coming from the same device. Never
trust an address from which anyone else can reach the api: they could pose as any device.

Both services answer `GET /health` with `200` when they can reach the database, `503` otherwise.

## Web app

With `WEB_DIRECTORY` set, the api serves the web app on every address outside `/api` and `/health`,
under a strict Content Security Policy. The app installs as a PWA (home screen on a phone, app
window on a computer) and opens offline; browsers only allow this over HTTPS, so put the api behind
an HTTPS endpoint such as `tailscale serve`. A new version applies the next time the app is opened.

The app arranges itself to the size of its window, whatever the device. Narrower than 768 px, it
shows one screen at a time, the list first, with the sidebar in the ☰ menu and "Nouveau mail"
floating at the bottom right. Lower than 500 px, as on a phone turned sideways, it shows the list
beside the open mail. Larger, it shows the sidebar, the list and the mail side by side.

To install it on a phone, open the address set in `MAILBOX_URL`, then:
- on an iPhone, in Safari: Share › Add to Home Screen;
- on Android, in Chrome: ⋮ › Add to home screen, then Install.

## Reading mail

A mail shows as its sender designed it, on a white sheet whatever the theme. Its HTML is cleaned of
anything that could run, then shown in a frame of its own, where no script runs and nothing remote
loads but images; its links open in a new tab of the browser. A mail wider than the reading pane is
shrunk to fit it, never cut: nothing scrolls sideways. Images attached to the mail itself are not
shown yet.

The remote images of a mail load as soon as it opens, straight from the servers they are on, over
HTTPS only, never plain `http`: a mail cannot have the browser call a device of the local network,
which seldom has a valid certificate. Whoever holds these images may thus learn that the mail was
opened and when, from which network (its public IP address) and with which browser, and, where the
browser lets third-party cookies through, recognise the device from its visits to their sites. They
learn nothing of the address of MailBox.

In Safari, the keyboard shortcuts stop working once a mail is clicked, until something else in the
app is: Safari runs no code at all in the frame of a mail.

## Docker images

One `Dockerfile` builds both services. CI publishes them on every change to `main` and on every
version tag. To try a change locally, `compose.build.yaml` builds them from the sources:

```bash
docker compose --file compose.yaml --file compose.build.yaml up --build
```

The api image also serves the web app. The worker image includes `pg_dump` 18 for the backups. Both
run as the unprivileged `node` user (uid 1000): the backup folder mounted into the worker must be
writable by that user.

## Mac app

The Mac app (macOS 13.3 or later) carries the web app inside itself. It is not signed yet: open it
the first time with right-click, then Open. Its window narrows down to 360 px, where the app shows
one screen at a time, as on a phone.

Building it needs Rust through rustup (the version, pinned in
`apps/desktop/src-tauri/rust-toolchain.toml`, installs itself on first use) and the Xcode command
line tools. `pnpm desktop:build` produces
`apps/desktop/src-tauri/target/release/bundle/macos/MailBox.app`, to copy into Applications.

## Backups

Every night at 3 a.m. (in the `TZ` time zone), the worker dumps the database into
`BACKUP_DIRECTORY` as `mailbox-<UTC date>.dump` (PostgreSQL custom format, compressed, readable by
its owner only). The 7 most recent backups are kept; older ones are deleted only after a new backup
succeeds. A night missed while the machine was off is caught up once at the next start. With 10,000
mails, a backup weighs about 30 MB.

Keep this folder on a disk that is itself backed up: a copy on the same disk does not survive the
disk. Mails stay on Gmail and Outlook either way; a backup spares a full resynchronisation and keeps
what only exists locally (settings, account connections, AI results already paid for).

To restore, stop the api and the worker, then run `pg_restore` 18 or later:

```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" /path/to/mailbox-20261024T010000Z.dump
```

## Development

Requirements: Node.js 26 (version pinned in `.nvmrc`), pnpm 12, Docker, and the PostgreSQL 18
client tools (`pg_dump`, `pg_restore`; on macOS: `brew install libpq`).

```bash
nvm use
pnpm install
pnpm --filter @mailbox/ui exec playwright install --only-shell chromium
pnpm dev
```

The third command downloads the Chromium in which the interface components are tested; run it
again after an upgrade of Playwright.

`pnpm dev` starts a local PostgreSQL in Docker (port `5433`, see `compose.dev.yaml`), then with live
reload the web app on `http://localhost:5173`, the api on `http://127.0.0.1:3000` and the worker
(health check on port `3001`). Local backups land in `.backups/`. Development and test settings
live in `.env.development` and `.env.test`; they only hold local values.

To connect Gmail in development, follow "Connecting Gmail" with
`http://localhost:5173/mailbox-connection` as the redirect address, and write `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` to `.env.development.local` at the root of the repository: Git ignores that
file, and the api and the worker read it on top of `.env.development`.

`http://localhost:5173/design.html` shows every design token and interface component in both
themes. It exists in development only.

To try the app on a phone, serve it over HTTPS: a phone signs in and installs the app over HTTPS
only. With `pnpm dev` running for the database and the worker, build the app and start a second api
that serves it, at an address of your Tailscale network:

```bash
pnpm build
API_PORT=3100 WEB_DIRECTORY=apps/web/dist TRUSTED_PROXIES=loopback \
  MAILBOX_URL=https://<machine>.<tailnet>.ts.net:8443 \
  node --env-file .env.development apps/api/dist/main.js
tailscale serve --bg --https=8443 3100
```

Then open that address on the phone and sign in with your password and a code: passkeys created on
`localhost` do not work at another address. To try a change, run `pnpm build` again and restart that
api; an installed app takes the new version the next time it opens. To stop serving it, run
`tailscale serve --https=8443 off`.

| Command              | Purpose                                                                               |
| -------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`           | Start the local database and every service in watch mode                              |
| `pnpm build`         | Build every package, the Mac app excepted                                             |
| `pnpm typecheck`     | Type-check every package                                                              |
| `pnpm lint`          | Lint and check formatting (Biome)                                                     |
| `pnpm lint:fix`      | Apply formatting and safe lint fixes                                                  |
| `pnpm test`          | Start the local database, then run the unit, integration and component tests (Vitest) |
| `pnpm db:generate`   | Write a migration from the Drizzle schema (`packages/db/src/schema`)                  |
| `pnpm db:migrate`    | Apply the migrations to the local database                                            |
| `pnpm db:start`      | Start the local database only                                                         |
| `pnpm desktop:dev`   | Start the Mac app on the development web app, with live reload                        |
| `pnpm desktop:build` | Build the Mac app                                                                     |

## License

[GNU Affero General Public License v3.0](LICENSE).
