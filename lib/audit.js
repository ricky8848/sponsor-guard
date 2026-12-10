/**
 * Audit engine: compare Sponsors transactions against payouts and flag
 * the December 2026 "fee-swap" bug plus related money-loss patterns.
 */

const { findColumn, num, fmtUsd } = require("./csv.js");

const TX_AMOUNT_COLS = ["amount", "donation_amount", "sponsorship_amount", "total", "gross"];
const TX_FEE_COLS = ["fee", "processing_fee", "fee_amount", "platform_fee"];
const TX_PROCESSED_COLS = ["processed_amount", "payout_amount", "settled_amount", "net", "paid_out", "amount_settled"];
const TX_DATE_COLS = ["date", "transaction_date", "created_at", "settled_at"];
const TX_STATUS_COLS = ["status", "state"];
const TX_ID_COLS = ["id", "transaction_id", "reference", "reference_id"];

function audit(txRows, opts = {}) {
  const feeRate = opts.feeRate != null ? opts.feeRate : 0.06;
  const payouts = opts.payouts || null;
  const strict = !!opts.strict;

  const discrepancies = [];
  const notes = [];
  let totalDonations = 0;
  let totalSettled = 0;
  let totalFees = 0;

  const first = txRows[0] || {};
  const colAmount = findColumn(first, TX_AMOUNT_COLS);
  const colFee = findColumn(first, TX_FEE_COLS);
  const colProcessed = findColumn(first, TX_PROCESSED_COLS);
  const colDate = findColumn(first, TX_DATE_COLS);
  const colStatus = findColumn(first, TX_STATUS_COLS);
  const colId = findColumn(first, TX_ID_COLS);

  if (!colAmount) {
    throw new Error(
      "Could not find an amount column. Expected one of: " + TX_AMOUNT_COLS.join(", ") +
      ". Found columns: " + Object.keys(first).filter((k) => k !== "__raw").join(", ")
    );
  }

  // Optional payout index: match by id, else by (date, amount).
  let payoutIndex = null;
  if (payouts && payouts.length) {
    const pFirst = payouts[0];
    const pAmt = findColumn(pFirst, TX_PROCESSED_COLS.concat(TX_AMOUNT_COLS));
    // Date column: prefer the same column name the transactions file used,
    // then any known date-ish name. This makes "Date" vs "Transaction Date"
    // headers match across the two files.
    const txDateCol = colDate;
    let pDate = txDateCol && pFirst[txDateCol] !== undefined ? txDateCol : null;
    if (!pDate) pDate = findColumn(pFirst, TX_DATE_COLS);
    const pId = findColumn(pFirst, TX_ID_COLS);
    payoutIndex = { rows: payouts, byId: new Map(), byKey: new Map(), amtCol: pAmt, dateCol: pDate };
    for (const p of payouts) {
      if (pId && p[pId]) payoutIndex.byId.set(String(p[pId]), p);
      const amt = pAmt ? num(p[pAmt]) : NaN;
      const d = pDate ? String(p[pDate]).slice(0, 10) : "";
      if (Number.isFinite(amt) && d) {
        const key = d + "|" + amt.toFixed(2);
        if (!payoutIndex.byKey.has(key)) payoutIndex.byKey.set(key, []);
        payoutIndex.byKey.get(key).push({ row: p, date: d, used: false });
      }
    }
  }

  const usedPayoutKeys = new Set();

  for (const [i, row] of txRows.entries()) {
    const line = i + 2; // header is line 1
    const amount = num(row[colAmount]);
    const fee = colFee ? num(row[colFee]) : NaN;
    const processed = colProcessed ? num(row[colProcessed]) : NaN;
    const status = colStatus ? String(row[colStatus]).toLowerCase() : "";
    const date = colDate ? row[colDate] : "?";
    const id = colId ? row[colId] : "";

    if (!Number.isFinite(amount)) continue; // skip non-numeric rows (refunds may be text)
    totalDonations += amount;
    if (Number.isFinite(fee)) totalFees += fee;
    if (Number.isFinite(processed)) totalSettled += processed;

    const isRefund = /refund|reversal|chargeback/.test(status) || amount < 0;
    if (isRefund) continue;

    const flag = (code, severity, msg) =>
      discrepancies.push({ line, date, id, amount, fee, processed, code, severity, message: msg });

    // Pattern 1: THE FEE-SWAP BUG — donation recorded, but settled ≈ fee only.
    if (Number.isFinite(processed) && Number.isFinite(fee) && amount > 0) {
      const gap = amount - processed;
      const feeShare = amount > 0 ? fee / amount : 0;
      // settled is ~just the fee, and fee is a small fraction of amount
      if (Math.abs(processed - fee) < 0.01 && feeShare < 0.5 && fee > 0 && amount > fee * 1.5) {
        flag("FEE_SWAP", "critical",
          "Donation " + fmtUsd(amount) + " settled as only " + fmtUsd(processed) +
          " (the fee). Expected payout ≈ " + fmtUsd(amount - fee) +
          ". This matches the Dec-2026 GitHub Sponsors fee-swap bug.");
      }
    }

    // Pattern 2: zero payout on a real donation.
    if (Number.isFinite(processed) && processed === 0 && amount > 0) {
      flag("ZERO_PAYOUT", "critical",
        "Donation " + fmtUsd(amount) + " settled $0.00. Money is missing.");
    }

    // Pattern 3: fee overrun beyond expected rate.
    if (Number.isFinite(fee) && amount > 0 && fee > amount * feeRate + 0.02) {
      flag("FEE_OVERRUN", "warning",
        "Fee " + fmtUsd(fee) + " on " + fmtUsd(amount) +
        " exceeds expected " + (feeRate * 100).toFixed(1) + "% (" +
        fmtUsd(amount * feeRate) + ").");
    }

    // Pattern 4 (strict mode): fee column suspiciously equals donation amount.
    if (strict && Number.isFinite(fee) && Math.abs(fee - amount) < 0.01 && amount > 0) {
      flag("FEE_EQ_AMOUNT", "warning",
        "Fee equals the full donation amount (" + fmtUsd(amount) +
        "). Possible mis-booked donation.");
    }

    // Pattern 5: payout-file cross-check — transaction never paid out.
    if (payoutIndex) {
      let matched = null;
      if (id && payoutIndex.byId.has(String(id))) {
        matched = payoutIndex.byId.get(String(id));
      } else {
        // Payouts settle the NET amount (amount - fee), so try net first,
        // then gross (some exports list processed = gross).
        const d = colDate ? String(row[colDate]).slice(0, 10) : "";
        const net = Number.isFinite(fee) ? amount - fee : amount;
        const candidates = [net.toFixed(2), amount.toFixed(2)];
        for (const amtStr of candidates) {
          const key = d + "|" + amtStr;
          const bucket = payoutIndex.byKey.get(key);
          if (bucket && bucket.length) {
            const cand = bucket.filter((b) => !b.used).sort((a, b2) => a.date.localeCompare(b2.date))[0];
            if (cand) { cand.used = true; matched = cand.row; usedPayoutKeys.add(key); break; }
          }
        }
      }
      if (!matched) {
        flag("MISSING_PAYOUT", "critical",
          "Transaction " + (id || "line " + line) + " (" + fmtUsd(amount) +
          ", " + date + ") has no matching payout row.");
      }
    }
  }

  // Unmatched payout rows (money arrived that isn't in the tx export).
  const orphanPayouts = [];
  if (payoutIndex) {
    for (const bucket of payoutIndex.byKey.values()) {
      for (const entry of bucket) {
        if (!entry.used) orphanPayouts.push(entry.row);
      }
    }
  }

  const missing = totalDonations > 0 ? totalDonations - totalSettled : 0;
  const critical = discrepancies.filter((d) => d.severity === "critical");
  const warnings = discrepancies.filter((d) => d.severity === "warning");

  // Build report
  const L = [];
  L.push("sponsor-guard audit report");
  L.push("=".repeat(60));
  L.push("Transactions analyzed : " + txRows.length);
  L.push("Total donation amount : " + fmtUsd(totalDonations));
  L.push("Total fees recorded    : " + fmtUsd(totalFees));
  L.push("Total settled/paid out : " + fmtUsd(totalSettled));
  L.push("UNRECONCILED GAP       : " + fmtUsd(missing));
  L.push("");
  L.push("Findings: " + critical.length + " critical, " + warnings.length + " warning");
  L.push("");

  const show = (list, label) => {
    if (!list.length) return;
    L.push(label);
    for (const d of list) {
      L.push("  [line " + d.line + "] " + (d.id ? d.id + " | " : "") + d.message);
    }
    L.push("");
  };
  show(critical, "CRITICAL (money loss):");
  show(warnings, "WARNINGS (suspicious):");

  if (orphanPayouts.length) {
    L.push("Payout rows with no matching transaction (" + orphanPayouts.length + "):");
    for (const p of orphanPayouts.slice(0, 10)) {
      L.push("  " + JSON.stringify(p).slice(0, 120));
    }
    L.push("");
  }

  if (!discrepancies.length) {
    L.push("✅ No discrepancies found. Your payouts reconcile with transactions.");
  } else {
    L.push("⚠️  ACTION: open a GitHub Support ticket with these line numbers,");
    L.push("   and cross-check your bank statements. Do NOT accept the payouts");
    L.push("   as final until reconciled. See:");
    L.push("   https://hyperknot.com/blog/github-sponsors-fee-bug/");
  }

  return {
    discrepancies,
    notes,
    totals: { totalDonations, totalFees, totalSettled, missing },
    counts: { critical: critical.length, warnings: warnings.length },
    report: L.join("\n"),
  };
}

/** Built-in demo: replicates the OpenFreeMap case from the Dec-2026 report. */
function selfTest() {
  const { parseCsv } = require("./csv.js");
  const csv = [
    "Transaction Date,Tier Name,Amount,Fee,Processed Amount,Status",
    "2026-12-01,\"$1,000 one time\",1000.00,60.00,60.00,settled",
    "2025-12-01,\"$50 one time\",50.00,3.00,3.00,settled",
    "2025-07-07,\"$100 one time\",100.00,6.00,6.00,settled",
    "2025-06-07,\"$100 one time\",100.00,6.00,6.00,settled",
  ].join("\n");
  const rows = parseCsv(csv);
  const res = audit(rows, { feeRate: 0.06 });
  const ok = res.counts.critical === 4; // all four rows are fee-swapped
  return { ok, report: res.report + "\n\n[self-test] expected 4 critical findings, got " + res.counts.critical + (ok ? " — PASS" : " — FAIL") };
}

module.exports = { audit, selfTest };
