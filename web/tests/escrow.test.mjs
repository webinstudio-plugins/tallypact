import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addresses,
  amount,
  applyCall,
  createPact,
  digest,
  locked,
  sessionAddr,
  sum,
  transition,
} from '../src/domain.ts'
import {
  createTemplate,
  encode,
  parseJSON,
  seed,
  verifyLedger,
} from '../src/data.ts'

const ledger = await seed()
const pact = ledger.pacts[0]
const [client, contractor, ...arbiters] = addresses
const call = (func, idx, extra = [], caller = client, session) => ({
  func,
  args: [String(pact.id), String(idx), ...extra],
  caller,
  send: '',
  session,
})

test('the attached deposit is exact and unique arbiters cannot be either party', () => {
  const create = createTemplate(pact)
  assert.throws(
    () => createPact({ ...create, send: '1ugnot' }, 1, 100),
    /deposit/,
  )
  const args = [...create.args]
  args[5] = client + ',' + arbiters[0]
  assert.throws(() => createPact({ ...create, args }, 1, 100), /arbiters/)
  args[5] = ''
  args[6] = '0'
  assert.equal(createPact({ ...create, args }, 1, 100).quorum, 0)
  assert.throws(
    () => createPact({ ...create, session: sessionAddr }, 1, 100),
    /master key/,
  )
})
test('a rejected approval leaves the original ledger intact', () => {
  const before = encode(ledger)
  assert.throws(
    () =>
      applyCall(ledger, call('ApproveMilestone', 1, [], client, sessionAddr)),
    /cap/,
  )
  assert.throws(
    () => applyCall(ledger, call('ApproveMilestone', 2)),
    /deliverable/,
  )
  assert.throws(
    () => applyCall(ledger, call('ApproveMilestone', 1, [], contractor)),
    /client/,
  )
  assert.equal(encode(ledger), before)
})
test('session approvals accept the exact cap, and cannot release twice', () => {
  const withCap = {
    ...pact,
    sessionApproveCapUgnot: pact.milestones[1].amountUgnot,
  }
  const approved = transition(
    withCap,
    call('ApproveMilestone', 1, [], client, sessionAddr),
    ledger.height,
  )
  assert.equal(approved.milestones[1].status, 'APPROVED')
  assert.equal(locked(approved), locked(pact) - pact.milestones[1].amountUgnot)
  assert.throws(() =>
    transition(approved, call('ApproveMilestone', 1), ledger.height),
  )
})
test('submission and resubmission preserve the latest exact proof and session signer', async () => {
  const hash = await digest(new TextEncoder().encode('abc'))
  assert.equal(
    hash,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
  const submit = call(
    'SubmitDeliverable',
    2,
    ['urn:test:proof', hash.toUpperCase(), ''],
    contractor,
    sessionAddr,
  )
  const submitted = transition(pact, submit, ledger.height)
  const m = transition(submitted, submit, ledger.height + 1).milestones[2]
  assert.equal(m.deliverableHash, hash)
  assert.equal(m.submittedByKey, 'session:' + sessionAddr)
  assert.equal(m.submittedHeight, ledger.height + 1)
})
for (const release of [true, false])
  test(
    'split votes settle only after a matching quorum, release=' + release,
    () => {
      const opened = applyCall(ledger, call('OpenDispute', 1, ['Review scope']))
      const vote = (arb, side) =>
        call('CastArbiterVote', 1, [String(side), 'Evidence reviewed'], arb)
      const first = applyCall(opened, vote(arbiters[0], release))
      assert.throws(
        () => applyCall(first, vote(arbiters[0], release)),
        /already voted/,
      )
      assert.throws(
        () =>
          applyCall(first, {
            ...vote(arbiters[1], release),
            session: sessionAddr,
          }),
        /master key/,
      )
      const split = applyCall(first, vote(arbiters[1], !release))
      assert.equal(split.balance, ledger.balance)
      const final = applyCall(split, vote(arbiters[2], release))
      assert.equal(
        final.pacts[0].milestones[1].status,
        release ? 'RESOLVED_RELEASE' : 'RESOLVED_REFUND',
      )
      assert.equal(
        final.balance,
        ledger.balance - pact.milestones[1].amountUgnot,
      )
      assert.equal(final.balance, sum(final.pacts.map(locked)))
    },
  )
test('deadline equality refunds all pending tranches while protecting submitted proofs', () => {
  const refund = {
    func: 'ClaimExpiredRefund',
    args: [String(pact.id)],
    caller: client,
    send: '',
  }
  assert.throws(
    () => transition(pact, refund, pact.deadlineHeight - 1),
    /deadline/,
  )
  const next = transition(pact, refund, pact.deadlineHeight)
  assert.equal(next.milestones[2].status, 'EXPIRED_REFUNDED')
  assert.equal(next.milestones[1].status, 'SUBMITTED')
  assert.equal(next.refundedUgnot, pact.milestones[2].amountUgnot)
  assert.throws(
    () => transition(next, refund, pact.deadlineHeight + 1),
    /No pending/,
  )
})
test('JSON transport and persisted state preserve exact integer ugnot', () => {
  assert.equal(
    parseJSON('{"amountUgnot":9007199254740993}').amountUgnot,
    9007199254740993n,
  )
  assert.equal(amount('9007199254.740993'), 9007199254740993n)
  assert.deepEqual(verifyLedger(parseJSON(encode(ledger))), ledger)
})
