# CounterStock Management

A separate administrator-only console for the existing CounterStock Firebase project.

## Open
After GitHub Pages deploys, open:
`https://somnathgarain193-coder.github.io/Smart-Billing/management/`

## Access control
- Sign in with the existing Firebase Authentication account.
- The app checks the authenticated UID against `ADMIN_UID` from the shared `firebase-config.js`.
- Account creation is not offered.
- Existing Realtime Database Rules also restrict the required root reads and subscription/support writes to the administrator UID. Do not loosen those rules to make the console work.

## Included
- User and subscription overview
- Manual first-year activation at ₹449 and annual renewal at ₹599
- Support ticket status management
- Feedback inbox

Subscription activation is a manual administrative action. Confirm payment has actually been received outside this app before using either activation button. No payment gateway or automatic charge is implemented.

The console uses the same Firebase project and Realtime Database paths as CounterStock. It does not create a second user database.
