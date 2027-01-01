import test from "node:test";
import assert from "node:assert/strict";
import { isOpenSupportTicketStatus } from "../management/ticket-status.js";

test("treats resolved and closed support tickets as terminal regardless of case or whitespace", () => {
  for (const status of ["Resolved", "resolved", " RESOLVED ", "Closed", "closed", " CLOSED "]) {
    assert.equal(isOpenSupportTicketStatus(status), false, status);
  }
});

test("keeps pending, in-progress, missing and unknown legacy statuses visible as open", () => {
  for (const status of ["Pending", "In Progress", "pending", "", null, undefined, "Waiting"]) {
    assert.equal(isOpenSupportTicketStatus(status), true, String(status));
  }
});
