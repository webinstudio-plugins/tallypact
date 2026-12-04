# TallyPact — Verifiable Milestone Escrow, Quorum Arbiter & Session-Key Guardrails on Gno.land

**TallyPact** is a self-contained Gno.land (`v1.8.1`, `onyx-1` testnet) smart contract realm and zero-backend interactive web console for programmable multi-milestone `ugnot` escrow, SHA-256 deliverable proofs, M-of-N arbiter dispute adjudication, and native Gno `v1.8.1` Session-Key spending guardrails.

> **Built for Gnome Tavern Hackathon | Gno.land**  
> **Live Onyx-1 Testnet Deployment (`gnoweb`):** https://onyx.testnets.gno.land/r/g1cslle2flqyvf0vk30l4jqlrz8zzn3xf3f5kwc9/tallypact  
> **Live Realm Path:** `gno.land/r/g1cslle2flqyvf0vk30l4jqlrz8zzn3xf3f5kwc9/tallypact`  
> **Escrow Vault Address (`DerivePkgBech32Addr`):** `g1wtnvpsudxeytxpp69ah567xeathvvyjqp6kcus`  
> **Live Web Console (Onyx-1 Live RPC + Sandbox):** https://webinstudio-plugins.github.io/tallypact/  
> **License:** MIT

---

## Live Onyx-1 Testnet Verification Proofs

| Action | Block Height | Verified `onyx-1` Transaction Hash |
| --- | --- | --- |
| Deploy Realm (`addpkg`) | `1616735` | `2CwoFPmIUvh7b+EwPECxLgDOafkzRNipFKbdEycrS7M=` |
| `CreatePact` #1 (`3 GNOT`, 2 milestones, 2/3 quorum, `1 GNOT` session cap) | `1616773` | `IXGnHbNAvVPr4QRh8tBbTw6c+qEBGKR2922xB5g/t4w=` |
| `CreatePact` #2 (`5 GNOT`, 3 milestones, 2/3 quorum, `1.5 GNOT` session cap) | `1616774` | `aITFoi9pzg9ogaUwcpnbhWRiI2oECvbzlsVijBYHteQ=` |
| `SubmitDeliverable` Pact #1 · M0 (SHA-256 proof) | `1616775` | `ZDrgIVgs4NAVsNKvFoCuXiIr17cxInYQVHu6d6YjhII=` |
| `SubmitDeliverable` Pact #1 · M1 (SHA-256 proof) | `1616776` | `P09ZmbZ9xEwIKPvM9yQqehaC/0NkizcGJWeQP4h3DKA=` |
| `ApproveMilestone` Pact #1 · M0 (`1 GNOT` atomic vault payout) | `1616777` | `Mj52NchW5wsLBjKnEvyhyFQRWGxK4WB9HpSTf8wP7e8=` |

---

## Why TallyPact?

Freelance engagements, DAO grants, open-source bounties, and autonomous agent workflows all hit the same settlement problem: **clients fear paying upfront for unverified work, while contractors fear shipping deliverables without guaranteed payout.**

TallyPact takes advantage of four native capabilities unique to **Gno.land `v1.8.1`**:

1. **Native `v1.8.1` Session-Key Guardrails (`chain/runtime.GetSessionInfo()`)**  
   Each escrow pact configures a `sessionApproveCapUgnot` threshold (`0` = master key only). Scoped session keys (`isSession == true`) are permitted to submit deliverables (`SubmitDeliverable`) and approve routine milestones `<= sessionApproveCapUgnot`, while high-value releases, opening disputes (`OpenDispute`), casting arbiter verdicts (`CastArbiterVote`), and reclaiming expired escrow (`ClaimExpiredRefund`) **strictly require master-key authorization (`isSession == false`)**.
2. **Strict `v1.8.1` Banker & Anti-Draining Hygiene**  
   Uses `chain`, `chain/banker`, `chain/runtime`, and `chain/runtime/unsafe` with `cur.Previous().IsUserCall()` checks (preventing `maketx run` / intermediate-realm envelope draining), exact deposit equality (`sentUgnot == sum(milestones)`), Checks-Effects-Interactions state transitions before every `banker.SendCoins`, and explicit vault solvency assertions (`realmBalance >= totalLocked + deposit`).
3. **Cryptographic Deliverable Proofs + M-of-N Arbiter Quorum**  
   Contractors commit a verified 64-character lowercase hex SHA-256 digest + artifact URI per milestone. Clients either release tranches atomically or trigger an on-chain dispute adjudicated by pre-designated M-of-N arbiters. The instant `quorum` votes align, funds settle automatically to the winning party with permanent `chain.Emit(...)` audit events.
4. **Dual-Mode `Render(path)` (`gnoweb` + Zero-Backend JSON API)**  
   Every pact is natively browsable as a permanent audit sheet on `gnoweb` (`""`, `pact/<id>`, `stats`) AND machine-readable via `vm/qrender` (`json/pacts`, `json/pact/<id>`), allowing the companion React/TypeScript web console to read live state directly from `https://rpc.onyx.testnets.gno.land:443` with zero centralized servers.

