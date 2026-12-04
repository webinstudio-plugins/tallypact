import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Code2,
  CopyCheck,
  FileUp,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  SquareTerminal,
  Wallet,
} from 'lucide-react'
import { account, command, payload, query } from './chain'
import type { Call, Pact } from './domain'
import { check, digest, fmt, gnot, short } from './domain'
import { encode } from './data'
import { Markdown, renderPact } from './preview'
import { CopyButton, message } from './ui'
export function Policy({ p, height }: { p: Pact; height: number }) {
  const progress = Math.min(
    100,
    Math.max(
      0,
      (100 * (height - p.createdHeight)) / (p.deadlineHeight - p.createdHeight),
    ),
  )
  return (
    <section className="sheet-body">
      <h3>Parties & guardrails</h3>
      <dl className="details">
        {[
          ['Client', p.client],
          ['Contractor', p.contractor],
          ...p.arbiters.map((a, i) => ['Arbiter ' + (i + 1), a]),
        ].map(([l, v]) => (
          <div key={l}>
            <dt>{l}</dt>
            <dd>
              {v}
              <CopyButton iconOnly label={'Copy ' + l + ' address'} value={v} />
            </dd>
          </div>
        ))}
      </dl>
      <h4>Block deadline</h4>
      <div className="measure">
        <span>
          Current <b>{fmt(height)}</b>
        </span>
        <span>
          Deadline <b>{fmt(p.deadlineHeight)}</b>
        </span>
      </div>
      <progress max="100" value={progress} />
      <p>
        {height >= p.deadlineHeight
          ? 'Deadline reached'
          : fmt(p.deadlineHeight - height) + ' blocks remaining'}
      </p>
      <h4>
        <KeyRound size={16} /> Session-key policy <small>Gno v1.8.1</small>
      </h4>
      <div className="policy">
        <div>
          <span>SubmitDeliverable</span>
          <b>Session OK</b>
        </div>
        <div>
          <span>ApproveMilestone ≤ {gnot(p.sessionApproveCapUgnot)} GNOT</span>
          <b>
            {p.sessionApproveCapUgnot > 0n
              ? 'Session OK'
              : 'Master key required'}
          </b>
        </div>
        <div>
          <span>ApproveMilestone above cap</span>
          <strong>Master key required</strong>
        </div>
        {[
          'CreatePact',
          'OpenDispute',
          'CastArbiterVote',
          'ClaimExpiredRefund',
        ].map((a) => (
          <div key={a}>
            <span>{a}</span>
            <strong>Master key required</strong>
          </div>
        ))}
      </div>
    </section>
  )
}
export function Verifier({ p, start }: { p: Pact; start: number }) {
  const options = p.milestones.filter((m) => m.deliverableHash),
    [idx, setIdx] = useState(start),
    [mode, setMode] = useState('File'),
    [input, setInput] = useState(''),
    [hash, setHash] = useState(''),
    [fileName, setFileName] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [drag, setDrag] = useState(false)
  const version = useRef(0),
    fileRef = useRef<HTMLInputElement>(null)
  const m = options.find((m) => m.index === idx) ?? options[0]
  async function compute(
    read: () => Promise<ArrayBuffer> | Uint8Array<ArrayBuffer>,
    name: string,
  ) {
    const ticket = ++version.current
    setBusy(true)
    setHash('')
    setFileName(name)
    setError('')
    try {
      const h = await digest(await read())
      if (version.current === ticket) setHash(h)
    } catch (e) {
      if (version.current === ticket) setError(message(e))
    } finally {
      if (version.current === ticket) setBusy(false)
    }
  }
  const file = (f?: File) => {
    if (f) void compute(() => f.arrayBuffer(), f.name)
  }
  const text = (s: string) => {
    setInput(s)
    void compute(() => new TextEncoder().encode(s), '')
  }
  function changeMode(s: string) {
    version.current++
    setMode(s)
    setHash('')
    setInput('')
    setBusy(false)
    setError('')
    setFileName('')
  }
  return (
    <section className="sheet-body verifier">
      <div className="section-title">
        <h3>Deliverable verifier</h3>
        <Fingerprint size={20} />
      </div>
      <p>
        Compare a local file or text with a committed SHA-256 proof. Files stay
        in your browser.
      </p>
      <label>
        Committed milestone
        <select
          value={m?.index ?? ''}
          onChange={(e) => setIdx(Number(e.target.value))}
        >
          {!options.length && <option value="">No committed proofs</option>}
          {options.map((m) => (
            <option key={m.index} value={m.index}>
              {m.index} · {m.title}
            </option>
          ))}
        </select>
      </label>
      <div className="switcher">
        {['File', 'Text'].map((s) => (
          <button
            key={s}
            aria-pressed={mode === s}
            onClick={() => changeMode(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {mode === 'File' ? (
        <>
          <input
            ref={fileRef}
            type="file"
            hidden
            onChange={(e) => file(e.target.files?.[0])}
          />
          <button
            className={'dropzone ' + (drag ? 'drag' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              file(e.dataTransfer.files[0])
            }}
            onClick={() => fileRef.current?.click()}
          >
            <FileUp size={24} />
            <strong>{fileName || 'Choose a file or drop it here'}</strong>
            <span>Local SHA-256 verification</span>
          </button>
        </>
      ) : (
        <>
          <label>
            Text to hash
            <textarea
              value={input}
              onChange={(e) => text(e.target.value)}
              placeholder="Paste the exact deliverable text"
            />
          </label>
          <div className="actions">
            <button onClick={() => text(input)}>Compute digest</button>
            {m?.submitNotes.startsWith('Sandbox proof text: ') && (
              <button
                onClick={() =>
                  text(m.submitNotes.slice('Sandbox proof text: '.length))
                }
              >
                Load sample text
              </button>
            )}
          </div>
        </>
      )}
      <div aria-live="polite" className="hash-result">
        {busy
          ? 'Computing SHA-256…'
          : hash && (
              <>
                <strong
                  className={hash === m?.deliverableHash ? 'green' : 'rejected'}
                >
                  {m
                    ? hash === m.deliverableHash
                      ? 'MATCH'
                      : 'MISMATCH'
                    : 'Computed digest'}
                </strong>
                <code>{hash}</code>
                <CopyButton value={hash} />
              </>
            )}
        {error}
      </div>
      {m && (
        <div className="proof-ref">
          <small>Committed SHA-256</small>
          <code>{m.deliverableHash}</code>
        </div>
      )}
    </section>
  )
}
// Keep an outstanding wallet approval attached to its draft across tab changes.
const broadcasts = new WeakMap<Call, Promise<string>>()
function broadcast(call: Call, realm: string) {
  const existing = broadcasts.get(call)
  if (existing) return existing
  const pending = (async () => {
    const addr = await account()
    check(
      addr === call.caller,
      'Connect the intended signer ' + short(call.caller) + '.',
    )
    const result = await window.adena!.DoContract(payload(call, realm))
    check(result.status === 'success', result.message)
    return 'Broadcast accepted · ' + (result.data.hash || result.type)
  })().catch((error) => {
    broadcasts.delete(call)
    throw error
  })
  broadcasts.set(call, pending)
  return pending
}
export function Builder({
  call,
  realm,
  wallet,
  prepared,
  connect,
  refresh,
}: {
  call: Call
  realm: string
  wallet: string
  prepared: boolean
  connect: () => void
  refresh: () => void
}) {
  const [mode, setMode] = useState('gnokey CLI'),
    [notice, setNotice] = useState(''),
    [sending, setSending] = useState(false),
    [sent, setSent] = useState(false)
  const code =
    mode === 'gnokey CLI'
      ? command(call, realm)
      : JSON.stringify(payload(call, realm), null, 2)
  async function send() {
    setSending(true)
    try {
      check(prepared && !sent, 'Prepare an Onyx transaction first.')
      setNotice(await broadcast(call, realm))
      setSent(true)
      refresh()
    } catch (e) {
      setNotice(message(e))
    } finally {
      setSending(false)
    }
  }
  return (
    <section className="sheet-body">
      <h3>Transaction builder</h3>
      <p>
        {prepared
          ? 'Prepared for Onyx-1. Review the signer and arguments before broadcasting.'
          : 'Inspect the corresponding Onyx-1 call. Sandbox actions execute locally.'}
      </p>
      <div className="switcher">
        {['gnokey CLI', 'Adena payload'].map((t) => (
          <button key={t} aria-pressed={mode === t} onClick={() => setMode(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="code-head">
        <span>
          <SquareTerminal size={15} /> {call.func}
        </span>
        <CopyButton value={code} label="Copy" />
      </div>
      <pre className="codeblock">{code}</pre>
      <div className="measure">
        <span>Signer</span>
        <code title={call.caller}>{short(call.caller)}</code>
      </div>
      <p className="micro">
        The CLI uses POSIX shell quoting and the signer’s local gnokey keyring.
      </p>
      {prepared &&
        (wallet ? (
          <button disabled={sending || sent} className="primary" onClick={send}>
            <Check size={15} />
            {sent ? 'Broadcast accepted' : 'Review in Adena'}
          </button>
        ) : (
          <button onClick={connect}>
            <Wallet size={15} />
            Connect Adena Wallet
          </button>
        ))}
      {notice && <p role="status">{notice}</p>}
    </section>
  )
}
export function Preview({
  p,
  height,
  live,
  realm,
  back,
}: {
  p: Pact
  height: number
  live: boolean
  realm: string
  back: () => void
}) {
  const [format, setFormat] = useState('Document'),
    [remote, setRemote] = useState(''),
    [error, setError] = useState('')
  useEffect(() => {
    if (!live) return
    const ctl = new AbortController()
    let active = true
    setRemote('')
    setError('')
    query(
      'vm/qrender',
      realm + ':pact/' + p.id,
      AbortSignal.any([ctl.signal, AbortSignal.timeout(10000)]),
      height,
    )
      .then((s) => {
        if (active) setRemote(s)
      })
      .catch((e) => {
        if (active) setError(message(e))
      })
    return () => {
      active = false
      ctl.abort()
    }
  }, [p.id, height, live, realm])
  const source = live ? remote : renderPact(p, height)
  return (
    <section className="sheet-body">
      <div className="section-title">
        <h3>gnoweb preview</h3>
        <Code2 size={18} />
      </div>
      <p className="mono">Render("pact/{p.id}")</p>
      <div className="switcher">
        {['Document', 'Markdown', 'JSON'].map((f) => (
          <button
            key={f}
            aria-pressed={format === f}
            onClick={() => setFormat(f)}
          >
            {f}
          </button>
        ))}
      </div>
      {format === 'JSON' ? (
        <pre className="codeblock">
          {JSON.stringify(
            JSON.parse(
              encode({
                ...p,
                remainingLockedUgnot:
                  p.totalDepositUgnot - p.releasedUgnot - p.refundedUgnot,
              }),
            ),
            null,
            2,
          )}
        </pre>
      ) : !source ? (
        <p>{error || 'Reading realm document…'}</p>
      ) : format === 'Document' ? (
        <Markdown source={source} back={back} json={() => setFormat('JSON')} />
      ) : (
        <>
          <CopyButton value={source} label="Copy Markdown" />
          <pre className="codeblock">{source}</pre>
        </>
      )}
    </section>
  )
}
export function Solvency({
  balance,
  locked,
}: {
  balance: bigint | null
  locked: bigint
}) {
  const [open, set] = useState(false)
  return (
    <div className="invariant">
      <button aria-expanded={open} onClick={() => set(!open)}>
        {balance !== null && balance >= locked ? (
          <ShieldCheck size={14} />
        ) : (
          <CopyCheck size={14} />
        )}{' '}
        {balance === null
          ? 'Vault balance unavailable'
          : balance >= locked
            ? 'Vault solvency verified'
            : 'Vault balance below escrow'}
      </button>
      {open && (
        <div className="invariant-pop">
          <strong>Vault solvency invariant</strong>
          <code>realmBalance ≥ totalLocked</code>
          <span>
            {balance === null ? 'Unknown' : gnot(balance, true)} /{' '}
            {gnot(locked, true)} GNOT
          </span>
        </div>
      )}
    </div>
  )
}
