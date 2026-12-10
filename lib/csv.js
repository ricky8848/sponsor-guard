/**
 * Minimal dependency-free CSV parser + column detection helpers.
 * Handles quoted fields, escaped quotes (""), CRLF, and BOM.
 */

function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field); field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  if (rows.length < 2) throw new Error("CSV needs a header row and at least one data row");

  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  return rows.slice(1).map((r) => {
    const obj = {};
    header.forEach((h, idx) => { obj[h] = (r[idx] || "").trim(); });
    obj.__raw = r;
    return obj;
  });
}

/** Find the first column whose normalized name matches any of the candidates. */
function findColumn(row, candidates) {
  const keys = Object.keys(row).filter((k) => k !== "__raw");
  for (const cand of candidates) {
    const hit = keys.find((k) => k === cand);
    if (hit) return hit;
  }
  for (const cand of candidates) {
    const hit = keys.find((k) => k.includes(cand));
    if (hit) return hit;
  }
  return null;
}

/** Parse "$1,000.00", "1 000,00", "1000" into a number. NaN on failure. */
function num(s) {
  if (s == null) return NaN;
  let t = String(s).trim();
  if (!t) return NaN;
  const neg = /^\(.*\)$/.test(t); // accounting negative
  t = t.replace(/[()$€£¥]/g, "").trim();
  // European decimal comma: only one comma and no dot -> treat as decimal sep.
  // Spaces are thousands separators (1 000,50) or grouping (1 000.00); strip them.
  const commaCount = (t.match(/,/g) || []).length;
  const hasDot = t.includes(".");
  t = t.replace(/\s/g, "");
  if (commaCount === 1 && !hasDot) t = t.replace(",", ".");
  else t = t.replace(/,/g, ""); // commas are thousands separators
  const v = parseFloat(t);
  if (!Number.isFinite(v)) return NaN;
  return neg ? -v : v;
}

function fmtUsd(n) {
  if (!Number.isFinite(n)) return "?";
  const sign = n < 0 ? "-" : "";
  return sign + "$" + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

module.exports = { parseCsv, findColumn, num, fmtUsd };
