import {
  addressFromBytes,
  check,
  locked,
  RPC,
  sum,
  validAddress,
} from './domain'
import type { Call, Ledger } from './domain'
import { parseJSON, verifyLedger } from './data'
async function request(path: string, signal: AbortSignal) {
  const res = await fetch(RPC + path, { signal, cache: 'no-store' })
  check(res.ok, 'RPC returned HTTP ' + res.status + '.')
  const body = await res.json()
  check(!body.error, body.error?.data || 'RPC request failed.')
  return body.result
}
export async function chainHeight(signal: AbortSignal) {
  const r = await request('/status', signal)
  check(r.node_info.network === 'onyx-1', 'The RPC returned a different chain.')
  const h = Number(r.sync_info.latest_block_height)
  check(Number.isSafeInteger(h) && h > 0, 'Invalid RPC height.')
  return h
}
export async function query(
  path: string,
  data: string,
  signal: AbortSignal,
  height?: number,
) {
  const params = new URLSearchParams({
    path: JSON.stringify(path),
    data:
      '0x' +
      Array.from(new TextEncoder().encode(data), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join(''),
  })
  if (height) params.set('height', String(height))
  const r = await request('/abci_query?' + params, signal),
    base = r.response.ResponseBase ?? r.response
  check(
    !base.Error && !base.error && !Number(base.code || 0),
    base.Log || base.log || 'Realm query failed.',
  )
  const raw = base.Data ?? base.data ?? r.response.value
  check(typeof raw === 'string', 'Realm returned no data.')
  return new TextDecoder().decode(
    Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
  )
}
export async function getLedger(
  realm: string,
  height: number,
  signal: AbortSignal,
): Promise<Ledger> {
  const data = parseJSON(
    await query('vm/qrender', realm + ':json/pacts', signal, height),
  )
  check(data.chainId === 'onyx-1', 'Unexpected realm chain ID.')
  let balance: bigint | null = null
  try {
    const bytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('pkgPath:' + realm),
    )
    const addr = addressFromBytes(new Uint8Array(bytes).slice(0, 20))
    const coins = JSON.parse(
      await query('bank/balances/' + addr, '', signal, height),
    )
    check(
      typeof coins === 'string' &&
        (!coins ||
          coins.split(',').every((c) => /^\d+[a-zA-Z0-9/._-]+$/.test(c))),
      'Unknown balance format.',
    )
    balance = BigInt(coins.match(/(?:^|,)(\d+)ugnot(?:,|$)/)?.[1] ?? 0)
  } catch {
    signal.throwIfAborted()
  }
  const ledger = verifyLedger({
    height: data.height,
    pacts: data.pacts.slice().reverse(),
    balance,
  })
  check(
    data.totalLockedUgnot === sum(ledger.pacts.map(locked)) &&
      data.totalReleasedUgnot ===
        sum(ledger.pacts.map((p) => p.releasedUgnot)) &&
      data.totalRefundedUgnot ===
        sum(ledger.pacts.map((p) => p.refundedUgnot)) &&
      data.totalPacts === ledger.pacts.length,
    'Realm totals disagree with the pact registry.',
  )
  return ledger
}
interface WalletResult {
  status: string
  type: string
  message: string
  data: { address?: string; chainId?: string; hash?: string }
}
interface Adena {
  AddEstablish(name: string): Promise<WalletResult>
  GetAccount(): Promise<WalletResult>
  DoContract(transaction: ReturnType<typeof payload>): Promise<WalletResult>
}
declare global {
  interface Window {
    adena?: Adena
  }
}
export async function account() {
  const r = await window.adena!.GetAccount()
  check(
    r.status === 'success' && r.data.address && validAddress(r.data.address),
    r.message || 'Adena account unavailable.',
  )
  check(
    r.data.chainId === 'onyx-1',
    'Select Onyx (onyx-1) in Adena, then reconnect.',
  )
  return r.data.address
}
export const payload = (call: Call, realm: string) => ({
  messages: [
    {
      type: '/vm.m_call',
      value: {
        caller: call.caller,
        send: call.send,
        pkg_path: realm,
        func: call.func,
        args: call.args,
      },
    },
  ],
})
const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'"
export function command(call: Call, realm: string) {
  const flags = [
    '-pkgpath ' + quote(realm),
    '-func ' + call.func,
    ...call.args.map((a) => '-args ' + quote(a)),
    ...(call.send ? ['-send ' + quote(call.send)] : []),
    '-gas-fee 20000ugnot -gas-wanted 2000000',
    '-chainid onyx-1 -remote ' + RPC,
    ...(call.session ? ['-master ' + quote(call.caller)] : []),
  ]
  return (
    'gnokey maketx call ' +
    flags.join(' \\\n  ') +
    ' \\\n  ' +
    quote(call.session || call.caller)
  )
}
