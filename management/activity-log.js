export function retainRecentActivity(current, entryKey, entry, limit = 200) {
  if (typeof entryKey !== "string" || !entryKey.trim()) throw new TypeError("A valid activity entry key is required.");
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new TypeError("An activity entry object is required.");
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("Activity retention limit must be a positive integer.");
  const timestamp = Number(entry.at);
  if (!Number.isFinite(timestamp) || timestamp <= 0) throw new TypeError("A valid activity timestamp is required.");
  const action = typeof entry.action === "string" ? entry.action.trim().slice(0, 120) : "";
  if (!action) throw new TypeError("An activity action is required.");
  const boundedEntry = {
    at: timestamp,
    action,
    details: typeof entry.details === "string" ? entry.details.slice(0, 1000) : "",
    admin: typeof entry.admin === "string" ? entry.admin.slice(0, 200) : ""
  };
  const entries = current && typeof current === "object" && !Array.isArray(current) ? current : {};
  const next = Object.entries(entries).filter(([, value]) => value && typeof value === "object" && !Array.isArray(value));
  next.push([entryKey, boundedEntry]);
  next.sort((a, b) => (Number(b[1].at) || 0) - (Number(a[1].at) || 0) || a[0].localeCompare(b[0]));
  return Object.fromEntries(next.slice(0, limit));
}
