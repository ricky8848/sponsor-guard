#!/usr/bin/env node
/** Minimal test runner (no deps): node test/run-tests.js */
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { parseCsv, num, fmtUsd } = require("../lib/csv.js");
const { audit, selfTest } = require("../lib/audit.js");

let passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log("  ✓ " + name); }
  catch (e) { failed++; console.error("  ✗ " + name + "\n      " + e.message); }
}

console.log("csv.js");
t("parses quoted fields with commas", () => {
  const rows = parseCsv('a,b\n"1,000",x\n');
  assert.strictEqual(rows[0].a, "1,000");
});
t("num handles $ and commas", () => {
  assert.strictEqual(num("$1,000.00"), 1000);
  assert.strictEqual(num("1 000,50"), 1000.5);
  assert.strictEqual(num("(50)"), -50);
});
t("fmtUsd formats", () => {
  assert.strictEqual(fmtUsd(1250.5), "$1,250.50");
});

console.log("audit.js");
t("self-test passes (4 fee-swap rows detected)", () => {
  const res = selfTest();
  assert.ok(res.ok, "self-test failed");
  assert.strictEqual(res.report.includes("PASS"), true);
});
t("clean transactions produce zero discrepancies", () => {
  const rows = parseCsv(fs.readFileSync(path.join(__dirname, "fixtures/clean-transactions.csv"), "utf8"));
  const res = audit(rows, { feeRate: 0.06 });
  assert.strictEqual(res.discrepancies.length, 0, "expected clean, got: " + JSON.stringify(res.discrepancies));
  assert.strictEqual(res.counts.critical, 0);
});
t("buggy transactions produce 4 critical findings", () => {
  const rows = parseCsv(fs.readFileSync(path.join(__dirname, "fixtures/buggy-transactions.csv"), "utf8"));
  const res = audit(rows, { feeRate: 0.06 });
  assert.strictEqual(res.counts.critical, 4);
  assert.strictEqual(res.totals.missing, 1175);
});
t("payout cross-check flags missing payout", () => {
  const tx = parseCsv(fs.readFileSync(path.join(__dirname, "fixtures/clean-transactions.csv"), "utf8"));
  const payouts = parseCsv("Date,Processed Amount\n2026-12-07,94.00\n2026-11-07,94.00\n2026-10-07,47.00\n");
  const res = audit(tx, { feeRate: 0.06, payouts });
  const missing = res.discrepancies.filter((d) => d.code === "MISSING_PAYOUT");
  assert.strictEqual(missing.length, 1); // the Sept row has no payout
});
t("zero payout on real donation is critical", () => {
  const rows = parseCsv("Date,Amount,Fee,Processed Amount,Status\n2026-01-01,500.00,30.00,0.00,settled\n");
  const res = audit(rows, { feeRate: 0.06 });
  assert.strictEqual(res.counts.critical, 1);
  assert.ok(res.discrepancies[0].message.includes("$0.00"));
});
t("fee overrun detected", () => {
  const rows = parseCsv("Date,Amount,Fee,Processed Amount,Status\n2026-01-01,100.00,20.00,80.00,settled\n");
  const res = audit(rows, { feeRate: 0.06 });
  assert.ok(res.discrepancies.some((d) => d.code === "FEE_OVERRUN"));
});
t("refunds/negative amounts skipped", () => {
  const rows = parseCsv("Date,Amount,Fee,Processed Amount,Status\n2026-01-01,-50.00,0,0,refunded\n2026-01-02,100.00,6.00,94.00,settled\n");
  const res = audit(rows, { feeRate: 0.06 });
  assert.strictEqual(res.discrepancies.length, 0);
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
