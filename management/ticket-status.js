const TERMINAL_SUPPORT_STATUSES = new Set(["resolved", "closed"]);

export function isOpenSupportTicketStatus(status) {
  const normalized = typeof status === "string" ? status.trim().toLowerCase() : "";
  return !TERMINAL_SUPPORT_STATUSES.has(normalized);
}
