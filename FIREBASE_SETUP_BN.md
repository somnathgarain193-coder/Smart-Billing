# Universal Retail Smart Billing — Multi-user Setup

## Included files
- `index.html` — app and email/password signup, login, logout
- `firebase-config.js` — Firebase Web App configuration
- `database.rules.json` — per-user Realtime Database security rules
- `manifest.json`, `icon-192.png`, `icon-512.png` — installable PWA identity
- `service-worker.js` — app-shell caching only; Firebase/private data is not cached
- `version.json` — build metadata

## Firebase setup (required)
1. Firebase Console → Authentication → Sign-in method → enable **Email/Password**.
2. Authentication → Settings → Authorized domains: add the exact Netlify hostname (for example `your-site-name.netlify.app`; do not include `https://` or a path).
3. Realtime Database → Rules: publish the contents of `database.rules.json`.
4. Confirm `databaseURL` in `firebase-config.js` exactly matches the Realtime Database URL shown in Firebase Console.
5. Deploy every file in this ZIP to the site root over HTTPS.

## Multi-user data isolation
Every authenticated account reads and writes only `/users/{its-own-auth-uid}/`. The legacy `/admins/{uid}` path is readable/writable only by that same authenticated UID to allow the previous admin account to migrate its old cloud data on first login. New accounts do not receive access to another account's shop data.

## Login troubleshooting
- `auth/unauthorized-domain`: add the Netlify hostname under Authentication → Settings → Authorized domains.
- `auth/operation-not-allowed`: enable Email/Password provider.
- `auth/network-request-failed`: check internet, browser network restrictions, and Firebase service availability.
- `PERMISSION_DENIED`: publish the supplied Realtime Database Rules and verify the app's database URL.

## Important
- Public signup means anyone can create an account; it does not grant access to another user's data.
- Do not upload passwords, OTPs, service-account JSON files, or private credentials. Firebase web config values are client-side identifiers; security is enforced by Authentication and Database Rules.
- This package has been syntax/structure checked, but live sign-up/login against your Firebase project must still be tested after deployment.
