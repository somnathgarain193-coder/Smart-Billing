import { readFile } from "node:fs/promises";
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import { ref, get, set } from "firebase/database";

const PROJECT_ID = "demo-counterstock-rules";
const ADMIN_UID = "JgmxvwSAZWPiwahmg7dKv9SOqOm2";
const ALICE_UID = "user-alice";
const BOB_UID = "user-bob";

let testEnv;

before(async () => {
  const rules = await readFile(new URL("../database.rules.json", import.meta.url), "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    database: {
      host: "127.0.0.1",
      port: 9000,
      rules
    }
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test("Realtime Database security rules enforce user, admin, subscription and lifecycle boundaries", async () => {
  await testEnv.clearDatabase();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.database();
    await set(ref(db, `/users/${ALICE_UID}/userProfile`), {
      email: "alice@example.test",
      phone: "+910000000001",
      createdAt: 1700000000000
    });
    await set(ref(db, `/users/${BOB_UID}/userProfile`), {
      email: "bob@example.test",
      phone: "+910000000002"
    });
    await set(ref(db, `/accountControls/${ALICE_UID}`), {
      subscriptionRequired: false,
      blocked: false
    });
    await set(ref(db, `/accountControls/${BOB_UID}`), {
      subscriptionRequired: false,
      blocked: false
    });
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).database();
  const bobDb = testEnv.authenticatedContext(BOB_UID).database();
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).database();

  // A signed-in user can read their own profile, but not another user's profile.
  await assertSucceeds(get(ref(aliceDb, `/users/${ALICE_UID}/userProfile`)));
  await assertFails(get(ref(aliceDb, `/users/${BOB_UID}/userProfile`)));

  // User profile writes remain subject to the subscription/account controls.
  await assertSucceeds(set(ref(aliceDb, `/users/${ALICE_UID}/userProfile/securityTest`), true));
  await assertFails(set(ref(aliceDb, `/subscriptions/${ALICE_UID}/status`), "PAID"));

  // Only the fixed Admin UID may read or write the admin activity subtree.
  await assertFails(get(ref(aliceDb, `/admins/${ADMIN_UID}`)));
  await assertSucceeds(set(ref(adminDb, `/admins/${ADMIN_UID}/activityLogs/rules-test`), {
    action: "rules-test",
    createdAt: 1700000000000
  }));

  // User-created support tickets and messages are create-only and validated.
  await assertSucceeds(set(ref(aliceDb, `/supportTickets/${ALICE_UID}/ticket-1`), {
    ownerUid: ALICE_UID,
    status: "Pending",
    subject: "Rules test",
    description: "Testing ticket creation"
  }));
  await assertSucceeds(set(ref(aliceDb, `/supportTickets/${ALICE_UID}/ticket-1/messages/message-1`), {
    senderUid: ALICE_UID,
    senderRole: "user",
    text: "Testing a user reply",
    createdAt: 1700000000000
  }));
  await assertFails(set(ref(aliceDb, `/supportTickets/${ALICE_UID}/ticket-1/status`), "Closed"));

  // Delete lifecycle record is valid; deleted users lose access to their user data.
  await assertSucceeds(set(ref(aliceDb, `/accountLifecycle/${ALICE_UID}`), {
    status: "DELETED",
    deletedAt: 1700000000000,
    version: 1
  }));
  await assertFails(get(ref(aliceDb, `/users/${ALICE_UID}/userProfile`)));
  await assertFails(set(ref(aliceDb, `/users/${ALICE_UID}/userProfile/securityTest`), false));

  // A deleted user can use the app's restore path with the exact ACTIVE payload.
  await assertSucceeds(set(ref(aliceDb, `/accountLifecycle/${ALICE_UID}`), {
    status: "ACTIVE",
    restoredAt: 1700000001000,
    version: 1
  }));
  await assertSucceeds(get(ref(aliceDb, `/users/${ALICE_UID}/userProfile`)));

  // Lifecycle validation rejects unexpected fields and inconsistent timestamps.
  await assertFails(set(ref(aliceDb, `/accountLifecycle/${ALICE_UID}`), {
    status: "DELETED",
    deletedAt: 1700000002000,
    restoredAt: 1700000002000,
    version: 1
  }));
  await assertFails(set(ref(aliceDb, `/accountLifecycle/${ALICE_UID}`), {
    status: "DELETED",
    deletedAt: 1700000002000,
    version: 1,
    isAdmin: true
  }));

  // Admin retains the required administrative read access.
  await assertSucceeds(get(ref(adminDb, `/users/${ALICE_UID}/userProfile`)));
});
