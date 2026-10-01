**0.2.0 update:** Encrypted backup and additive import are now implemented; see BACKUP-RESTORE.md and VERIFICATION-REPORT.md. Statements below about the older release lacking backup import are superseded. Account password/PIN recovery is still absent. No deployment is authorized by this document.

# Persvault: Cloudflare deployment, step by step

Prepared 28 September 2026. These steps are for YOUR Cloudflare account, not for changing the existing GPT Sites preview. No deployment has been performed on your behalf.

## 1. Choose the route

Use **Persvault-Web.zip** for the prebuilt web release. Use **Persvault-Source.zip** when you need to edit/rebuild the application. Both target Cloudflare Workers + D1 + private R2. Do not upload dist/client alone to Pages, cPanel or an FTP host: authentication, saving and images require the Worker and bindings.

A generic VPS would require adapting the Cloudflare-specific database and object-storage interfaces. That adapter, Docker service and VPS deployment are not provided. GitHub, GitLab and Vercel accounts are not required for the command-line route below.

## 2. Prepare your computer and account

1. Install Node.js 24 LTS with npm from https://nodejs.org/ . The project's declared minimum is 22.13; this delivery was checked on Node 24.
2. Extract ONE ZIP into a normal local folder. Do not run it from inside the ZIP.
3. Open a terminal in the extracted Persvault-Web or Persvault-Source folder.
4. Run `node --version` and `npm --version` to confirm installation.
5. In Windows PowerShell, use `npm.cmd` / `npx.cmd` instead of npm/npx if script execution policy blocks their .ps1 launchers. No security-policy change is necessary.

```sh
npm ci
npx wrangler login
npx wrangler whoami
```

Choose the Cloudflare account that contains your intended database/domain. Check current Workers, D1 and R2 plan allowances, billing requirements and usage limits in your own account before proceeding. No particular free-tier entitlement is assumed.

## 3. Select D1 and create private image storage

You previously created a database. Find it in Cloudflare D1 and record its exact NAME and UUID. Use it only if it is the intended Persvault database. Back up a populated database first. A database created outside this app may have incompatible tables.

Only if no suitable database already exists:

```sh
npx wrangler d1 create persvault-crm-db
```

Create an R2 bucket, or reuse your existing dedicated private Persvault bucket:

```sh
npx wrangler r2 bucket create persvault-documents
```

Keep public access disabled. Record its exact name. D1 stores encrypted records; R2 stores encrypted images. Both are required for the full application.

## 4. Fill in deployment.settings.json

Enter workerName, databaseName, databaseId and documentBucketName. Initially set customDomain to an empty string if testing on workers.dev, or supply your real application hostname if you have already arranged access protection there. The full key-by-key reference is CONFIGURATION.md. Never paste account tokens into this file.

## 5A. Prebuilt WEB package

```sh
npm run configure
npm run check
```

Configure writes dist/server/wrangler.deploy.json. Check is a Wrangler deployment dry run: it does not deploy or migrate a remote database. Read the output and inspect the generated bindings. Placeholder IDs are rejected by configure.

When ready, apply migrations and deploy deliberately:

```sh
npm run migrate
npm run deploy
```

`migrate` changes the selected REMOTE D1 database. `deploy` publishes the Worker. Review any confirmation prompts. They are separate commands to make the database change explicit. Copy the exact HTTPS URL returned by Wrangler.

## 5B. Editable SOURCE package

After filling its settings file:

```sh
npm test
npm run hosting:prepare
npx wrangler deploy --dry-run --config dist/server/wrangler.selfhost.json
```

The prepare helper builds without Sites integration and creates the independent hosting configuration. It does not migrate or publish remotely. Inspect the generated domain, database ID and R2 bucket, then:

```sh
npx wrangler d1 migrations apply DB --remote --config dist/server/wrangler.selfhost.json
npx wrangler deploy --config dist/server/wrangler.selfhost.json
```

For later approved updates, `npm run hosting:deploy` combines a fresh build, remote migrations and deployment. It is NOT a preview-only command.

## 6. Add your domain

1. Ensure the domain is active in the intended Cloudflare account and you control its DNS.
2. Choose a hostname such as vault.yourdomain.com. Do not overwrite an existing website hostname without checking its use.
3. Set customDomain to that hostname, without https:// or a path.
4. Regenerate configuration (WEB: `npm run configure`; SOURCE: `npm run hosting:prepare`).
5. Deploy using the matching generated configuration from step 5.
6. Verify Cloudflare has provisioned the Custom Domain and HTTPS certificate. Resolve conflicting DNS records deliberately, not by deleting unrelated records.
7. Establish a private access policy for the application. Confirm a signed-out, non-allowed visitor is rejected, and alternate Worker/preview hostnames do not bypass it.

