import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync, readFileSync} from 'node:fs'
import {dirname, extname} from 'node:path'
import {createHash, timingSafeEqual} from 'node:crypto'
import {donation} from './donations.js'
import {startAnchoring} from './anchor.js'

const path = process.env.DATABASE_PATH || 'data/navidad.sqlite'
mkdirSync(dirname(path), {recursive:true})
const db = new DatabaseSync(path)
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS donations (
 id TEXT PRIMARY KEY, payload TEXT NOT NULL, digest TEXT NOT NULL, created TEXT NOT NULL,
 confirmed INTEGER NOT NULL DEFAULT 0, hash TEXT, envelope TEXT
)`)
const token = process.env.OPERATOR_TOKEN
if (token && token.length < 16) throw Error('OPERATOR_TOKEN debe tener al menos 16 caracteres.')
const sha = value => createHash('sha256').update(value).digest()
const publicRow = row => ({id:row.id, ...JSON.parse(row.payload), created:row.created, digest:row.digest, hash:row.confirmed ? row.hash : null})
const assets = new Map(['index.html','app.js','style.css','logo.png','anton.woff2'].map(file => ['/'+file,readFileSync(new URL('./public/'+file,import.meta.url))]))
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.woff2':'font/woff2'}
startAnchoring(db, process.env.STELLAR_SECRET)
createServer(async (req,res) => {
  const url = new URL(req.url, 'http://localhost')
  const json = (status, data) => {res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(data))}
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  try {
    if (req.method === 'GET' && url.pathname === '/api/donations') {
      return json(200, db.prepare('SELECT * FROM donations ORDER BY rowid DESC').all().map(publicRow))
    }
    if (req.method === 'POST' && url.pathname === '/api/donations') {
      if (!token) return json(503,{error:'El acceso del equipo está pendiente de configuración.'})
      if (!timingSafeEqual(sha(req.headers.authorization || ''),sha('Bearer '+token))) return json(401,{error:'Revisa la clave del equipo.'})
      let raw = ''
      for await (const chunk of req) {
        raw += chunk.toString('latin1')
        if (raw.length > 4096) return json(413,{error:'El registro es demasiado largo.'})
      }
      let id, payload
      try {
        const input = JSON.parse(Buffer.from(raw,'latin1').toString('utf8'))
        id = input.id
        if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw Error('Identificador inválido.')
        payload = JSON.stringify(donation(input))
      } catch (error) {return json(400,{error:error.message})}
      const existing = db.prepare('SELECT * FROM donations WHERE id=?').get(id)
      if (existing) return existing.payload === payload ? json(200,publicRow(existing)) : json(409,{error:'Ese comprobante ya corresponde a otro aporte.'})
      const created = new Date().toISOString()
      const digest = sha(JSON.stringify([id,created,JSON.parse(payload)])).toString('hex')
      db.prepare('INSERT INTO donations(id,payload,digest,created) VALUES(?,?,?,?)').run(id,payload,digest,created)
      return json(201,{id,digest})
    }
    const file = url.pathname === '/' ? '/index.html' : url.pathname
    if (req.method === 'GET' && assets.has(file)) {
      res.writeHead(200,{'Content-Type':types[extname(file)]})
      return res.end(assets.get(file))
    }
    json(404,{error:'Página no encontrada.'})
  } catch (error) {console.error(error.message); json(500,{error:'No se pudo completar la solicitud.'})}
}).listen(Number(process.env.PORT || 3000), () => console.log('Colecta lista.'))
