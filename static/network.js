import config from '../testnet.json'
import items from '../items-testnet.json'
import {address,u32,str,read,remote,prepare,submit,decode} from '../stellar.js'
import {donation,cities,categories} from '../donations.js'
const {Contract,StrKey,xdr}=globalThis.StellarSdk
const contract=new Contract(config.contract)
const itemContract=new Contract(items.contract)
function wallet(value){
  if(typeof value!=='string'||!StrKey.isValidEd25519PublicKey(value))throw Error('Dirección pública inválida.')
  return value
}
function operation(input){
  const pub=address(wallet(input.wallet))
  if(input.action==='record'){
    const d=donation(input)
    const target=categories.indexOf(d.category)>=3?itemContract:contract
    return target.call('record',pub,u32(cities.indexOf(d.city)),u32(categories.indexOf(d.category)),u32(d.units),str(d.name||''),str(d.description))
  }
  const target=address(wallet(input.organizer))
  if(input.action==='revoke')return contract.call('revoke',target)
  if(input.action==='grant' && cities.includes(input.city))return contract.call('grant',target,u32(cities.indexOf(input.city)))
  throw Error('Operación inválida.')
}
export async function api(path, data){
  const url=new URL(path,'https://local.invalid/')
  if(url.pathname==='/role'){
    const pub=wallet(url.searchParams.get('wallet'))
    const owner=await read(config.contract,config.source,'owner')
    const city=pub===owner?null:await read(config.contract,config.source,'city_of',address(pub))
    return {owner:pub===owner,city:cities[city]||null}
  }
  if(url.pathname==='/prepare'){
    const tx=await prepare(wallet(data.wallet),operation(data))
    return {xdr:tx.toXDR(),hash:tx.hash().toString('hex')}
  }
  if(url.pathname==='/submit')return {hash:await submit(data.signed)}
  if(url.pathname==='/status')return remote('getTransaction',{hash:url.searchParams.get('hash')})
  if(url.pathname==='/archive')return []
  throw Error('Operación desconocida')
}
const topic=xdr.ScVal.scvSymbol('donation').toXDR('base64')
function feed(config){
const entries=new Map()
let lastLedger=config.ledger, loading
function save(r,hash){
  entries.set(r.id,{id:r.id,name:r.donor||null,description:r.detail,organizer:r.organizer,city:cities[r.city],category:categories[r.category],units:r.units,created:new Date(Number(r.timestamp)*1000).toISOString(),hash})
}
async function sync(){
  const {latestLedger,oldestLedger}=await remote('getHealth')
  let start=Math.max(lastLedger,oldestLedger)
  if(lastLedger<oldestLedger){
    const count=await read(config.contract,config.source,'count')
    for(let id=1;id<=count;id++)if(!entries.has(id))save(await read(config.contract,config.source,'get',u32(id)),null)
  }
  while(start<=latestLedger){
    const end=Math.min(start+9999,latestLedger+1)
    let cursor
    do{
      const pagination={limit:200}
      const query={filters:[{type:'contract',contractIds:[config.contract],topics:[[topic,'*']]}],pagination}
      if(cursor)pagination.cursor=cursor
      else Object.assign(query,{startLedger:start,endLedger:end})
      const {events}=await remote('getEvents',query)
      for(const e of events)if(e.ledger<end&&e.contractId===config.contract&&e.inSuccessfulContractCall!==false)save(decode(e.value),e.txHash)
      cursor=events.length===200&&events.at(-1).ledger<end?events.at(-1).id:null
    }while(cursor)
    lastLedger=start=end
  }
  return [...entries.values()].sort((a,b)=>b.id-a.id)
}
return ()=>loading||=(sync().finally(()=>{loading=null}))
}
const feeds=[feed(config),feed(items)]
export async function list(){
  return (await Promise.all(feeds.map(load=>load()))).flat().sort((a,b)=>b.created.localeCompare(a.created)||b.id-a.id)
}
