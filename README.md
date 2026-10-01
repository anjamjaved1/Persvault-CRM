# Persvault 0.2.0 — encrypted backup release

This release adds encrypted backups and additive restore to the existing application. It remains a private staging release. No hosting deployment or DNS change is part of this delivery.

## What changed

- Encrypted backup downloads include saved category templates, records, profile data and every referenced document image.
- Backups use an independent passphrase (12 characters minimum), a random salt, PBKDF2-SHA-256 at 600,000 iterations and AES-256-GCM. The versioned envelope contains no authentication proof.
- Restore decrypts and validates before presenting counts for explicit confirmation. It appends categories and entries with fresh IDs, remaps parent and attachment references, and encrypts images with the current vault key. Existing records and the current profile are retained; importing twice creates duplicates.
- The current server vault-size limit is checked before uploading. Failed uploads trigger best-effort cleanup of newly assigned object keys. After a save request, files are retained if the response is uncertain; sign in again and inspect before retrying.
- Legacy key derivation, session cookie names, bindings and both released SQL migrations are unchanged.
- Fixed encryption-vector and migration-integrity tests protect compatibility.

## Start locally

Requires Node.js >=22.13.0; verified runtime: Node.js 24.19.0.

```
npm ci --ignore-scripts
npm test
npx tsc --noEmit
```

Build the standalone Cloudflare Worker with `FOLIO_SELF_HOST=1` in the environment and `npm run build`. See CLOUDFlARE-DEPLOYMENT.md for resource configuration. Do not apply remote migrations or deploy until separately authorized. Existing DB and FILES identities must be retained.

## Limitations

This does not implement account recovery, admin approval, independent-factor MFA, total account storage quotas or signed native installers. The original account password and PIN are still required to unlock that account. A backup passphrase unlocks a backup only; it can import saved contents into another unlocked vault.

Backup content is limited to 32 MB (including base64 image encoding); accepted backup files are limited to 64 MB. The browser holds decrypted content in memory during the operation. Closing or locking the vault cancels further work where possible. Failed network cleanup can leave encrypted orphan files. Do not delete storage objects without checking references.

Read BACKUP-RESTORE.md and VERIFICATION-REPORT.md before use. Human-readable CSV, Excel and PDF exports are separate and contain plaintext.
