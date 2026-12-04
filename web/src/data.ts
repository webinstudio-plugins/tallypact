import {
  addresses,
  digest,
  applyCall,
  amount,
  check,
  locked,
  REALM,
  sum,
  statuses,
  validAddress,
} from './domain.ts'
import type { Call, Ledger, Pact, Status } from './domain.ts'
export const sandboxKey = 'tallypact.sandbox.v1'
export const seedHeight = 2847350
export const proofText = (p: Pact, index: number) =>
  p.title + ' / ' + p.milestones[index].title
export async function seed(): Promise<Ledger> {
  const rows: [string, string, string[], string[], Status[], string, number][] =
    [
      [
        'Network explorer',
        'Block indexing, query endpoints, and a public explorer for Onyx.',
        ['Indexer', 'Explorer interface'],
        ['120', '180'],
        ['APPROVED', 'RESOLVED_RELEASE'],
        '0',
        3000,
      ],
      [
        'Protocol documentation',
        'Reference documentation and integration examples for realm developers.',
        ['API reference', 'Integration examples'],
        ['48', '72'],
        ['APPROVED', 'APPROVED'],
        '1',
        2000,
      ],
      [
        'Treasury reconciliation',
        'Reconcile treasury transfers against block-level accounting records.',
        ['Balance snapshots', 'Reconciliation report'],
        ['96.5', '60'],
        ['SUBMITTED', 'PENDING'],
        '0',
        -80,
      ],
      [
        'Validator tooling audit',
        'Independent review of validator setup, monitoring, and recovery procedures.',
        ['Review plan', 'Security findings', 'Remediation review'],
        ['90', '180', '75'],
        ['APPROVED', 'DISPUTED', 'PENDING'],
        '0',
        5600,
      ],
      [
        'Indexer migration',
        'Migrate historical blocks and verify indexed events against the source chain.',
        ['Schema mapping', 'Historical backfill', 'Parity checks'],
        ['80', '240', '100'],
        ['APPROVED', 'PENDING', 'PENDING'],
        '1',
        8400,
      ],
      [
        'Onyx SDK integration',
        'TypeScript client and integration tests for the Onyx testnet.',
        [
          'Interface specification',
          'SDK implementation',
          'Integration test suite',
        ],
        ['120', '250', '150'],
        ['APPROVED', 'SUBMITTED', 'PENDING'],
        '1',
        12400,
      ],
    ]
  let ledger: Ledger = { pacts: [], height: seedHeight - 18000, balance: 0n }
  for (const [title, spec, names, amounts, states, cap, end] of rows) {
    const id = ledger.pacts.length + 1
    function act(
      func: Call['func'],
      args: string[],
      caller: string,
      send = '',
    ) {
      ledger = applyCall(ledger, { func, args, caller, send })
    }
    act(
      'CreatePact',
      [
        addresses[1],
        title,
        spec,
        names.join(','),
        amounts.map(amount).join(','),
        addresses.slice(2).join(','),
        '2',
        String(seedHeight + end - ledger.height - 1),
        String(amount(cap)),
      ],
      addresses[0],
      sum(amounts.map(amount)) + 'ugnot',
    )
    for (const [i, status] of states.entries()) {
      if (status === 'PENDING') continue
      const args = [String(id), String(i)],
        hash = await digest(
          new TextEncoder().encode(proofText(ledger.pacts[0], i)),
        )
      act(
        'SubmitDeliverable',
        [
          ...args,
          'urn:tallypact:proof:' + id + ':' + i,
          hash,
          'Sandbox proof text: ' + proofText(ledger.pacts[0], i),
        ],
        addresses[1],
      )
      if (status === 'APPROVED') act('ApproveMilestone', args, addresses[0])
      if (status === 'DISPUTED' || status === 'RESOLVED_RELEASE') {
        act(
          'OpenDispute',
          [...args, 'Request independent verification of the delivered scope.'],
          addresses[0],
        )
        act(
          'CastArbiterVote',
          [...args, 'true', 'Reviewed the submitted evidence.'],
          addresses[2],
        )
        if (status === 'RESOLVED_RELEASE')
          act(
            'CastArbiterVote',
            [...args, 'true', 'Verified all acceptance criteria.'],
            addresses[3],
          )
      }
    }
  }
  return { ...ledger, height: seedHeight }
}
export const encode = (value: unknown) =>
  JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
