import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  FileCheck2,
  FileText,
  Fingerprint,
  FolderClosed,
  KeyRound,
  Layers3,
  ListChecks,
  LockKeyhole,
  Network,
  Pencil,
  Plus,
  Scale,
  ShieldCheck,
  SquareTerminal,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import vault from './assets/vault.svg'
import {
  check,
  fmt,
  gnot,
  locked,
  settled,
  short,
  stateOf,
  sum,
} from './domain'
import type { Action, Call, Ledger, Pact } from './domain'
import {
  advanceHeight,
  commit,
  createTemplate,
  encode,
  readSandbox,
  realmValid,
  sandboxKey,
  savedRealm,
  seed,
} from './data'
import { account, chainHeight, getLedger } from './chain'
import { ActionForm, Composer, labels } from './forms'
import type { Apply } from './forms'
import { Builder, Policy, Preview, Solvency, Verifier } from './Inspectors'
import { Badge, Brand, CopyButton, Modal, message } from './ui'
type Tab = 'Milestones' | 'Proof verifier' | 'Transaction' | 'gnoweb'
type EditAction = Exclude<Action, 'CreatePact'>
const tabs = [
  ['Milestones', ListChecks],
  ['Proof verifier', Fingerprint],
  ['Transaction', SquareTerminal],
  ['gnoweb', Code2],
] as const
function Card({
  p,
  selected,
  choose,
}: {
  p: Pact
  selected: boolean
  choose: () => void
}) {
  const done = p.milestones.filter(settled).length
  return (
    <button
      className={'pact-row ' + (selected ? 'selected' : '')}
      aria-pressed={selected}
      onClick={choose}
    >
      <div className="row-top">
        <span className="serial">PACT #{String(p.id).padStart(3, '0')}</span>
        <Badge status={stateOf(p)} />
      </div>
      <strong className="pact-name">{p.title}</strong>
      <div className="row-value">
        <span className="fraction">
          <span className="ticks">
            {p.milestones.map((m) => (
              <i key={m.index} className={settled(m) ? 'done' : ''} />
            ))}
          </span>
          {done}/{p.milestones.length}
        </span>
        <span>
          <b>{gnot(locked(p), true)}</b> GNOT locked
        </span>
      </div>
      <div className="row-meta">
        <span>
          <Users />
          {p.quorum}/{p.arbiters.length} arbiters
        </span>
        <span>
          <KeyRound />
          {p.sessionApproveCapUgnot
            ? 'Session cap: ' + gnot(p.sessionApproveCapUgnot) + ' GNOT'
            : 'Master key only'}
        </span>
      </div>
    </button>
  )
}
function Milestones({
  p,
  height,
  expanded,
  setExpanded,
  act,
  verify,
}: {
  p: Pact
  height: number
  expanded: number
  setExpanded: (n: number) => void
  act: (f: EditAction, i: number) => void
  verify: (i: number) => void
}) {
  return (
    <section className="milestones">
      <div className="section-title">
        <h3>Milestone ledger</h3>
        <span className="subcount">
          {p.milestones.filter(settled).length} / {p.milestones.length} settled
        </span>
      </div>
      {p.milestones.map((m) => {
        const open = expanded === m.index
        return (
          <div
            className={'milestone ' + (open ? 'expanded' : '')}
            key={m.index}
          >
            <button
              className="milestone-summary"
              aria-expanded={open}
              onClick={() => setExpanded(open ? -1 : m.index)}
            >
              <span className={'step ' + (settled(m) ? 'completed' : '')}>
                {settled(m) ? (
                  <Check size={15} />
                ) : (
                  String(m.index + 1).padStart(2, '0')
                )}
              </span>
              <span className="ms-name">
                <strong>{m.title}</strong>
                <small>
                  #{m.index} <span>·</span> {fmt(m.amountUgnot)} ugnot
                </small>
              </span>
              <span className="ms-amount">
                {gnot(m.amountUgnot, true)} <small>GNOT</small>
              </span>
              <Badge status={m.status} />
              <ChevronDown size={15} className={open ? 'rotate' : ''} />
            </button>
            {open && (
              <div className="ms-detail">
                {m.deliverableHash && (
                  <>
                    <div className="hash-line">
                      <span>SHA-256</span>
                      <code title={m.deliverableHash}>
                        {short(m.deliverableHash)}
                      </code>
                      <CopyButton
                        iconOnly
                        label="Copy SHA-256"
                        value={m.deliverableHash}
                      />
                      <button
                        className="text-btn"
                        onClick={() => verify(m.index)}
                      >
                        Verify file <ArrowUpRight size={12} />
                      </button>
                    </div>
                    <p className="micro">
                      Submitted at block {fmt(m.submittedHeight)} ·{' '}
                      {m.submittedByKey.startsWith('session:')
                        ? 'Session key'
                        : 'Master key'}
                    </p>
                  </>
                )}
                {m.disputeReason && (
                  <p>
                    <b>Dispute</b> · {m.disputeReason}
                  </p>
                )}
                {m.votes.length > 0 && (
                  <div className="vote-log">
                    <strong>
                      {m.votes.filter((v) => v.releaseToContractor).length}{' '}
                      release ·{' '}
                      {m.votes.filter((v) => !v.releaseToContractor).length}{' '}
                      refund · {p.quorum} required
                    </strong>
                    {m.votes.map((v) => (
                      <p key={v.arbiter}>
                        {short(v.arbiter)} · {v.rationale}
                      </p>
                    ))}
                  </div>
                )}
                {m.settlementNote && <p>{m.settlementNote}</p>}
                {m.status === 'PENDING' && (
                  <p>
                    Awaiting the contractor’s deliverable and SHA-256 proof.
                  </p>
                )}
                <div className="actions">
                  {(m.status === 'SUBMITTED'
                    ? [
                        'ApproveMilestone',
                        ...(p.arbiters.length ? ['OpenDispute'] : []),
                        'SubmitDeliverable',
                      ]
                    : m.status === 'PENDING'
                      ? [
                          'SubmitDeliverable',
                          ...(height >= p.deadlineHeight
                            ? ['ClaimExpiredRefund']
                            : []),
                        ]
                      : m.status === 'DISPUTED'
                        ? ['CastArbiterVote']
                        : []
                  ).map((f, i) => (
                    <button
                      className={i === 0 ? 'action-main' : ''}
                      key={f}
                      onClick={() => act(f as EditAction, m.index)}
                    >
                      {f === 'SubmitDeliverable' && m.status === 'SUBMITTED'
                        ? 'Resubmit proof'
                        : labels[f as Action]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
export default function App() {
  const [sandbox, setSandbox] = useState<Ledger | null>(null),
    [chain, setChain] = useState<Ledger | null>(null),
    [live, setLive] = useState(false),
    [realm, setRealm] = useState(savedRealm),
    [editing, setEditing] = useState(false),
    [targetHeight, setTargetHeight] = useState<number | null>(null),
    [blockError, setBlockError] = useState(''),
    [realmInput, setRealmInput] = useState(realm),
    [checking, setChecking] = useState(false),
    [rpcHeight, setRpcHeight] = useState(0),
    [networkNote, setNetworkNote] = useState(''),
    [notice, setNotice] = useState(''),
    [wallet, setWallet] = useState(''),
    [walletBusy, setWalletBusy] = useState(false),
    [walletNote, setWalletNote] = useState(''),
    [composer, setComposer] = useState(false),
    [which, setWhich] = useState(0),
    [filter, setFilter] = useState('All'),
    [tab, setTab] = useState<Tab>('Milestones'),
    [policy, setPolicy] = useState(false),
    [expanded, setExpanded] = useState(-1),
    [proof, setProof] = useState(0),
    [action, setAction] = useState<{ func: EditAction; idx: number } | null>(
      null,
    ),
    [draft, setDraft] = useState<{ call: Call; prepared: boolean } | null>(
      null,
    ),
    [directoryOpen, setDirectoryOpen] = useState(false)
  const sheet = useRef<HTMLElement>(null),
    controller = useRef<AbortController | null>(null)
  useEffect(() => {
    let active = true
    async function read() {
      try {
        const l = await readSandbox()
        if (active) setSandbox(l)
      } catch (e) {
        const l = await seed()
        if (active) {
          setSandbox(l)
          setNotice(
            'Local storage unavailable or inconsistent. Showing the initial sandbox. ' +
              message(e),
          )
        }
      }
    }
    void read()
    const listener = (e: StorageEvent) => {
      if (e.key === sandboxKey) void read()
    }
    window.addEventListener('storage', listener)
    return () => {
      active = false
      window.removeEventListener('storage', listener)
    }
  }, [])
  const refresh = useCallback(
    async (path = realm) => {
      controller.current?.abort()
      const ctl = new AbortController()
      controller.current = ctl
      setChecking(true)
      setNetworkNote('')
      let h = 0
      try {
        const signal = AbortSignal.any([ctl.signal, AbortSignal.timeout(11000)])
        h = await chainHeight(signal)
        if (ctl.signal.aborted) return
        setRpcHeight(h)
        const l = await getLedger(path, h, signal)
        if (ctl.signal.aborted) return
        if (!l.pacts.length) {
          resetView()
          setComposer(false)
          setLive(false)
          setChain(null)
          setNetworkNote(
            'The realm has no pacts yet. Sandbox records are displayed.',
          )
          return
        }
        if (!live) {
          resetView()
          setComposer(false)
        }
        setChain(l)
        setLive(true)
        setNetworkNote('')
      } catch (e) {
        if (ctl.signal.aborted) return
        resetView()
        setComposer(false)
        setChain(null)
        setLive(false)
        if (!h) setRpcHeight(0)
        setNetworkNote(
          (h ? 'Realm data unavailable.' : 'Onyx RPC unavailable.') +
            ' Sandbox records are displayed. ' +
            message(e),
        )
      } finally {
        if (!ctl.signal.aborted) setChecking(false)
      }
    },
    [realm, live],
  )
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => {
      if (!document.hidden && !action && !composer) void refresh()
    }, 30000)
    return () => clearInterval(t)
  }, [live, refresh, action, composer])
  useEffect(() => () => controller.current?.abort(), [])
  async function connect() {
    if (!window.adena) {
      setWalletNote(
        'Adena was not detected. Install the Adena extension or copy a gnokey command from the transaction builder.',
      )
      return
    }
    setWalletBusy(true)
    try {
      const r = await window.adena.AddEstablish('TallyPact')
      check(r.status === 'success' || r.type === 'ALREADY_CONNECTED', r.message)
      setWallet(await account())
      setWalletNote('')
    } catch (e) {
      setWallet('')
      setWalletNote(message(e))
    } finally {
      setWalletBusy(false)
    }
  }
  const ledger = live && chain ? chain : sandbox,
    list = ledger?.pacts ?? [],
    filtered = list.filter((p) => filter === 'All' || stateOf(p) === filter),
    p = filtered.find((p) => p.id === which) ?? filtered[0]
  const total = sum(list.map(locked)),
    released = sum(list.map((p) => p.releasedUgnot)),
    active = list.filter((p) => locked(p) > 0n).length,
    resolved = list
      .flatMap((p) => p.milestones)
      .filter((m) => m.status.startsWith('RESOLVED_')).length
  function select(p: Pact) {
    setWhich(p.id)
    setDraft(null)
    setTab('Milestones')
    setExpanded(-1)
    setPolicy(false)
    setNotice('')
    setDirectoryOpen(false)
  }
  function resetView() {
    setTargetHeight(null)
    setWhich(0)
    setFilter('All')
    setDraft(null)
    setTab('Milestones')
    setPolicy(false)
    setAction(null)
    setExpanded(-1)
    setNotice('')
  }
  function network(mode: string) {
    controller.current?.abort()
    resetView()
    setChecking(false)
    setNetworkNote('')
    setChain(null)
    setLive(false)
    if (mode === 'live') void refresh()
  }
  const apply: Apply = async (call, prepare) => {
    check(!checking, 'Wait for the realm snapshot to finish loading.')
    if (!prepare) {
      const next = await commit(call)
      setSandbox(next)
      if (call.func === 'CreatePact') {
        setFilter('All')
        setWhich(next.pacts[0].id)
        setExpanded(0)
      } else if (
        filter !== 'All' &&
        !next.pacts.some(
          (p) => stateOf(p) === filter && String(p.id) === call.args[0],
        )
      ) {
        setFilter('All')
        setWhich(Number(call.args[0]))
      }
      setNotice(
        labels[call.func] +
          ' recorded at sandbox block ' +
          fmt(next.height) +
          '.',
      )
      setTab('Milestones')
    } else {
      if (!p) setFilter('All')
      setNotice('Onyx-1 transaction prepared for review.')
      setTab('Transaction')
    }
    setDraft({ call, prepared: prepare })
    setPolicy(false)
  }
  const call = draft?.call ?? (p ? createTemplate(p) : null),
    height = ledger?.height ?? 0
  const metricIcons = [LockKeyhole, ArrowDownLeft, Layers3, Scale],
    metricLabels = [
      'Locked escrow',
      'Settled to contractors',
      'Active / total pacts',
      'Disputes settled',
    ]
  return (
    <>
      <header className="mast">
        <div className="container mast-inner">
          <div className="brand-group">
            <Brand />
            <span className="mast-divider" />
            <span className="console-name">Protocol console</span>
          </div>
          <div className="nav-actions">
            <label className="network-select">
              <i className={live ? 'live-dot' : 'sandbox-dot'} />
              <select
                aria-label="Network mode"
                value={checking ? 'loading' : live ? 'live' : 'sandbox'}
                onChange={(e) => network(e.target.value)}
              >
                <option value="sandbox">Interactive Sandbox</option>
                <option value="live">onyx-1 Live RPC</option>
                {checking && (
                  <option value="loading">Connecting to Onyx…</option>
                )}
              </select>
              <ChevronDown size={13} />
            </label>
            <button
              className="wallet"
              aria-label={
                wallet ? 'Reconnect Adena wallet' : 'Connect Adena Wallet'
              }
              disabled={walletBusy}
              onClick={connect}
            >
              <Wallet size={15} />
              <span className="wallet-full">
                {wallet ? short(wallet) : 'Connect Adena Wallet'}
              </span>
              <span className="wallet-short">
                {wallet ? short(wallet) : 'Connect wallet'}
              </span>
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        <div className="utility">
          <button
            title="Edit realm path"
            onClick={() => {
              setRealmInput(realm)
              setEditing(true)
            }}
          >
            <Network size={13} />
            <span>Realm</span>
            <code>{realm}</code>
            <Pencil size={11} />
          </button>
          {live ? (
            <span className="block">
              <Activity size={13} />
              Live block <b>{height ? fmt(height) : '…'}</b>
            </span>
          ) : (
            <button
              className="block"
              disabled={checking || !ledger}
              title="Advance sandbox block height"
              onClick={() => {
                setTargetHeight(height + 1)
                setBlockError('')
              }}
            >
              <Activity size={13} />
              Sandbox block <b>{height ? fmt(height) : '…'}</b>
              <ChevronDown size={11} />
            </button>
          )}
        </div>
        {networkNote && (
          <div className="strip" role="status">
            {networkNote}
            {rpcHeight > 0 && ' RPC height ' + fmt(rpcHeight) + '.'}
            <button onClick={() => void refresh()}>Retry RPC</button>
          </div>
        )}
        {walletNote && (
          <div className="strip">
            <span>{walletNote}</span>
            <button
              onClick={() => {
                setTab('Transaction')
                sheet.current?.scrollIntoView({ block: 'start' })
              }}
            >
              Open builder
            </button>
            <button
              aria-label="Dismiss wallet guidance"
              onClick={() => setWalletNote('')}
            >
              <X size={13} />
            </button>
          </div>
        )}
        <section className="hero">
          <div>
            <div className="eyebrow">
              <i />
              Protocol overview
            </div>
            <h1>Escrow ledger</h1>
            <p>
              Milestone funding, deliverable proofs, and on-chain settlement.
            </p>
          </div>
          <img className="vault-art" src={vault} alt="" aria-hidden="true" />
        </section>
        <section className="accounting" aria-label="Protocol accounting">
          <div className="metrics">
            {metricLabels.map((text, i) => {
              const Icon = metricIcons[i]
              return (
                <div className="metric" key={text}>
                  <div className="metric-label">
                    <Icon size={15} />
                    {text}
                  </div>
                  <div className={'metric-value ' + (i === 0 ? 'green' : '')}>
                    {!ledger ? (
                      '—'
                    ) : i === 0 || i === 1 ? (
                      <>
                        {gnot(i === 0 ? total : released, true, 2)}
                        <small>GNOT</small>
                      </>
                    ) : i === 2 ? (
                      <>
                        {active}
                        <em> / </em>
                        <span className="denominator">{list.length}</span>
                      </>
                    ) : (
                      resolved
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="account-foot">
            <Solvency balance={ledger?.balance ?? null} locked={total} />
            <code>realmBalance ≥ totalLocked</code>
          </div>
        </section>
        <div className="workbench">
          <aside
            className={'directory ' + (directoryOpen ? 'mobile-open' : '')}
          >
            <header className="dir-title">
              <h2>
                <FolderClosed size={18} />
                Pact directory <small>{list.length}</small>
              </h2>
              <button
                onClick={() => setComposer(true)}
                className="primary new-pact"
                title="New escrow pact"
                aria-label="New escrow pact"
              >
                <Plus size={15} />
                New pact
              </button>
            </header>
            <button
              className="mobile-dir"
              aria-expanded={directoryOpen}
              onClick={() => setDirectoryOpen(!directoryOpen)}
            >
              Browse pacts{' '}
              <span>
                {p?.title ?? filter}
                <ChevronDown size={14} />
              </span>
            </button>
            <div className="dir-content">
              <div className="filter">
                {['All', 'Active', 'Disputed', 'Settled'].map((s) => (
                  <button
                    key={s}
                    aria-pressed={filter === s}
                    onClick={() => {
                      setFilter(s)
                      setWhich(0)
                      setDraft(null)
                      setTab('Milestones')
                      setExpanded(-1)
                      setPolicy(false)
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="directory-list">
                {filtered.map((item) => (
                  <Card
                    key={item.id}
                    p={item}
                    selected={p?.id === item.id}
                    choose={() => select(item)}
                  />
                ))}
                {!filtered.length && (
                  <p className="empty">
                    {ledger
                      ? 'No pacts match this filter.'
                      : 'Loading sandbox…'}
                  </p>
                )}
              </div>
            </div>
          </aside>
          <section className="sheet" ref={sheet} aria-label="Pact audit sheet">
            {p && ledger ? (
              <>
                <header className="sheet-head">
                  <div className="audit-kicker">
                    <span>
                      <FileText size={14} />
                      Pact audit sheet
                    </span>
                    <span className="serial">
                      #{String(p.id).padStart(3, '0')}
                    </span>
                  </div>
                  <div className="audit-title">
                    <h2>{p.title}</h2>
                    <Badge status={stateOf(p)} />
                  </div>
                  <p>{p.specSummary}</p>
                  <div className="summary-grid">
                    <div>
                      <small>Locked balance</small>
                      <b>
                        {gnot(locked(p), true)} <em>GNOT</em>
                      </b>
                    </div>
                    <div>
                      <small>Deadline block</small>
                      <b
                        className={height >= p.deadlineHeight ? 'rejected' : ''}
                      >
                        {fmt(p.deadlineHeight)}
                      </b>
                    </div>
                    <div>
                      <small>Arbiter quorum</small>
                      <b>
                        {p.quorum} <em>of</em> {p.arbiters.length}
                      </b>
                    </div>
                  </div>
                </header>
                <button
                  className="policy-toggle"
                  aria-expanded={policy}
                  onClick={() => setPolicy(!policy)}
                >
                  <span>
                    <ShieldCheck size={15} /> Parties & session-key policy
                  </span>
                  <span className="version">
                    v1.8.1{' '}
                    <ChevronDown className={policy ? 'rotate' : ''} size={14} />
                  </span>
                </button>
                {policy && <Policy p={p} height={height} />}
                <nav className="sheet-tabs" aria-label="Audit views">
                  {tabs.map(([name, Icon]) => (
                    <button
                      aria-current={tab === name ? 'page' : undefined}
                      key={name}
                      onClick={() => setTab(name)}
                    >
                      <Icon size={15} />
                      {name}
                    </button>
                  ))}
                </nav>
                {notice && (
                  <div className="inline-note" role="status">
                    <span>{notice}</span>
                    {draft && tab !== 'Transaction' && (
                      <button onClick={() => setTab('Transaction')}>
                        View call <ArrowRight size={12} />
                      </button>
                    )}
                    <button
                      aria-label="Dismiss update"
                      onClick={() => setNotice('')}
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
                {tab === 'Milestones' ? (
                  <Milestones
                    p={p}
                    height={height}
                    expanded={expanded}
                    setExpanded={setExpanded}
                    act={(func, idx) => setAction({ func, idx })}
                    verify={(i) => {
                      setProof(i)
                      setTab('Proof verifier')
                    }}
                  />
                ) : tab === 'Proof verifier' ? (
                  <Verifier key={p.id + ':' + proof} p={p} start={proof} />
                ) : tab === 'Transaction' && call ? (
                  <Builder
                    key={encode(call) + realm + String(draft?.prepared)}
                    call={call}
                    realm={realm}
                    prepared={Boolean(draft?.prepared)}
                    wallet={wallet}
                    connect={connect}
                    refresh={() => {
                      if (live) void refresh()
                    }}
                  />
                ) : (
                  <Preview
                    p={p}
                    height={height}
                    realm={realm}
                    live={live}
                    back={() => setTab('Milestones')}
                  />
                )}
                <div className="sheet-foot">
                  <LockKeyhole size={12} />
                  <span>
                    {live
                      ? 'Onyx-1 realm state'
                      : 'Sandbox state · stored on this device'}
                  </span>
                </div>
              </>
            ) : (
              <div className="empty">
                <FileCheck2 />
                <h3>{ledger ? 'No pact selected' : 'Opening ledger…'}</h3>
                {ledger && (
                  <button onClick={() => setFilter('All')}>
                    View all pacts <ChevronRight size={14} />
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
        <footer>
          <span>
            <Box size={14} /> TallyPact
          </span>
          <span>Gno.land · Onyx testnet</span>
        </footer>
      </main>
      {targetHeight !== null && !live && (
        <Modal
          title="Advance sandbox block"
          close={() => setTargetHeight(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                setSandbox(await advanceHeight(targetHeight))
                setTargetHeight(null)
              } catch (error) {
                setBlockError(message(error))
              }
            }}
          >
            <label>
              Target block height
              <input
                type="number"
                required
                min={height + 1}
                value={targetHeight || ''}
                onChange={(e) => setTargetHeight(Number(e.target.value))}
              />
              <small>Current sandbox block · {fmt(height)}</small>
            </label>
            {p && p.deadlineHeight > height && (
              <button
                type="button"
                onClick={() => setTargetHeight(p.deadlineHeight)}
              >
                Use pact deadline · {fmt(p.deadlineHeight)}
              </button>
            )}
            {blockError && (
              <p role="alert" className="error">
                {blockError}
              </p>
            )}
            <div className="form-end">
              <button type="button" onClick={() => setTargetHeight(null)}>
                Cancel
              </button>
              <button className="primary">Advance block</button>
            </div>
          </form>
        </Modal>
      )}
      {composer && (
        <Composer
          live={live}
          wallet={wallet}
          height={height}
          close={() => setComposer(false)}
          apply={apply}
        />
      )}
      {action && p && (
        <ActionForm
          key={action.func + action.idx}
          p={p}
          {...action}
          live={live}
          wallet={wallet}
          height={height}
          close={() => setAction(null)}
          apply={apply}
        />
      )}
      {editing && (
        <Modal title="Realm connection" close={() => setEditing(false)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              const val = realmInput.trim()
              if (!realmValid(val)) return
              setRealm(val)
              try {
                localStorage.setItem('tallypact.realm', val)
              } catch {}
              resetView()
              setLive(false)
              setEditing(false)
              void refresh(val)
            }}
          >
            <label>
              Realm path
              <input
                className="mono"
                value={realmInput}
                onChange={(e) => setRealmInput(e.target.value)}
                required
                pattern="gno\.land/r/[a-z0-9_]+(/[a-z0-9_]+)+"
              />
            </label>
            <label>
              Onyx-1 RPC<code>https://rpc.onyx.testnets.gno.land:443</code>
            </label>
            <button className="primary">
              Connect to realm <ArrowRight size={15} />
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
