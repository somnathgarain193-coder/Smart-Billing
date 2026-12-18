# Support System Setup

The `support-system` branch adds:
- In-app support ticket creation and ticket history.
- User/admin reply threads.
- Admin ticket status changes (Pending, In Progress, Resolved, Closed).
- WhatsApp Support at +91 9239604178.

## 1. Publish the Realtime Database rules

1. Open Firebase Console and select the Universal Retail Security project.
2. Open Realtime Database -> Rules.
3. Replace the rules with the complete contents of `database.rules.json` from this branch.
4. Publish the rules.

Do not publish only part of the rules. Existing per-user shop data permissions are retained.

## 2. Enable the Admin Support Dashboard securely

The Admin Support Dashboard is intentionally hidden unless the signed-in account has the Firebase custom claim `admin: true`. The Realtime Database rules enforce the same claim. A client-side UID or a value stored by a user in the database is not trusted as an admin role.

A trusted project owner must assign the claim using the Firebase Admin SDK from a secure server or trusted local environment:

```js
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

initializeApp({ credential: applicationDefault() });

// Replace with the actual Firebase Authentication UID of the owner/admin account.
const adminAuth = getAuth();
const adminUser = await adminAuth.getUser("YOUR_ADMIN_UID");
await adminAuth.setCustomUserClaims("YOUR_ADMIN_UID", {
  ...adminUser.customClaims,
  admin: true
});
console.log("Admin claim assigned.");
```

Use a trusted Google Cloud environment authenticated as a project administrator, or another approved Admin SDK credential setup. Never put service-account keys in this repository, browser code, or a public GitHub file. After assigning the claim, sign out and sign in again (or refresh the ID token) so the app receives the updated claim.

To remove admin access, set the user's custom claims to the required remaining claims without `admin: true`, using the Admin SDK.

## 3. Verify

1. Sign in as a normal shop user and create a test ticket.
2. Confirm that the user can see only their own tickets.
3. Sign in with the claimed admin account and open Help & Support.
4. Confirm the Admin Support Dashboard appears and can reply/change status.
5. Confirm a normal user cannot read another user's ticket or change ticket status.

## Notes

- Ticket text is stored under `supportTickets/{uid}/{ticketId}` in Realtime Database.
- User-created tickets include the authenticated UID, email, shop name, and owner name when available.
- This first version does not upload screenshot attachments or send push/email notifications.
- WhatsApp opens an external chat; the user must send the message themselves.
- Support is separate from the subscription lock, so it can remain accessible when subscription enforcement is added.
