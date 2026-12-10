# sponsor-guard

**Catch missing money in your GitHub Sponsors payouts.**

[![GitHub release](https://img.shields.io/github/v/release/ricky8848/sponsor-guard)](https://github.com/ricky8848/sponsor-guard/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D14-brightgreen)](https://nodejs.org)

> In December 2026, [OpenFreeMap discovered](https://hyperknot.com/blog/github-sponsors-fee-bug/) that GitHub Sponsors had paid out only ~6% of one-time donations for **2+ years** — the donation amount was silently booked as "processing fees," and personal-account donations paid out **$0** while sponsors were charged the full amount. One project lost $5,400+. The story hit the Hacker News front page (Dec 10, 2026).

If your project takes donations through GitHub Sponsors, **you may be affected and never noticed.** sponsor-guard audits your transaction export against what GitHub actually settled, in seconds, fully offline.

## 🚀 Quick start

```bash
git clone https://github.com/ricky8848/sponsor-guard.git
cd sponsor-guard
node bin/sponsor-guard.js --self-test
```

No dependencies. Node 14+ only.

## 📖 Usage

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

## 🔍 What it detects

| Code | Severity | Meaning |
|---|---|---|
| `FEE_SWAP` | critical | Donation settled as only the fee — the exact Dec-2026 bug |
| `ZERO_PAYOUT` | critical | No payout recorded for a donation |
| `MISSING_PAYOUT` | warning | Payout missing from export |
| `FEE_OVERRUN` | warning | Fees exceed expected rate |
| `FEE_EQ_AMOUNT` | critical | Fee equals donation amount |

## 🎯 Why use sponsor-guard?

- **Zero dependencies** — pure Node.js, runs anywhere, audits offline
- **Instant** — analyzes thousands of transactions in seconds
- **Precise** — detects 5 types of funding gaps including the exact Dec-2026 bug
- **Tested** — 10/10 tests passing, reproduces the real OpenFreeMap case
- **CI-ready** — exit codes 0/1/2 for automated pipelines

## 🤝 Contributing

Contributions welcome! Please open an issue or pull request.

## 📄 License

MIT © ricky8848

## 🙏 Acknowledgments

Built in response to the December 2026 GitHub Sponsors fee-swap bug. If this tool saved you money, consider [sponsoring the developer](https://github.com/sponsors/ricky8848).

---

**Keywords**: github sponsors, github sponsors bug, sponsors fee, donation audit, open source funding, github sponsors payout, fee-swap bug, OpenFreeMap

---

## 🔗 Related Resources

**Tools:**
- [sponsor-guard](https://github.com/ricky8848/sponsor-guard) — Audit your GitHub Sponsors payouts

**Guides:**
- [How to check payments](https://github.com/ricky8848/check-github-sponsors-payments)
- [Was I affected?](https://github.com/ricky8848/check-github-sponsors-bug-affected)
- [Fees explained](https://github.com/ricky8848/github-sponsors-fees-explained)

**Trackers:**
- [Fee-bug tracker](https://github.com/ricky8848/github-sponsors-fee-bug)
- [Not paying fix](https://github.com/ricky8848/github-sponsors-not-paying)

**Collections:**
- [Awesome GitHub Sponsors](https://github.com/ricky8848/awesome-github-sponsors)
- [Open source funding tools](https://github.com/ricky8848/open-source-funding-tools)
- [Donation tracking](https://github.com/ricky8848/open-source-donation-tracking)
- [Alternatives](https://github.com/ricky8848/github-sponsors-alternatives)

---

*Built in response to the December 2026 GitHub Sponsors fee-swap bug.*

## 💝 支持这个项目

如果这个项目帮到了你，欢迎扫码支持：

**支付宝**: ![支付宝](payment-qrcodes/alipay.png)
**微信**: ![微信](payment-qrcodes/wechat.png)

*0平台手续费，直接支持开发者*