The helpers disable workers.dev when customDomain is set. Check the dashboard for preview URL exposure as well. Application sign-in alone is not an approval system: registration is open in this release.

## 7. Test before storing real data

Use disposable accounts and fictional entries. Do not screenshot genuine credentials.

- Register two accounts with different email addresses; use strong distinct passwords and PINs.
- Verify wrong-password and wrong-PIN rejection, logout and two-minute idle locking.
- Add entries in Contacts, Documents, Bank accounts and My Websites; save, reload and sign in again.
- Confirm category arrows, subcategory tabs, editing, custom fields, contextual placeholders, search and copy/hide controls.
- Upload a harmless test image, save, reopen, hide/show and download it. Confirm a different user cannot fetch it.
- Test CSV, Excel and PDF exports. Exports include readable field values even if hidden onscreen. Image binaries must be downloaded separately.
- Try desktop and mobile browsers, account isolation and a stale save from a second tab.
- Test network loss without real data. The app does not support offline vault editing.

Do not regard passing these checks as a professional security audit. Read VERIFICATION-REPORT.md before wider use.

## 8. Updates, backup and rollback

Keep the same Worker name, D1 ID and R2 bucket for an in-place update. Back up before applying migrations. For WEB, export D1 with:

```sh
npx wrangler d1 export DB --remote --config dist/server/wrangler.deploy.json --output persvault-backup.sql
```

For SOURCE, substitute wrangler.selfhost.json. Treat the SQL file as sensitive: it contains identities, authentication verifiers and encrypted vaults. Also back up the private R2 objects, preserving their original keys, using an authenticated R2/S3 backup tool and separately protected credentials. Test a paired restore in an isolated staging environment before relying on it.

Retain previous code packages and configurations. Rolling back a Worker version does not reverse D1 migrations or restore R2 objects; assess schema compatibility before a rollback. Never blindly replay migration 0000 against an existing database. Wrangler tracks applied migrations.

There is no supported in-app encrypted backup import. Moving GPT Sites users to another Cloudflare deployment requires a separately planned D1 AND R2 migration; these ZIPs contain no user data and no access to Sites-managed resources.

## 9. Native and installable apps

The web app can be installed through supported browser install/Add to Home Screen actions. This does not create store-ready native binaries.

The SOURCE package includes native/ Tauri source. Set nativeAppUrl to your deployed HTTPS URL and set nativeIdentifier and nativeAppName, then run:

```sh
npm run native:configure
cd native
npm ci
npm run tauri -- info
```

Desktop: `npm run build` on the target operating system. Android: `npm run android:init`, then `npm run android:build`. iOS: `npm run ios:init`, then `npm run ios:build` on a Mac with Xcode. Rust and platform build tools are required, and signing/store accounts are your responsibility. These native targets were not compiled or device-tested for this delivery. Android-based Huawei devices may use an appropriate Android build; HarmonyOS NEXT needs a separate native port. Access-gateway login, downloads, uploads and clipboard must be tested in each native webview.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Invalid database ID | Copy the real D1 UUID, not the Cloudflare account ID or database name |
| No such table / login storage error | Apply both migrations to the correct DB binding, then redeploy |
| Images fail but records save | FILES must point at the correct private R2 bucket; check sign-in/session and image limits |
| 403 on saves | Use the canonical HTTPS hostname; a reverse proxy must not alter origin/host inconsistently |
| Too many attempts | Stop retrying and wait 15 minutes; do not disable rate limits |
| New domain shows an empty account database | A new host does not automatically migrate the old D1/R2 resources |
| Password/PIN forgotten | No recovery exists; do not overwrite authentication values expecting encrypted data to unlock |
| File-size or vault limit | Reduce oversized icons/records; images have separate documented limits |
| npm cannot download a dependency | Check network/registry access; keep the lockfile and do not casually upgrade dependencies |
| Source dev server has no tables | Use isolated local migrations/test storage; do not point a development server at real user data |

## Official references

- [Worker deployment and dry run](https://developers.cloudflare.com/workers/wrangler/commands/workers/)
- [D1 commands and migration handling](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
- [R2 command-line setup](https://developers.cloudflare.com/r2/get-started/cli/)
- [R2 public access controls](https://developers.cloudflare.com/r2/buckets/public-buckets/)
- [Worker Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

