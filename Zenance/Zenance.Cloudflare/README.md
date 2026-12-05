# Zenance Cloudflare API foundation

This project contains same-origin Cloudflare Pages Functions. Pages Functions run on Cloudflare Workers, so the static Blazor WebAssembly app and finance API can share one origin without adding CORS or exposing D1 to the browser. The browser never connects directly to D1.

## GitHub deployment

The repository workflow at `.github/workflows/deploy-cloudflare-pages.yml` builds the .NET 10 client, type-checks the Functions, and deploys to the `zenance` Pages project when changes reach `main`. Pull requests run the build and type-check only; they never deploy.

Create the Pages project once from this directory using your authorized PowerShell login:

```powershell
npx wrangler pages project create zenance --production-branch main
```

This creates a Direct Upload Pages project so GitHub Actions can deploy it. Do not select Git integration: the repository workflow handles deployment. Before deploying, enable Cloudflare Access for the Pages hostname and configure its single-email Allow policy and required Pages runtime variables as described below.

In GitHub, open **Settings > Secrets and variables > Actions** and add:

- `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID.
- `CLOUDFLARE_API_TOKEN`: a narrowly scoped token for the selected Cloudflare account. Start with **Account > Cloudflare Pages > Edit** and **Account > D1 > Read** permissions. Do not use the Global API Key, put tokens in repository files, or share them in chat.

The workflow needs these secrets before a deployment can run. After the Pages project is created, enable Access, configure the Pages runtime variables, add both GitHub Actions secrets, then push the source to GitHub. The workflow deploys only from `main`. The first deployment should occur only after Access is enabled; until then the finance API continues to fail closed.

## Local development

From this directory, in PowerShell:

```powershell
npm install
dotnet publish ..\Zenance.Client\Zenance.Client.csproj -c Release -o ..\Zenance.Client\bin\cloudflare-publish
npm run db:local
npm run dev
```

The site is served at `http://localhost:8788`. `/api/health` is intentionally public for a basic liveness check. All other API routes fail closed until Cloudflare Access is configured. Do not add a local bypass or real credentials to the repository.

The API requires these Cloudflare Pages variables: `ACCESS_TEAM_DOMAIN` (the HTTPS Access team issuer), `ACCESS_AUD` (the app's Access audience tag), and `ACCESS_ALLOWED_EMAIL` (the one permitted email address). Configure them in Cloudflare Pages settings after creating the Pages project; do not commit their values or paste them into chat. API authorization verifies the Access JWT signature, issuer, audience, expiration, and allowlisted email. Until these values are configured, finance API routes return 503; missing or invalid login assertions are rejected.

A paid custom domain is not required for this setup. Cloudflare Pages documents Access protection for the built-in `*.pages.dev` domain. After creating the Pages project, go to **Workers & Pages > your project > Settings > Enable access policy**, then use **Manage** to configure the Access app for the production Pages hostname. Set an **Allow** policy for only your own email address; Access denies other visitors by default. Keep preview deployments protected too. See [Cloudflare's Pages Access setup](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain).

Copy the Access application's issuer/team domain and audience tag into the Pages project's production environment variables listed above. Enter your own email as `ACCESS_ALLOWED_EMAIL`. Do not add any bypass policy. After signing in, the client provides account and credit-limit management, bank transactions, credit purchases and payments, pay-period earnings, and expense tracking. Writes use same-origin Pages Functions and are validated server-side; the browser never connects directly to D1. Verify the app in a private browser window: Access should require sign-in, your account should be allowed, other accounts should be denied, and finance data should appear only after authentication. Cloudflare Access is the cloud sign-in provider; local ASP.NET Identity accounts and passwords are not used by this client.

## API data conventions

Money is represented as integer cents; dates are ISO `YYYY-MM-DD`; pay-period half is `1` or `2`. Endpoints are under `/api`: accounts, transactions, credit-transactions, pay-periods, and expenses. The client supports account creation and credit-limit changes; deposits, withdrawals, purchases, and transfers; credit purchases and payments; pay-period creation and earnings updates; and expense creation, editing, payment, reversal, deletion, and copying from the previous period. All writes are server-side validated, and ledger debits and credit charges are guarded against insufficient balance/credit in SQL. Account deletion and bank-transaction editing/deletion are not currently exposed by the API or client.

## SQLite backup and restore

Run from this directory with Node.js 22.5 or newer:

```powershell
npm run db:backup
```

This uses SQLite's online backup API to create a timestamped copy under `..\Zenance.Web\backups`, then checks SQLite integrity, foreign keys, table row counts, and a SHA-256 checksum. It opens the source database read-only and does not print record contents. The backup folder is ignored by Git.

To verify an existing backup without changing it:

```powershell
node .\scripts\backup-sqlite.mjs --verify "C:\\full\\path\\to\\zenance.db.backup"
```

To restore, first stop Zenance.Web and preserve the current `zenance.db` as a separate backup. Verify the chosen `.db.backup` with the command above, copy it to a temporary file beside `zenance.db`, verify that temporary file, and only then replace `zenance.db`. Keep the pre-restore copy until the app has been checked. Never restore over the only copy of the database.

The `0001_initial_schema.sql` migration is applied to the remote D1 database. Finance data was imported on 2026-12-05 from a locally validated insert-only SQL export. Remote finance table counts match the local source, and relationship checks found no orphaned references. ASP.NET Identity tables were deliberately excluded. The local SQLite database remains unchanged.

## Finance-data migration and recovery

The exporter reads local SQLite in read-only mode, validates integrity and foreign-key relationships, converts decimal-text amounts to integer cents exactly, maps enum values, and preserves IDs and relationships. Generated SQL contains private finance data, consists only of `INSERT` statements, and is written under the Git-ignored `..\\Zenance.Web\\backups` folder. Never commit or share the generated export.

To prepare and verify a future export:

```powershell
npm run db:export:check
npm run db:export:prepare
```

Do not re-run the import file against the migrated database. It is not idempotent and duplicate inserts can fail. For later migrations, create a new reviewed migration or restore from a verified backup; never delete or overwrite remote data as an ad-hoc retry.

A fresh verified local backup was created immediately before the import. Create future backups with `npm run db:backup`; verify one with `node scripts/backup-sqlite.mjs --verify <backup-path>`. The local database is the original source of record unless and until the cloud app is fully tested and the user deliberately switches over.
