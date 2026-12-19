# Universal Retail Smart Billing — Multi-user Setup

## Included files
- `index.html` — app with email/password and Google signup/login, account linking, logout
- `firebase-config.js` — Firebase Web App configuration
- `database.rules.json` — per-user Realtime Database security rules
- `manifest.json`, `icon-192.png`, `icon-512.png` — installable PWA identity
- `service-worker.js` — app-shell caching only; Firebase/private data is not cached
- `version.json` — build metadata

## Firebase setup (required)
1. Firebase Console → Authentication → Sign-in method → enable **Email/Password** and **Google**. For Google, select a support email and save.
2. Authentication → Settings → Authorized domains: add `somnathgarain193-coder.github.io` (and any custom domain). Do not include `https://` or a path.
3. Realtime Database → Rules: publish the latest contents of `database.rules.json`. These rules include `phoneRegistry` permissions and a one-time initial `userProfile` write required for account registration. Committing this file alone does not update Firebase Console; publish the JSON there as well.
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

## Google Login and existing accounts

- Google Login creates/signs into a Firebase account using Google. If the same email already belongs to an Email/Password account, the app asks the user to sign in with that existing password and then links Google to the same UID.
- This flow does not merge two already-existing different Firebase UIDs. If Google reports that the credential is already in use by another UID, stop and contact support; do not create a replacement account.
- A different Google email does not prove the same person or mobile number. Mobile OTP identity matching and first-year-discount enforcement are separate features and are not secured by Google Login alone.
