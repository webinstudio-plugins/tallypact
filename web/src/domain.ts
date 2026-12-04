export const REALM = 'gno.land/r/g1cslle2flqyvf0vk30l4jqlrz8zzn3xf3f5kwc9/tallypact'
export const RPC = 'https://rpc.onyx.testnets.gno.land:443'
export const statuses = [
  'PENDING',
  'SUBMITTED',
  'APPROVED',
  'DISPUTED',
  'RESOLVED_RELEASE',
  'RESOLVED_REFUND',
  'EXPIRED_REFUNDED',
] as const
export type Status = (typeof statuses)[number]
export interface Vote {
  arbiter: string
  releaseToContractor: boolean
  rationale: string
  height: number
}
export interface Milestone {
  index: number
  title: string
  amountUgnot: bigint
  status: Status
  deliverableURI: string
  deliverableHash: string
  submitNotes: string
  submittedHeight: number
  submittedByKey: string
  disputeReason: string
  disputeOpener: string
  votes: Vote[]
  settledHeight: number
  settlementNote: string
}
export interface Pact {
  id: number
  title: string
  specSummary: string
  client: string
  contractor: string
  arbiters: string[]
  quorum: number
  totalDepositUgnot: bigint
  releasedUgnot: bigint
  refundedUgnot: bigint
  sessionApproveCapUgnot: bigint
  createdHeight: number
  deadlineHeight: number
  milestones: Milestone[]
}
export type Action =
  | 'CreatePact'
  | 'SubmitDeliverable'
  | 'ApproveMilestone'
  | 'OpenDispute'
  | 'CastArbiterVote'
  | 'ClaimExpiredRefund'
