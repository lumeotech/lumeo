# Idlex stats card: every figure and its source

Read 2026-12-12 05:19 UTC from Robinhood Chain (chain id 4663), blocks 116,295,000 to 136,093,678, and from the Idlex API.
Onchain figures are sums of the contracts' own events; the link is the latest transaction behind each one, and the note links every event. Figures marked "Idlex API" come from the Idlex API, not from the chain.

| Figure | Value | Source | Link | How |
|---|---|---|---|---|
| Jobs sealed in ProofLedger | 4,840 | onchain | https://robin.etherscan.io/tx/0x53e2e86bebbda5d1188572c36768501d301cf8c5f374a1ba731d41ce0a1b450e | sum of Sealed(count) over 96 epochs; every event: https://robin.etherscan.io/address/0x0d03d80729837fbcfe720bd70879254fa4771cfb#events |
| Epochs sealed | 96 | onchain | https://robin.etherscan.io/tx/0x53e2e86bebbda5d1188572c36768501d301cf8c5f374a1ba731d41ce0a1b450e | Sealed events; every event: https://robin.etherscan.io/address/0x0d03d80729837fbcfe720bd70879254fa4771cfb#events |
| $IDLEX credited to node owners | 7,578,999 | onchain | https://robin.etherscan.io/tx/0x01347ed30c3690786a661b862d3d47c5d597b7af4e49f185a20c260eafe76089 | sum of Credited(amount) over 161 hourly rounds; every event: https://robin.etherscan.io/address/0xf5304d4a2aa557d535ba671a81695a7f5d8a18e5#events |
| Jobs in those credits | 18,465 | onchain | https://robin.etherscan.io/tx/0x01347ed30c3690786a661b862d3d47c5d597b7af4e49f185a20c260eafe76089 | sum of Credited(jobs); every event: https://robin.etherscan.io/address/0xf5304d4a2aa557d535ba671a81695a7f5d8a18e5#events |
| $IDLEX claimed by node owners | 7,494,468 | onchain | https://robin.etherscan.io/tx/0xbe631061f2a38093f088cc974f80c336961c37ba2f8c436f054b6cf4c215ff75 | sum of Claimed(amount), 74 claims; every event: https://robin.etherscan.io/address/0xf5304d4a2aa557d535ba671a81695a7f5d8a18e5#events |
| NVDA paid to $IDLEX holders | 4.47 | onchain | https://robin.etherscan.io/tx/0xe911dbb85ea9891c53441f5cca0820f3306090356ecf087c7da259edb797fc2c | sum of Distributed(nvda) over 96 epoch payouts (the NVDA token has 18 decimals); every event: https://robin.etherscan.io/address/0x7ef6c1c8e60e93dbb7332572fa912d32ef551c8c#events |
| Paid jobs settled to the Holder Vault | 0 | onchain | https://robin.etherscan.io/address/0xb1037657e9bd6a589ec5743f93e4af39da26a67e#events | sum of Settled(jobs) over 0 settlements; every event: https://robin.etherscan.io/address/0xb1037657e9bd6a589ec5743f93e4af39da26a67e#events |
| USDG settled to the Holder Vault | 0 | onchain | https://robin.etherscan.io/address/0xb1037657e9bd6a589ec5743f93e4af39da26a67e#events | sum of Settled(toVaultUsdg); every event: https://robin.etherscan.io/address/0xb1037657e9bd6a589ec5743f93e4af39da26a67e#events |
| Verified jobs, all time | 4,675 | Idlex API | https://www.idlex.network/api/network/state | totals.verified, from the Idlex API |
| Nodes online | 1 | Idlex API | https://www.idlex.network/api/network/state | nodes[].online, from the Idlex API |
| sd15 images verified | 2,119 | Idlex API | https://www.idlex.network/api/network/checks | models[sd15].verified, from the Idlex API |

Contracts: ComputeCredits 0xb1037657e9bd6a589ec5743f93e4af39da26a67e, NodeRewardsV2 0xf5304d4a2aa557d535ba671a81695a7f5d8a18e5, HolderVault 0x7ef6c1c8e60e93dbb7332572fa912d32ef551c8c, ProofLedger 0x0d03d80729837fbcfe720bd70879254fa4771cfb, $IDLEX 0x524988ccc8d7a23566e2fffb24b1b07e5aa2f134.
Idlex's contracts are unaudited.

Read again: `node --experimental-strip-types scripts/idlex-stats.ts` (code: src/lib/idlex-stats.ts).
