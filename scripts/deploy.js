import {readFileSync,writeFileSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import {Address,Keypair,Operation} from '@stellar/stellar-sdk'
import {prepare,submit,remote,address,read} from '../stellar.js'
const signer = Keypair.fromSecret(process.env.STELLAR_SECRET)
const items=process.argv.includes('--items')
const registry=items?JSON.parse(readFileSync('testnet.json','utf8')):null
const owner = items?await read(registry.contract,registry.source,'owner'):process.env.OWNER_ADDRESS
address(owner)
const source = signer.publicKey()
const wasm = readFileSync(new URL('../contract/target/wasm32v1-none/release/navidad.wasm',import.meta.url))
async function send(op) {
  const tx = await prepare(source,op)
  tx.sign(signer)
  const hash = await submit(tx.toXDR())
  console.log('Transacción enviada',hash)
  for(let i=0;i<60;i++){
    const result=await remote('getTransaction',{hash})
    if(result.status==='SUCCESS')return {hash,ledger:result.ledger}
    if(result.status==='FAILED')throw Error('Transacción fallida: '+hash)
    await new Promise(resolve=>setTimeout(resolve,1500))
  }
  throw Error('Consulta la transacción antes de reintentar: '+hash)
}
const wasmHash=createHash('sha256').update(wasm).digest()
await send(Operation.uploadContractWasm({wasm}))
const salt=randomBytes(32)
const deployment=await send(Operation.createCustomContract({address:new Address(source),salt,wasmHash,constructorArgs:[address(items?registry.contract:owner)]}))
// The created contract address is returned by the simulation; derive the same ID from its preimage.
const {xdr,hash,StrKey,Networks}=await import('@stellar/stellar-sdk')
const preimage=xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({address:new Address(source).toScAddress(),salt}))
const full=xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({networkId:hash(Buffer.from(Networks.TESTNET)),contractIdPreimage:preimage}))
const id=StrKey.encodeContract(hash(full.toXDR()))
if(await read(id,source,'owner')!==owner)throw Error('No se pudo verificar el owner')
const config={contract:id,owner,source,ledger:deployment.ledger,transaction:deployment.hash,wasm:wasmHash.toString('hex')}
if(items && await read(id,source,'registry')!==registry.contract)throw Error('Registro de permisos incorrecto')
writeFileSync(items?'items-testnet.json':'testnet.json',JSON.stringify(config,null,2)+'\n')
console.log(config)
