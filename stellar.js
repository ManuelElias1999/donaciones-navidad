import {Account, Address, Contract, Networks, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr} from '@stellar/stellar-sdk'

export const endpoint = 'https://soroban-testnet.stellar.org'
export const cities = ['La Paz','Cochabamba','Santa Cruz']
export const categories = ['Dinero','Juguetes','Ropa', 'Frazadas', 'Alimentos', 'Otros artículos']
export const u32 = n => nativeToScVal(n,{type:'u32'})
export const address = value => new Address(value).toScVal()
export const str = value => nativeToScVal(value,{type:'string'})
export const decode = value => scValToNative(xdr.ScVal.fromXDR(value,'base64'))

export async function remote(method, params = {}) {
  const response = await fetch(endpoint,{method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(40000)})
  if (!response.ok) throw Error('Stellar RPC: '+response.status)
  const data = await response.json()
  if (data.error) throw Error(data.error.message)
  return data.result
}

export async function unsigned(pub, operation) {
  const response = await fetch('https://horizon-testnet.stellar.org/accounts/'+encodeURIComponent(pub),{signal:AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('La wallet debe estar financiada en Testnet.')
  const account = await response.json()
  return new TransactionBuilder(new Account(pub,account.sequence),{fee:'1000',networkPassphrase:Networks.TESTNET})
    .addOperation(operation).setTimeout(180).build()
}
export async function prepare(pub, operation) {
  const tx = await unsigned(pub,operation)
  const simulation = await remote('simulateTransaction',{transaction:tx.toXDR()})
  if (simulation.error) throw Error('El contrato rechazó la operación. Verifica los permisos, la ciudad y los datos.')
  if (simulation.restorePreamble) throw Error('Hay entradas archivadas que deben restaurarse en Stellar.')
  return rpc.assembleTransaction(tx,simulation).build()
}

export async function read(contract, source, method, ...args) {
  // Simulation of a read-only invocation does not consume the source sequence.
  const tx = new TransactionBuilder(new Account(source,'0'),{fee:'100',networkPassphrase:Networks.TESTNET})
    .addOperation(new Contract(contract).call(method,...args)).setTimeout(120).build()
  const sim = await remote('simulateTransaction',{transaction:tx.toXDR()})
  if (sim.error || !sim.results?.[0]) throw Error('No se pudo leer el contrato.')
  return decode(sim.results[0].xdr)
}

export async function submit(xdrEnvelope) {
  const sent = await remote('sendTransaction',{transaction:xdrEnvelope})
  if (!['DUPLICATE','PENDING'].includes(sent.status)) throw Error('Stellar rechazó la transacción: '+sent.status)
  return sent.hash
}