export function parseJSON(raw: string) {
  return JSON.parse(
    raw.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (t) =>
      t[0] === '"' || Number.isSafeInteger(Number(t)) ? t : JSON.stringify(t),
    ),
    (key, v) =>
      /Ugnot$/.test(key) || (key === 'balance' && v !== null) ? BigInt(v) : v,
  )
}
export function verifyLedger(l: Ledger) {
  check(
    Number.isSafeInteger(l.height) && l.height > 0 && Array.isArray(l.pacts),
    'Invalid ledger snapshot.',
  )
  const ids = new Set<number>()
  for (const p of l.pacts) {
    check(
      Number.isSafeInteger(p.id) &&
        p.id > 0 &&
        !ids.has(p.id) &&
        typeof p.title === 'string' &&
        typeof p.specSummary === 'string' &&
        validAddress(p.client) &&
        validAddress(p.contractor) &&
        Array.isArray(p.arbiters) &&
        p.arbiters.every(validAddress) &&
        Number.isSafeInteger(p.quorum) &&
        Number.isSafeInteger(p.createdHeight) &&
        Number.isSafeInteger(p.deadlineHeight) &&
        typeof p.sessionApproveCapUgnot === 'bigint',
      'Invalid pact data.',
    )
    ids.add(p.id)
    check(
      Array.isArray(p.milestones) &&
        p.milestones.length > 0 &&
        p.milestones.every(
          (m, i) =>
            m.index === i &&
            statuses.includes(m.status) &&
            m.amountUgnot > 0n &&
            [
              'title',
              'deliverableHash',
              'submitNotes',
              'deliverableURI',
              'submittedByKey',
              'disputeReason',
              'settlementNote',
            ].every((k) => typeof m[k as keyof typeof m] === 'string') &&
            Array.isArray(m.votes) &&
            m.votes.every(
              (v) =>
                typeof v === 'object' &&
                validAddress(v.arbiter) &&
                typeof v.rationale === 'string',
            ),
        ),
      'Invalid milestone data.',
    )
    check(
      sum(p.milestones.map((m) => m.amountUgnot)) === p.totalDepositUgnot &&
        p.releasedUgnot ===
          sum(
            p.milestones
              .filter((m) =>
                ['APPROVED', 'RESOLVED_RELEASE'].includes(m.status),
              )
              .map((m) => m.amountUgnot),
          ) &&
        p.refundedUgnot ===
          sum(
            p.milestones
              .filter((m) =>
                ['EXPIRED_REFUNDED', 'RESOLVED_REFUND'].includes(m.status),
              )
              .map((m) => m.amountUgnot),
          ),
      'Pact accounting is inconsistent.',
    )
  }
  return l
}
export async function readSandbox() {
  const raw = localStorage.getItem(sandboxKey)
  if (raw) {
    const l = verifyLedger(parseJSON(raw))
    check(
      l.balance !== null && l.balance >= sum(l.pacts.map(locked)),
      'Sandbox vault balance is inconsistent.',
    )
    return l
  }
  return seed()
}
async function updateSandbox(update: (previous: Ledger) => Ledger) {
  return navigator.locks.request(sandboxKey, async () => {
    const next = update(await readSandbox())
    localStorage.setItem(sandboxKey, encode(next))
    return next
  })
}
export const commit = (call: Call) =>
  updateSandbox((previous) => applyCall(previous, call))
export const advanceHeight = (height: number) =>
  updateSandbox((previous) => {
    check(
      Number.isSafeInteger(height) &&
        height > previous.height &&
        height < Number.MAX_SAFE_INTEGER,
      'Choose a block higher than the current sandbox block.',
    )
    return { ...previous, height }
  })
export function createTemplate(p: Pact): Call {
  return {
    func: 'CreatePact',
    args: [
      p.contractor,
      p.title,
      p.specSummary,
      p.milestones.map((m) => m.title).join(','),
      p.milestones.map((m) => m.amountUgnot).join(','),
      p.arbiters.join(','),
      String(p.quorum),
      String(p.deadlineHeight - p.createdHeight),
      String(p.sessionApproveCapUgnot),
    ],
    caller: p.client,
    send: p.totalDepositUgnot + 'ugnot',
  }
}
export function savedRealm() {
  try {
    const r = localStorage.getItem('tallypact.realm')
    return r && realmValid(r) ? r : REALM
  } catch {
    return REALM
  }
}
export const realmValid = (s: string) =>
  /^gno\.land\/r\/[a-z0-9_]+(?:\/[a-z0-9_]+)+$/.test(s)
