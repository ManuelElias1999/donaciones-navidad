import {cities,categories,decode,read,remote,u32} from './stellar.js'
import {xdr} from '@stellar/stellar-sdk'
const topic=xdr.ScVal.scvSymbol('donation').toXDR('base64')

export function eventFeed(db, config) {
  db.exec(`CREATE TABLE IF NOT EXISTS chain_records(contract TEXT,id INTEGER,data TEXT,PRIMARY KEY(contract,id));
    CREATE TABLE IF NOT EXISTS progress(contract TEXT PRIMARY KEY,next INTEGER)`)
  const insert=db.prepare('INSERT OR REPLACE INTO chain_records VALUES(?,?,?)')
  const progress=db.prepare('INSERT OR REPLACE INTO progress VALUES(?,?)')
  const {contract,source}=config
  function save(record, hash){
    const row={id:record.id, city:cities[record.city], category:categories[record.category],
      units:record.units,name:record.donor || null,description:record.detail,organizer:record.organizer,
      created:new Date(Number(record.timestamp)*1000).toISOString(),hash}
    insert.run(contract,row.id,JSON.stringify(row))
  }
  let inFlight, checkedAt=0
  async function sync(){
    let start=db.prepare('SELECT next FROM progress WHERE contract=?').get(contract)?.next ?? config.ledger
    const {latestLedger,oldestLedger}=await remote('getHealth')
    if(start < oldestLedger){
      // Recover event payloads from persistent contract storage after a prolonged outage.
      const count=await read(contract,source,'count')
      for(let i=1;i<=count;i++){
        if(!db.prepare('SELECT 1 FROM chain_records WHERE contract=? AND id=?').get(contract,i))
          save(await read(contract,source,'get',u32(i)),null)
      }
      start=oldestLedger
    }
    while(start<=latestLedger){
      const end=Math.min(start+9999,latestLedger+1)
      let cursor
      do {
        const pagination={limit:200}
        const query={filters:[{type:'contract',contractIds:[contract],topics:[[topic,'*']]}],pagination}
        if(cursor) pagination.cursor=cursor
        else Object.assign(query,{startLedger:start,endLedger:end})
        const page=await remote('getEvents',query)
        for(const event of page.events){
          if(event.ledger<end && event.contractId===contract && event.inSuccessfulContractCall!==false)
            save(decode(event.value),event.txHash)
        }
        cursor=page.events.length===200 && page.events.at(-1).ledger<end ? page.events.at(-1).id : null
      } while(cursor)
      start=end
      progress.run(contract,start)
    }
    checkedAt=Date.now()
  }
  return async function list(){
    if(Date.now()-checkedAt>8000){
      inFlight ||= sync().finally(()=>{inFlight=null})
      await inFlight
    }
    return db.prepare('SELECT data FROM chain_records WHERE contract=? ORDER BY id DESC').all(contract).map(row=>JSON.parse(row.data))
  }
}
