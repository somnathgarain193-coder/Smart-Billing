// CSV export safety: neutralize spreadsheet formula prefixes in untrusted text cells.
export function csvCell(value) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\\u0000-\\u0020]*[=+\\-@]/.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}