export interface Call {
  func: Action
  args: string[]
  caller: string
  send: string
  session?: string
}
export interface Ledger {
  pacts: Pact[]
  height: number
  balance: bigint | null
}
export const addresses = [
  'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5',
  'g1dmt3sa5ucvecxuhf3j6ne5r0e3z4x7h6c03xc0',
  'g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c',
  'g1us8428u2a5satrlxzagqqa5m6vmuze025anjlj',
  'g1zcexpg3c6438p32838ee9t0595clpz70m8mwfd',
]
export const sessionAddr = 'g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae'
const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
function polymod(words: number[]) {
  let chk = 1
  for (const w of words) {
    const top = chk >>> 25
    chk = ((chk & 0x1ffffff) << 5) ^ w
    ;[0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach(
      (g, i) => {
        if ((top >> i) & 1) chk ^= g
      },
    )
  }
  return chk >>> 0
}
export function validAddress(s: string) {
  return (
    /^g1[02-9ac-hj-np-z]{38}$/.test(s) &&
    polymod([3, 0, 7, ...[...s.slice(2)].map((c) => alphabet.indexOf(c))]) === 1
  )
}
export function addressFromBytes(raw: Uint8Array) {
  let bits = 0,
    acc = 0
  const data: number[] = []
  for (const b of raw) {
    acc = (acc << 8) | b
    bits += 8
    while (bits >= 5) {
      bits -= 5
      data.push((acc >> bits) & 31)
    }
  }
  if (bits) data.push((acc << (5 - bits)) & 31)
  const mod = polymod([3, 0, 7, ...data, 0, 0, 0, 0, 0, 0]) ^ 1
  return (
    'g1' +
    [
      ...data,
      ...Array.from({ length: 6 }, (_, i) => (mod >> (5 * (5 - i))) & 31),
    ]
      .map((i) => alphabet[i])
      .join('')
  )
}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
export function amount(text: string) {
  check(
    /^\d+(\.\d{1,6})?$/.test(text.trim()),
    'Use a nonnegative GNOT amount with up to six decimal places.',
  )
  const [whole, part = ''] = text.trim().split('.')
  return BigInt(whole) * 1000000n + BigInt(part.padEnd(6, '0'))
}
export function gnot(n: bigint, group = false, min = 0) {
  const whole = n / 1000000n,
    frac = (n % 1000000n)
      .toString()
      .padStart(6, '0')
      .replace(/0+$/, '')
      .padEnd(min, '0')
  return (
    (group ? whole.toLocaleString('en-US') : whole.toString()) +
    (frac ? '.' + frac : '')
  )
}
export const fmt = (n: number | bigint) => n.toLocaleString('en-US')
export const short = (s: string) =>
  s.length > 16 ? s.slice(0, 8) + '…' + s.slice(-6) : s
export const locked = (p: Pact) =>
  p.totalDepositUgnot - p.releasedUgnot - p.refundedUgnot
export const settled = (m: Milestone) =>
  !['PENDING', 'SUBMITTED', 'DISPUTED'].includes(m.status)
export const stateOf = (p: Pact) =>
  p.milestones.some((m) => m.status === 'DISPUTED')
    ? 'Disputed'
    : locked(p) > 0n
      ? 'Active'
      : 'Settled'
export const sum = (ns: bigint[]) => ns.reduce((a, b) => a + b, 0n)
export function milestone(
  title: string,
  amt: bigint,
  index: number,
): Milestone {
  return {
    index,
    title,
    amountUgnot: amt,
    status: 'PENDING',
    deliverableURI: '',
    deliverableHash: '',
    submitNotes: '',
    submittedHeight: 0,
    submittedByKey: '',
    disputeReason: '',
    disputeOpener: '',
    votes: [],
    settledHeight: 0,
    settlementNote: '',
  }
}
function sized(text: string, min: number, max: number, name: string) {
  const s = text.trim(),
    n = new TextEncoder().encode(s).length
  check(
    n >= min && n <= max,
    name + ' must be ' + min + '–' + max + ' UTF-8 bytes.',
  )
  return s
}
function integer(s: string, name: string) {
  check(
    /^\d+$/.test(s) && Number.isSafeInteger(Number(s)),
    'Enter a valid ' + name + '.',
  )
  return Number(s)
}
function units(s: string) {
  check(/^\d+$/.test(s), 'Amounts must be whole ugnot.')
  return BigInt(s)
}
export function createPact(call: Call, id: number, height: number): Pact {
  const [contractor, title, spec, titlesCSV, amountsCSV, arbsCSV, q, d, c] =
    call.args
  check(!call.session, 'Creating a pact requires a master key.')
  check(
    validAddress(call.caller) &&
      validAddress(contractor) &&
      call.caller !== contractor,
    'Enter distinct, valid client and contractor addresses.',
  )
  const titles = titlesCSV
      .split(',')
      .map((s) => sized(s, 1, 80, 'Milestone title')),
    amounts = amountsCSV.split(',').map(units)
  check(
    titles.length <= 12 &&
      amounts.length === titles.length &&
      amounts.every((a) => a > 0n),
    'Use 1–12 milestones with positive amounts.',
  )
  const total = sum(amounts)
  check(total <= 2n ** 62n, 'Deposit exceeds the realm limit.')
  check(
    call.send === total + 'ugnot',
    'The attached deposit must equal the milestone sum.',
  )
  const arbiters = arbsCSV.trim()
      ? arbsCSV.split(',').map((x) => x.trim())
      : [],
    quorum = integer(q, 'quorum')
  check(
    arbiters.length <= 9 &&
      arbiters.every(validAddress) &&
      new Set([call.caller, contractor, ...arbiters]).size ===
        arbiters.length + 2,
    'Appoint up to nine distinct, valid arbiters separate from both parties.',
  )
  check(
    arbiters.length ? quorum >= 1 && quorum <= arbiters.length : quorum === 0,
    'Quorum must be 1 through the arbiter count, or 0 for no arbiters.',
  )
  const blocks = integer(d, 'block interval'),
    cap = units(c)
  check(
    blocks >= 10 && Number.isSafeInteger(height + blocks),
    'Deadline must be at least 10 blocks after creation.',
  )
  check(cap < 2n ** 63n, 'Approval cap exceeds the realm limit.')
  return {
    id,
    title: sized(title, 3, 120, 'Pact title'),
    specSummary: sized(spec, 0, 500, 'Summary'),
    client: call.caller,
    contractor,
    arbiters,
    quorum,
    totalDepositUgnot: total,
    releasedUgnot: 0n,
    refundedUgnot: 0n,
    sessionApproveCapUgnot: cap,
    createdHeight: height,
    deadlineHeight: height + blocks,
    milestones: titles.map((t, i) => milestone(t, amounts[i], i)),
  }
}
export function transition(pact: Pact, call: Call, height: number): Pact {
  const p = structuredClone(pact),
    [id, idx, a = '', b = '', c = ''] = call.args,
    who = call.caller
  check(id === String(p.id), 'Pact identifier changed.')
  const auth = call.session ? 'session:' + call.session : 'master'
  check(
    !call.session ||
      ['SubmitDeliverable', 'ApproveMilestone'].includes(call.func),
    'This action requires a master key.',
  )
  if (call.func === 'ClaimExpiredRefund') {
    check(who === p.client, 'Only the client may claim a refund.')
    check(
      height >= p.deadlineHeight,
      'The block deadline has not been reached.',
    )
    const pending = p.milestones.filter((m) => m.status === 'PENDING')
    check(pending.length, 'No pending milestones remain to refund.')
    for (const m of pending) {
      m.status = 'EXPIRED_REFUNDED'
      m.settledHeight = height
      m.settlementNote = 'Expired without deliverable at block ' + height
      p.refundedUgnot += m.amountUgnot
    }
    return p
  }
  const m = p.milestones[integer(idx, 'milestone index')]
  check(m, 'Milestone not found.')
  switch (call.func) {
    case 'SubmitDeliverable':
      check(
        who === p.contractor,
        'Only the contractor may submit a deliverable.',
      )
      check(
        m.status === 'PENDING' || m.status === 'SUBMITTED',
        'This milestone no longer accepts submissions.',
      )
      m.deliverableURI = sized(a, 4, 240, 'Artifact URI')
      m.deliverableHash = b.trim().toLowerCase()
      check(
        /^[a-f0-9]{64}$/.test(m.deliverableHash),
        'Enter a 64-character SHA-256 digest.',
      )
      m.submitNotes = sized(c, 0, 300, 'Notes')
      m.status = 'SUBMITTED'
      m.submittedHeight = height
      m.submittedByKey = auth
      break
    case 'ApproveMilestone':
      check(who === p.client, 'Only the client may approve.')
      check(m.status === 'SUBMITTED', 'Submit a deliverable before approval.')
      check(
        !call.session ||
          (p.sessionApproveCapUgnot > 0n &&
            m.amountUgnot <= p.sessionApproveCapUgnot),
        'Amount exceeds the session approval cap. Choose the master key.',
      )
      m.status = 'APPROVED'
      p.releasedUgnot += m.amountUgnot
      m.settledHeight = height
      m.settlementNote = 'Approved by client (' + auth + ')'
      break
    case 'OpenDispute':
      check(
        who === p.client || who === p.contractor,
        'Only the client or contractor may open a dispute.',
      )
      check(
        p.quorum > 0 && m.status === 'SUBMITTED',
        'Disputes require a submitted milestone and appointed arbiters.',
      )
      m.disputeReason = sized(a, 5, 300, 'Reason')
      m.disputeOpener = who
      m.status = 'DISPUTED'
      break
    case 'CastArbiterVote': {
      check(
        p.arbiters.includes(who) && m.status === 'DISPUTED',
        'Only appointed arbiters may vote on a dispute.',
      )
      check(
        !m.votes.some((v) => v.arbiter === who),
        'This arbiter has already voted.',
      )
      check(a === 'true' || a === 'false', 'Select a verdict.')
      const release = a === 'true'
      m.votes.push({
        arbiter: who,
        releaseToContractor: release,
        rationale: sized(b, 4, 240, 'Rationale'),
        height,
      })
      const votes = m.votes.filter(
        (v) => v.releaseToContractor === release,
      ).length
      if (votes >= p.quorum) {
        m.status = release ? 'RESOLVED_RELEASE' : 'RESOLVED_REFUND'
        if (release) p.releasedUgnot += m.amountUgnot
        else p.refundedUgnot += m.amountUgnot
        m.settledHeight = height
        m.settlementNote =
          'Quorum verdict (' +
          votes +
          '/' +
          p.quorum +
          '): ' +
          (release ? 'released to contractor' : 'refunded to client')
      }
      break
    }
    default:
      throw Error('Unknown milestone action.')
  }
  return p
}
export function applyCall(prev: Ledger, call: Call): Ledger {
  const height = prev.height + 1
  let balance = prev.balance
  check(balance !== null, 'Sandbox balance is unavailable.')
  let pacts: Pact[]
  if (call.func === 'CreatePact') {
    const p = createPact(
      call,
      Math.max(0, ...prev.pacts.map((p) => p.id)) + 1,
      height,
    )
    pacts = [p, ...prev.pacts]
    balance += p.totalDepositUgnot
  } else {
    const old = prev.pacts.find((p) => String(p.id) === call.args[0])
    check(old, 'Pact not found.')
    const next = transition(old, call, height)
    pacts = prev.pacts.map((p) => (p.id === next.id ? next : p))
    balance -= locked(old) - locked(next)
  }
  check(
    balance >= sum(pacts.map(locked)),
    'Realm balance is below locked escrow.',
  )
  return { height, pacts, balance }
}
export async function digest(data: BufferSource) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
