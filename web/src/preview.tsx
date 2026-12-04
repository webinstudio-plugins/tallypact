import { gnot, locked } from './domain'
import type { Pact } from './domain'
const esc = (s: string) =>
  s.replaceAll('|', '\\|').replaceAll('\n', ' ').replaceAll('\r', '')
const tick = (s: unknown) =>
  String.fromCharCode(96) + String(s) + String.fromCharCode(96)
const coin = (n: bigint) => tick(gnot(n) + ' GNOT')
export function renderPact(p: Pact, h: number) {
  const out = ['# Pact #' + p.id + ': ' + esc(p.title), '']
  if (p.specSummary) out.push('> ' + esc(p.specSummary), '')
  out.push(
    '## Parties & Guardrails',
    '',
    '- **Client:** ' + tick(p.client),
    '- **Contractor:** ' + tick(p.contractor),
    '- **Deposit / Released / Refunded / Locked:** ' +
      [p.totalDepositUgnot, p.releasedUgnot, p.refundedUgnot, locked(p)]
        .map(coin)
        .join(' / '),
    '- **Session-Key Approval Cap:** ' +
      coin(p.sessionApproveCapUgnot) +
      ' (' +
      tick(p.sessionApproveCapUgnot + ' ugnot') +
      ' — ' +
      tick('0') +
      ' means master key strictly required)',
    '- **Created / Deadline Block:** ' +
      tick(p.createdHeight) +
      ' / ' +
      tick(p.deadlineHeight) +
      ' (current: ' +
      tick(h) +
      ')',
    '- **Arbiter Quorum:** ' + tick(p.quorum + ' of ' + p.arbiters.length),
  )
  p.arbiters.forEach((a, i) =>
    out.push('  - Arbiter ' + (i + 1) + ': ' + tick(a)),
  )
  out.push(
    '',
    '## Milestones',
    '',
    '| # | Milestone | Amount | Status | SHA-256 Digest | Auth / Settlement |',
    '| --- | --- | --- | --- | --- | --- |',
  )
  for (const m of p.milestones)
    out.push(
      '| ' +
        [
          m.index,
          esc(m.title),
          gnot(m.amountUgnot) + ' GNOT',
          '**' + m.status + '**',
          m.deliverableHash
            ? tick(
                m.deliverableHash.slice(0, 12) +
                  '…' +
                  m.deliverableHash.slice(56),
              )
            : '—',
          esc(
            m.settlementNote ||
              (m.submittedByKey
                ? 'Submitted via ' + m.submittedByKey
                : 'Awaiting deliverable'),
          ),
        ].join(' | ') +
        ' |',
    )
  for (const m of p.milestones) {
    if (!m.deliverableURI && !m.votes.length && !m.disputeReason) continue
    out.push(
      '',
      '### Milestone ' + m.index + ' Audit Log — ' + esc(m.title),
      '',
    )
    if (m.deliverableURI) {
      out.push(
        '- **Artifact URI:** ' + tick(esc(m.deliverableURI)),
        '- **SHA-256:** ' + tick(m.deliverableHash),
        '- **Submitted Block:** ' +
          tick(m.submittedHeight) +
          ' (' +
          tick(esc(m.submittedByKey)) +
          ')',
      )
      if (m.submitNotes) out.push('- **Notes:** ' + esc(m.submitNotes))
    }
    if (m.disputeReason)
      out.push(
        '- **Dispute Opened By:** ' +
          tick(m.disputeOpener) +
          ' — ' +
          esc(m.disputeReason),
      )
    if (m.votes.length) {
      out.push('- **Arbiter Votes:**')
      for (const v of m.votes)
        out.push(
          '  - ' +
            tick(v.arbiter) +
            ' -> **' +
            (v.releaseToContractor ? 'RELEASE_CONTRACTOR' : 'REFUND_CLIENT') +
            '** (block ' +
            tick(v.height) +
            '): ' +
            esc(v.rationale),
        )
    }
  }
  return out
    .concat(
      '',
      '---',
      '[Back to TallyPact Ledger](:) · [JSON View](:json/pact/' + p.id + ')',
      '',
    )
    .join('\n')
}
function inline(s: string) {
  return s
    .split(/(\*\*[^*]+\*\*|`[^`]*`)/)
    .map((part, i) =>
      part.startsWith('**') ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('`') ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    )
}
export function Markdown({
  source,
  back,
  json,
}: {
  source: string
  back: () => void
  json: () => void
}) {
  const lines = source.split('\n'),
    result = []
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i]
    if (!s) continue
    if (s.startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].startsWith('|')) {
        const row = lines[i++]
        if (!row.startsWith('| ---'))
          rows.push(
            row
              .slice(1, -1)
              .split(/(?<!\\)\|/)
              .map((c) => c.trim().replaceAll('\\|', '|')),
          )
      }
      i--
      result.push(
        <div className="md-table" key={i}>
          <table>
            <tbody>
              {rows.map((r, j) => (
                <tr key={j}>
                  {r.map((c, k) =>
                    j ? <td key={k}>{inline(c)}</td> : <th key={k}>{c}</th>,
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }
    if (s.startsWith('[')) {
      result.push(
        <div key={i} className="actions">
          <button onClick={back}>Back to ledger</button>
          <button onClick={json}>JSON view</button>
        </div>,
      )
      continue
    }
    result.push(
      s.startsWith('### ') ? (
        <h4 key={i}>{s.slice(4)}</h4>
      ) : s.startsWith('## ') ? (
        <h3 key={i}>{s.slice(3)}</h3>
      ) : s.startsWith('# ') ? (
        <h2 key={i}>{s.slice(2)}</h2>
      ) : s.startsWith('> ') ? (
        <blockquote key={i}>{s.slice(2)}</blockquote>
      ) : s === '---' ? (
        <hr key={i} />
      ) : (
        <p key={i}>{inline(s.replace(/^\s*- /, ''))}</p>
      ),
    )
  }
  return <article className="markdown">{result}</article>
}
