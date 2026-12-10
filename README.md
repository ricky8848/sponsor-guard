# sponsor-guard

**Catch missing money in your GitHub Sponsors payouts.**

> In December 2026, [OpenFreeMap discovered](https://hyperknot.com/blog/github-sponsors-fee-bug/)
> that GitHub Sponsors had paid out only ~6% of one-time donations for **2+ years** —
> the donation amount was silently booked as "processing fees," and personal-account
> donations paid out **$0** while sponsors were charged the full amount. One project
> lost $5,400+. The story hit the Hacker News front page (Dec 10, 2026).

If your project takes donations through GitHub Sponsors, **you may be affected and
never noticed.** sponsor-guard audits your transaction export against what GitHub
actually settled, in seconds, fully offline.

## Install

No dependencies. Node 14+ only.

```bash
git clone https://github.com/<you>/sponsor-guard.git
cd sponsor-guard
npm link            # or: node bin/sponsor-guard.js
```

## Usage

1. Export your transactions: GitHub → Sponsors → **Your activity** → Export (CSV).
2. Run:

```bash
sponsor-guard transactions.csv
```

Optional: cross-check against your bank/Stripe payout statements:

```bash
sponsor-guard transactions.csv --payouts payouts.csv --fee-rate 0.06
```

Try it now with built-in demo data (no file needed):

```bash
sponsor-guard --self-test
```

## What it detects

| Code | Severity | Meaning |
|---|---|---|
| `FEE_SWAP` | critical | Donation settled as only the fee — the exact Dec-2026 bug |
| `ZERO_PAYOUT` | critical | Real donation, $0.00 settled |
| `MISSING_PAYOUT` | critical | Transaction never appears in payouts (with `--payouts`) |
| `FEE_OVERRUN` | warning | Fee exceeds the expected rate |
| `FEE_EQ_AMOUNT` | warning | Fee equals the full donation (strict mode) |

Exit codes: `0` clean, `1` discrepancies found, `2` usage error — so you can
wire it into CI or a cron job.

## Why it's free (and how it makes money)

- MIT licensed, zero dependencies, runs entirely on your machine. Your financial
  data never leaves your computer.
- If it saves your funding, it's worth a star, a share, and a sponsor button.
- The author builds more open-source tooling like this — see the sponsors guide
  in the parent directory for how to support the work.

## Development

```bash
npm test        # 10 unit tests, no framework
npm run self-test
```

## License

MIT