---

## Architecture

```
+-------------------------------------------------------------------+
|  TallyPact Web Console (Vite + React + TS · GitHub Pages)         |
|  - Live Onyx-1 RPC client (abci_query vm/qrender)                 |
|  - Browser SubtleCrypto SHA-256 Deliverable Verifier              |
|  - Adena Wallet integration + exact gnokey maketx call builder    |
|  - Interactive Local Sandbox mirroring exact realm state machine  |
+-----------------------------+-------------------------------------+
                              | HTTPS JSON-RPC (abci_query / Adena)
                              v
+-------------------------------------------------------------------+
|  Gno.land Onyx Testnet (chain_id: onyx-1)                         |
|  Realm: gno.land/r/g1cslle2flqyvf0vk30l4jqlrz8zzn3xf3f5kwc9/      |
|         tallypact                                                 |
|                                                                   |
|  - CreatePact()         [Master key · exact ugnot deposit lock]   |
|  - SubmitDeliverable()  [Contractor · SHA-256 + Session key OK]   |
|  - ApproveMilestone()   [Client · Session-key cap enforced]       |
|  - OpenDispute()        [Master key · freezes disputed tranche]   |
|  - CastArbiterVote()    [Master key · M-of-N atomic settlement]   |
|  - ClaimExpiredRefund() [Master key · protects submitted work]    |
|  - Render(path)         [gnoweb Markdown + vm/qrender JSON]       |
+-------------------------------------------------------------------+
```

---

## Repository Structure

```
tallypact/
├── realm/
│   ├── gnomod.toml          # Gno 0.9 module declaration
│   ├── types.gno            # Pact, Milestone, ArbiterVote, status enum
│   ├── tallypact.gno        # Core escrow state machine, banker custody, session guardrails
│   ├── render.gno           # gnoweb Markdown views + deterministic JSON Render() API
│   └── tallypact_test.gno   # 8 comprehensive GnoVM unit & security tests
├── web/                     # Interactive Onyx-1 Explorer, SHA-256 Verifier & CLI Builder
├── docs/                    # Production static build for GitHub Pages
├── LICENSE                  # MIT License
└── README.md
```

---

## Verification & Local Testing

### 1. Run GnoVM Unit & Security Tests (`8/8 passing`, `0` lint warnings)

```bash
cd realm
gno lint .
gno test -v .
```

Covered tests:
- `TestHappyPathLifecycleAndRender` — Deposit lock, SHA-256 submission, atomic `ugnot` payout, Markdown + JSON `Render()` verification
- `TestDisputeQuorumReleaseToContractor` — 2-of-3 arbiter quorum releasing disputed funds to contractor
- `TestDisputeQuorumRefundToClient` — 1-1 split followed by 3rd arbiter tiebreak refunding client
- `TestExpiredRefundProtectsSubmittedMilestones` — Block-height deadline refund reclaims only unsubmitted `PENDING` tranches while protecting `SUBMITTED` work
- `TestRejectsInvalidDepositAndBadSHA256` — Rejects malformed digests and deposit mismatches
- `TestRejectsUnauthorizedCallsAndDoubleVote` — Blocks spoofed submissions, contractor self-approval, non-arbiter votes, and duplicate arbiter votes
- `TestRejectsDoubleApprovalAndEarlyExpiry` — Prevents double payout and pre-deadline refund claims
- `TestRenderStatsAndUnknownRoute` — Verifies protocol stats and 404 route handling

### 2. Deploy to Gno.land Onyx Testnet (`onyx-1`)

```bash
# 1. Fund your Gno testnet address at https://faucet.gno.land (Onyx Faucet)
# 2. Deploy the realm package
gnokey maketx addpkg \
  -pkgpath "gno.land/r/<YOUR_GNO_ADDRESS>/tallypact" \
  -pkgdir ./realm \
  -gas-fee 1000000ugnot \
  -gas-wanted 10000000 \
  -broadcast \
  -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 \
  <YOUR_KEY_NAME>

# 3. Create an escrow pact with 2 milestones (1 GNOT + 2 GNOT = 3 GNOT deposit)
gnokey maketx call \
  -pkgpath "gno.land/r/<YOUR_GNO_ADDRESS>/tallypact" \
  -func CreatePact \
  -args "<CONTRACTOR_ADDR>" \
  -args "Q4 Smart Contract Audit" \
  -args "Static analysis, fuzzing, and remediation report" \
  -args "Threat Model,Final Report" \
  -args "1000000,2000000" \
  -args "<ARB1>,<ARB2>,<ARB3>" \
  -args "2" \
  -args "5000" \
  -args "1000000" \
  -send 3000000ugnot \
  -gas-fee 1000000ugnot \
  -gas-wanted 5000000 \
  -broadcast \
  -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 \
  <YOUR_KEY_NAME>
```

### 3. Run the Interactive Web Console Locally

```bash
cd web
npm install
npm run dev
```
