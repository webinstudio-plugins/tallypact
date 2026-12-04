import { useState } from 'react'
import { Plus, Trash2, ArrowRight, ShieldCheck } from 'lucide-react'
import {
  addresses,
  amount,
  check,
  createPact,
  digest,
  fmt,
  gnot,
  sessionAddr,
  short,
  sum,
  transition,
} from './domain'
import type { Action, Call, Pact } from './domain'
import { Modal, message } from './ui'
export type Apply = (call: Call, prepare: boolean) => Promise<void>
export const labels: Record<Action, string> = {
  CreatePact: 'Create pact',
  SubmitDeliverable: 'Submit deliverable',
  ApproveMilestone: 'Approve milestone',
  OpenDispute: 'Open dispute',
  CastArbiterVote: 'Cast arbiter vote',
  ClaimExpiredRefund: 'Claim expired refund',
}
type Common = {
  close: () => void
  apply: Apply
  height: number
  live: boolean
  wallet: string
}
export function Composer({ close, apply, height, live, wallet }: Common) {
  const [rows, setRows] = useState([{ title: '', amount: '' }]),
    [deposit, setDep] = useState<string | null>(null),
    [dest, setDest] = useState(live ? 'live' : 'sandbox'),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false)
  let total = 0n
  try {
    total = sum(rows.map((r) => amount(r.amount || '0')))
  } catch {
    /* Input validation runs on submission. */
  }
  const update = (i: number, k: 'title' | 'amount', v: string) =>
    setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)))
  return (
    <Modal title="New escrow pact" close={close}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          setBusy(true)
          try {
            const d = new FormData(e.currentTarget),
              s = (k: string) => String(d.get(k) || '').trim()
            check(
              rows.every((r) => !r.title.includes(',')),
              'Milestone titles cannot contain commas in the realm CSV format.',
            )
            const call: Call = {
              func: 'CreatePact',
              caller: s('client'),
              send: amount(deposit ?? gnot(total)) + 'ugnot',
              args: [
                s('contractor'),
                s('title'),
                s('summary'),
                rows.map((r) => r.title.trim()).join(','),
                rows.map((r) => amount(r.amount).toString()).join(','),
                s('arbiters'),
                s('quorum'),
                s('deadline'),
                amount(s('cap')).toString(),
              ],
            }
            createPact(call, 1, height + 1)
            await apply(call, dest === 'live')
            close()
          } catch (e) {
            setErr(message(e))
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Destination
          <select value={dest} onChange={(e) => setDest(e.target.value)}>
            {!live && <option value="sandbox">Interactive Sandbox</option>}
            <option value="live">Onyx-1 transaction builder</option>
          </select>
        </label>
        <label>
          Pact title
          <input
            name="title"
            required
            minLength={3}
            maxLength={120}
            placeholder="e.g. Indexer integration"
          />
        </label>
        <label>
          Scope summary
          <textarea
            name="summary"
            maxLength={500}
            placeholder="What will the contractor deliver?"
          />
        </label>
        <div className="pair">
          <label>
            Client address
            <input
              key={dest}
              name="client"
              defaultValue={dest === 'live' ? wallet : addresses[0]}
              required
              placeholder="g1…"
              className="mono"
            />
          </label>
          <label>
            Contractor address
            <input
              key={dest + '-contractor'}
              name="contractor"
              defaultValue={dest === 'live' ? '' : addresses[1]}
              required
              placeholder="g1…"
              className="mono"
            />
          </label>
        </div>
        <fieldset>
          <legend>Funded milestones</legend>
          {rows.map((r, i) => (
            <div key={i} className="form-row">
              <label>
                Milestone {i + 1}
                <input
                  value={r.title}
                  onChange={(e) => update(i, 'title', e.target.value)}
                  required
                  maxLength={80}
                />
              </label>
              <label>
                GNOT
                <input
                  value={r.amount}
                  onChange={(e) => update(i, 'amount', e.target.value)}
                  required
                  inputMode="decimal"
                  placeholder="0.000000"
                />
              </label>
              {rows.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Remove milestone ' + (i + 1)}
                  onClick={() => setRows(rows.filter((_, n) => n !== i))}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
          {rows.length < 12 && (
            <button
              type="button"
              onClick={() => setRows([...rows, { title: '', amount: '' }])}
            >
              <Plus size={14} /> Add milestone
            </button>
          )}
        </fieldset>
        <label>
          Attached deposit (GNOT)
          <input
            value={deposit ?? gnot(total)}
            onChange={(e) => setDep(e.target.value)}
            required
            inputMode="decimal"
          />
          <small>Milestone sum · {fmt(total)} ugnot</small>
        </label>
        <label>
          Arbiter addresses <small>Comma-separated, up to nine</small>
          <textarea
            key={dest + 'arbs'}
            name="arbiters"
            defaultValue={
              dest === 'sandbox' ? addresses.slice(2).join(', ') : ''
            }
            className="mono"
          />
        </label>
        <div className="pair">
          <label>
            Required votes
            <input
              key={dest + 'q'}
              name="quorum"
              type="number"
              min="0"
              max="9"
              defaultValue={dest === 'sandbox' ? 2 : 0}
              required
            />
          </label>
          <label>
            Deadline in blocks
            <input
              name="deadline"
              type="number"
              min="10"
              defaultValue="12000"
              required
            />
          </label>
        </div>
        <label>
          Session-key approval cap (GNOT)
          <input name="cap" inputMode="decimal" defaultValue="1" required />
          <small>Set to zero for master-key approvals only.</small>
        </label>
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        <div className="form-end">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {dest === 'live' ? 'Prepare transaction' : 'Create sandbox pact'}
            <ArrowRight size={15} />
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function ActionForm({
  p,
  idx,
  func,
  close,
  apply,
  height,
  live,
  wallet,
}: Common & { p: Pact; idx: number; func: Exclude<Action, 'CreatePact'> }) {
  const m = p.milestones[idx],
    party =
      func === 'SubmitDeliverable'
        ? p.contractor
        : func === 'CastArbiterVote'
          ? p.arbiters.find((a) => !m.votes.some((v) => v.arbiter === a)) ||
            p.arbiters[0]
          : p.client
  const [who, setWho] = useState(live && wallet ? wallet : party),
    [session, setSession] = useState(false),
    [hash, setHash] = useState(m.deliverableHash),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false)
  return (
    <Modal title={labels[func]} close={close}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          setBusy(true)
          try {
            const d = new FormData(e.currentTarget),
              v = (k: string) => String(d.get(k) || '')
            const args = [String(p.id)]
            if (func !== 'ClaimExpiredRefund') args.push(String(idx))
            if (func === 'SubmitDeliverable')
              args.push(v('uri'), hash, v('notes'))
            if (func === 'OpenDispute') args.push(v('reason'))
            if (func === 'CastArbiterVote') args.push(v('vote'), v('reason'))
            const call = {
              func,
              args,
              caller: who,
              session: session ? sessionAddr : undefined,
              send: '',
            }
            transition(p, call, height + (live ? 0 : 1))
            await apply(call, live)
            close()
          } catch (e) {
            setErr(message(e))
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="receipt">
          <small>
            PACT #{p.id} · {live ? 'ONYX-1' : 'SANDBOX'}
          </small>
          <strong>{func === 'ClaimExpiredRefund' ? p.title : m.title}</strong>
          <span className="mono">
            {gnot(
              func === 'ClaimExpiredRefund'
                ? sum(
                    p.milestones
                      .filter((m) => m.status === 'PENDING')
                      .map((m) => m.amountUgnot),
                  )
                : m.amountUgnot,
              true,
            )}{' '}
            GNOT
          </span>
        </div>
        <label>
          {live ? 'Transaction signer' : 'Simulated signer'}
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            {[...new Set([p.client, p.contractor, ...p.arbiters, who])].map(
              (a) => (
                <option key={a} value={a}>
                  {a === p.client
                    ? 'Client'
                    : a === p.contractor
                      ? 'Contractor'
                      : 'Arbiter ' + (p.arbiters.indexOf(a) + 1)}{' '}
                  · {short(a)}
                </option>
              ),
            )}
          </select>
        </label>
        {!live && (
          <label>
            Signing key
            <select
              value={session ? 'session' : 'master'}
              onChange={(e) => setSession(e.target.value === 'session')}
            >
              <option value="master">Master key</option>
              <option value="session">Scoped session key</option>
            </select>
          </label>
        )}
        {func === 'SubmitDeliverable' && (
          <>
            <label>
              Artifact URI
              <input
                name="uri"
                defaultValue={m.deliverableURI}
                required
                placeholder="ipfs://…"
              />
            </label>
            <label>
              SHA-256 digest
              <input
                required
                value={hash}
                onChange={(e) => setHash(e.target.value)}
                className="mono"
              />
            </label>
            <label>
              Or hash a file locally
              <input
                type="file"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (file) {
                    setBusy(true)
                    try {
                      setHash(await digest(await file.arrayBuffer()))
                    } catch (e) {
                      setErr(message(e))
                    } finally {
                      setBusy(false)
                    }
                  }
                }}
              />
            </label>
            <label>
              Submission notes
              <textarea
                name="notes"
                maxLength={300}
                defaultValue={m.submitNotes}
              />
            </label>
          </>
        )}
        {func === 'CastArbiterVote' && (
          <label>
            Verdict
            <select name="vote">
              <option value="true">Release to contractor</option>
              <option value="false">Refund client</option>
            </select>
          </label>
        )}
        {(func === 'CastArbiterVote' || func === 'OpenDispute') && (
          <label>
            {func === 'OpenDispute' ? 'Dispute reason' : 'Vote rationale'}
            <textarea name="reason" required />
          </label>
        )}
        {func === 'ApproveMilestone' && (
          <p>Approval releases this milestone’s escrow to the contractor.</p>
        )}
        {func === 'ClaimExpiredRefund' && (
          <p>
            The client receives all pending milestone funds. Submitted
            milestones retain their escrow.
          </p>
        )}
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <div className="form-end">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            <ShieldCheck size={15} />
            {live ? 'Prepare transaction' : 'Apply in sandbox'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
