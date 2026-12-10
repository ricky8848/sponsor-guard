#!/usr/bin/env node
/**
 * sponsor-guard — Audit your GitHub Sponsors payouts for missing money.
 *
 * Why this exists: In Dec 2026, OpenFreeMap discovered that GitHub Sponsors
 * had been paying out ~6% of one-time donations for 2+ years — the donation
 * amount was silently booked as "processing fees" (personal donations paid
 * out $0 while sponsors were charged the full amount). Full story:
 * https://hyperknot.com/blog/github-sponsors-fee-bug/
 *
 * This tool compares your Sponsors transaction export (CSV from
 * github.com/sponsors → Your activity → Export) against the payout
 * amounts GitHub actually settled, and flags every discrepancy.
 *
 * Usage:
 *   sponsor-guard transactions.csv [--payouts payouts.csv] [--fee-rate 0.06]
 *   sponsor-guard transactions.csv --self-test     # run built-in demo data
 *
 * Exit codes: 0 = no discrepancies, 1 = discrepancies found, 2 = usage/file error.
 *
 * MIT License — free forever. If it saved your funding, sponsor the author:
 * https://github.com/sponsors/
 */

const fs = require("fs");
const path = require("path");
const { parseCsv, findColumn, num, fmtUsd } = require("../lib/csv.js");
const { audit, selfTest } = require("../lib/audit.js");

const USAGE = `
sponsor-guard — audit GitHub Sponsors payouts for missing money

Usage:
  sponsor-guard <transactions.csv> [options]
  sponsor-guard --self-test

Options:
  --payouts <file>    Optional payouts/fees CSV (column names auto-detected:
                      amount, fee, status, date). If omitted, the tool
                      cross-checks internal consistency of the export only.
  --fee-rate <rate>   Expected processing fee rate for org accounts
                      (default: 0.06 = 6%). Used to sanity-check fee columns.
  --json              Emit machine-readable JSON instead of the report.
  --strict            Also flag rows where fee looks suspiciously equal to
                      the donation amount (the exact bug pattern), even if
                      a payout file is not provided.
  -h, --help          Show this help.

What it detects:
  1. THE FEE-SWAP BUG: settled/paid-out amount ≈ processing fee only, while
     the transaction shows a real donation amount (e.g. $1,000 donation →
     $60 settled on a $1,000 transaction).
  2. ZERO PAYOUTS: donations recorded but $0.00 settled (personal-account
     donations vanished entirely in the reported case).
  3. MISSING ROWS: transactions in your export that never appear in payouts.
  4. FEE OVERRUN: fee charged > expected fee rate × amount.

Data sources:
  - Transactions: GitHub Sponsors → your profile → "Your activity" → export.
    Any CSV with a date, amount, and fee/processed-amount column works.
  - Payouts: your bank/Stripe statements, or the Sponsors payout export if
    your account has one. Column headers are auto-detected.

This tool never uploads your data anywhere. Everything runs locally.
`;

function main(argv) {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log(USAGE);
    process.exit(args.length === 0 ? 2 : 0);
  }
  if (args.includes("--self-test")) {
    const res = selfTest();
    console.log(res.report);
    process.exit(res.ok ? 0 : 1);
  }

  const file = args.find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("Error: no transactions CSV given.\n" + USAGE);
    process.exit(2);
  }
  const getP = (name, dflt) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
  };
  const payoutsFile = getP("--payouts", null);
  const feeRate = parseFloat(getP("--fee-rate", "0.06"));
  const asJson = args.includes("--json");
  const strict = args.includes("--strict");

  if (!fs.existsSync(file)) {
    console.error("Error: file not found: " + file);
    process.exit(2);
  }
  let txRows;
  try {
    txRows = parseCsv(fs.readFileSync(file, "utf8"));
  } catch (e) {
    console.error("Error parsing transactions CSV: " + e.message);
    process.exit(2);
  }
  let payoutRows = null;
  if (payoutsFile) {
    if (!fs.existsSync(payoutsFile)) {
      console.error("Error: payout file not found: " + payoutsFile);
      process.exit(2);
    }
    payoutRows = parseCsv(fs.readFileSync(payoutsFile, "utf8"));
  }

  const result = audit(txRows, {
    feeRate: Number.isFinite(feeRate) ? feeRate : 0.06,
    payouts: payoutRows,
    strict,
  });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(result.report);
  }
  process.exit(result.discrepancies.length > 0 ? 1 : 0);
}

main(process.argv);
