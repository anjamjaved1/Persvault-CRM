# Persvault 0.2.0 verification report

Date: 1 October 2026. Incremental encrypted-backup release based on the supplied source archive (SHA256 68f568f96ff4edefc378660552d36bd4ce3fdfb9eb4e4e5ef7edc4b521db4151).

## Results

| Check | Result |
| --- | --- |
| Locked dependency install | Passed: npm ci --ignore-scripts; Node.js 24.19.0 |
| Unit suite | Passed: 26 tests, including backup round trip, cross-key image restore, tamper/wrong-passphrase rejection, malformed input, legacy cipher fixture and migration hashes |
| TypeScript | Passed: node node_modules/typescript/bin/tsc --noEmit |
| Lint of new backup code/tests | Passed: oxlint app/backup.ts app/backup-manager.tsx tests/backup.test.mjs tests/compatibility.test.mjs |
| Full project lint | Failed: 87 errors remain in existing application/components/test areas; not a clean lint release |
| Standalone production build | Passed with FOLIO_SELF_HOST=1; route-classification and large-chunk warnings remain |
| Deployment dry run | Passed using Wrangler 4.92.0 with local placeholder DB/FILES bindings; no deployment |
| Fresh local D1 migrations | Both 0000 and 0001 applied to disposable .wrangler/release-test storage |
| API integration | Passed password/PIN gating, throttling, revocation, origin checks, cross-user isolation, encrypted uploads, stale-save conflicts and backup/additive restore with persisted image decryption |
| Browser smoke check | Local sign-in/PIN flow and backup dialog render checked; download completion message shown without console errors; dialog fits 390px width |
| Browser download/file chooser | Download event wait timed out despite completion message; saved browser file not independently confirmed. File chooser restore test was interrupted by idle lock. Full browser restore remains unverified; API restore passed |
| Existing data/encryption | No real vault opened. KDF, encryption format, bindings, cookies and released SQL bytes preserved |

The first API run hit the local development proxy's Worker-restarted response. A rerun after startup completed passed. Local test accounts, databases, synthetic backup files, dependencies and caches are excluded from release archives.

## Release limits

Private staging only. Account approval/admin controls, account recovery, independent-factor MFA, per-user storage quotas and audited object cleanup remain absent. Backup import is additive, changes imported IDs, preserves the current profile and can create duplicates on repeat import. It does not reset account credentials. Memory/file limits apply; see BACKUP-RESTORE.md.

No production upgrade database copy, provider disaster-recovery drill, independent penetration test, exhaustive dependency-vulnerability review, full browser/device regression, or native installer build was performed. Dependency installation reported deprecations. Existing packages remain pinned for compatibility; no claim of current dependency security is made.

## Reproduce

- npm ci --ignore-scripts
- npm test
- npx tsc --noEmit
- npm run lint (known existing failures)
- Set FOLIO_SELF_HOST=1, then npm run build
- Run tests/security-integration.mjs only against a disposable loopback Worker with both migrations; PERSVAULT_TEST_URL defaults to http://127.0.0.1:3000 and rejects remote hosts.
- Run deployment/package-release.ps1 on Windows after verification to generate source/web ZIPs, file manifests and SHA256SUMS.txt. A release directory is never overwritten.

Remote migrations, hosting deployment and DNS changes were not performed.

## Packaged release checks

Both source and web archives passed per-file SHA256 validation with local runtime caches excluded. The packaged source passed all 26 unit tests. The packaged web release passed npm ci --ignore-scripts and its own Wrangler deployment dry run using synthetic resource IDs; no real resource was contacted for deployment.

The web tooling dependency audit reported 6 vulnerabilities: 5 high and 1 low. Affected packages in the Wrangler 4.92.0 development/deployment chain are wrangler, miniflare, sharp, undici, ws and esbuild. npm reports Wrangler 4.146.0 as the available remediation path; that upgrade has not been applied or compatibility-tested in this release. Do not treat this release as security-approved. The source dependency tree has not received an exhaustive audit. No automatic audit --force changes were made.
