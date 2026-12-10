import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {dirname,extname} from 'node:path'
import {Contract,Networks,StrKey,TransactionBuilder} from '@stellar/stellar-sdk'
import {eventFeed} from './events.js'
import {donation} from './donations.js'
import {cities,categories,read,prepare,submit,remote,address,u32,str} from './stellar.js'

const config=JSON.parse(readFileSync(new URL('./testnet.json',import.meta.url)))
const items=JSON.parse(readFileSync(new URL('./items-testnet.json',import.meta.url)))
const contract=new Contract(config.contract)
const itemContract=new Contract(items.contract)
const path=process.env.DATABASE_PATH || 'data/navidad.sqlite'
mkdirSync(dirname(path),{recursive:true})
const db=new DatabaseSync(path)
const feeds=[eventFeed(db,config),eventFeed(db,items)]
async function list(){
  return (await Promise.all(feeds.map(load=>load()))).flat().sort((a,b)=>b.created.localeCompare(a.created)||b.id-a.id)
}
const files=['index.html','app.js','network.js','wallet.js','style.css','logo.png','anton.woff2']
const assets=new Map(files.map(file=>['/'+file,readFileSync(new URL('./public/'+file,import.meta.url))]))
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'}
async function body(req){
  const chunks=[]
  let size=0
  for await(const part of req){
    size+=part.length
    if(size>30000)throw Error('Solicitud demasiado grande.')
    chunks.push(part)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}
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
createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost')
  const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  try{
    if(req.method==='GET'){
      if(url.pathname==='/api/donations')return json(200,await list())
      if(url.pathname==='/api/archive'){
        const exists=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='donations'").get()
        const rows=exists?db.prepare('SELECT payload,created FROM donations ORDER BY rowid DESC').all():[]
        return json(200,rows.map(row=>({...JSON.parse(row.payload),created:row.created})))
      }
      if(url.pathname==='/api/config')return json(200,config)
      if(url.pathname==='/api/role'){
        const pub=wallet(url.searchParams.get('wallet'))
        const owner=await read(config.contract,config.source,'owner')
        const city=pub===owner?null:await read(config.contract,config.source,'city_of',address(pub))
        return json(200,{owner:pub===owner,city:cities[city]||null})
      }
      if(url.pathname==='/api/status'){
        const hash=url.searchParams.get('hash')
        if(!/^[0-9a-f]{64}$/.test(hash))throw Error('Hash inválido.')
        return json(200,{status:(await remote('getTransaction',{hash})).status})
      }
      const file=url.pathname==='/'?'/index.html':url.pathname
      if(assets.has(file)){res.writeHead(200,{'Content-Type':types[extname(file)]});return res.end(assets.get(file))}
    }
    if(req.method==='POST' && url.pathname==='/api/prepare'){
      const input=await body(req)
      const tx=await prepare(wallet(input.wallet),operation(input))
      return json(200,{xdr:tx.toXDR(),hash:tx.hash().toString('hex')})
    }
    if(req.method==='POST' && url.pathname==='/api/submit'){
      const {signed}=await body(req)
      const tx=TransactionBuilder.fromXDR(signed,Networks.TESTNET)
      const ops=tx.operations
      if(ops.length!==1 || ops[0].type!=='invokeHostFunction' || ops[0].func.switch().name!=='hostFunctionTypeInvokeContract')throw Error('Invocación inválida.')
      const call=ops[0].func.invokeContract()
      const method=call.functionName().toString()
      const destination=call.contractAddress().toXDR('base64')
      const allowed=destination===contract.address().toScAddress().toXDR('base64')?['record','grant','revoke']:
        destination===itemContract.address().toScAddress().toXDR('base64')?['record']:[]
      if(!allowed.includes(method))throw Error('Contrato o función inválidos.')
      return json(200,{hash:await submit(signed)})
    }
    return json(404,{error:'Ruta no encontrada.'})
  }catch(error){console.error(error.message);json(400,{error:error.message})}
}).listen(Number(process.env.PORT||3000),()=>console.log('Colecta Testnet lista.'))
