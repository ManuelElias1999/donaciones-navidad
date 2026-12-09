import {Account, Keypair, Memo, Networks, Operation, TransactionBuilder} from '@stellar/stellar-sdk'

const horizon = 'https://horizon-testnet.stellar.org'
async function request(path, options) {
  return fetch(horizon + path, {...options, signal: AbortSignal.timeout(18000)})
}

export function startAnchoring(db, secret) {
  if (!secret) return
  const signer = Keypair.fromSecret(secret)
  const address = signer.publicKey()
  const next = db.prepare('SELECT * FROM donations WHERE confirmed = 0 ORDER BY rowid LIMIT 1')
  let running = false
  async function tick() {
    if (running) return
    running = true
    try {
      const row = next.get()
      if (!row) return
      let {hash, envelope} = row
      if (!envelope) {
        const response = await request('/accounts/' + address)
        if (!response.ok) throw Error('Cuenta de testnet no disponible: ' + response.status)
        const account = await response.json()
        const digest = Buffer.from(row.digest, 'hex')
        const tx = new TransactionBuilder(new Account(address, account.sequence), {fee: '1000', networkPassphrase: Networks.TESTNET})
          .addMemo(Memo.hash(digest))
          .addOperation(Operation.manageData({name: 'colecta-navidad', value: digest}))
          .setTimeout(0).build()
        tx.sign(signer)
        envelope = tx.toXDR()
        hash = tx.hash().toString('hex')
        db.prepare('UPDATE donations SET envelope=?, hash=? WHERE id=?').run(envelope, hash, row.id)
      } else {
        const lookup = await request('/transactions/' + hash)
        if (lookup.ok) {
          const found = await lookup.json()
          if (found.hash === hash && found.successful) {
            db.prepare('UPDATE donations SET confirmed=1 WHERE id=?').run(row.id)
            return
          }
          if (found.hash === hash && found.successful === false) {
            db.prepare('UPDATE donations SET hash=NULL,envelope=NULL WHERE id=?').run(row.id)
            return
          }
        }
        if (lookup.status !== 404) throw Error('Consulta de transacción: ' + lookup.status)
      }
      const result = await request('/transactions', {method:'POST', body:new URLSearchParams({tx:envelope})})
      const body = await result.json()
      if (result.ok && body.successful && body.hash === hash) {
        db.prepare('UPDATE donations SET confirmed=1 WHERE id=?').run(row.id)
      } else throw Error(body.extras?.result_codes?.transaction || 'Horizon ' + result.status)
    } catch (error) {
      console.error('Comprobante pendiente.', error.message)
    } finally { running = false }
  }
  setInterval(tick, 5500).unref()
  void tick()
}
