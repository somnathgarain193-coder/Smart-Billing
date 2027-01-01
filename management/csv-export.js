// CSV export safety: neutralize spreadsheet formula prefixes in untrusted text cells.
export function csvCell(value) {
  const text = String(value ?? "");
  // Spreadsheet apps may ignore leading Unicode whitespace/control characters
  // before interpreting a formula. Prefix such text with an apostrophe too.
  const safe = typeof value === "string" && /^[\s\u0000-\u001F]*[=+\-@]/u.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}
