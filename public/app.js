import {requestAccess,signTransaction,getNetwork,getAddress,isAllowed} from './wallet.js'
const $ = selector => document.querySelector(selector)
const form = $('#form')
const modal = $('#modal')
const fields = form.elements
const format = new Intl.NumberFormat('es-BO', {maximumFractionDigits:2})
const date = new Intl.DateTimeFormat('es-BO', {timeZone:'America/La_Paz',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
let entries = null
let city = null
let wallet = null
let role = null
let busy = false
let version = 0

function render() {
  if (!entries) return
  const visible = entries.filter(item => !city || item.city === city)
  const totals = {Dinero:0,Juguetes:0,Ropa:0,Frazadas:0,Alimentos:0,'Otros artículos':0}
  for (const item of visible) totals[item.category] += item.units
  $('#cash').textContent = 'Bs ' + format.format(totals.Dinero / 100)
  $('#toys').textContent = format.format(totals.Juguetes)
  $('#clothes').textContent = format.format(totals.Ropa)
  $('#blankets').textContent=format.format(totals.Frazadas)
  $('#food').textContent=format.format(totals.Alimentos)
  $('#other').textContent=format.format(totals['Otros artículos'])
  $('#count').textContent = visible.length + (visible.length === 1 ? ' aporte' : ' aportes')
  $('#status').textContent = visible.length ? '' : 'Todavía no se registraron aportes' + (city ? ' en '+city : '') + '.'
  $('#list').replaceChildren(...visible.map(item => {
    const li = document.createElement('li')
    const title = document.createElement('strong')
    title.textContent = item.name || 'Anónimo'
    const amount = document.createElement('b')
    amount.textContent = item.category === 'Dinero' ? 'Bs ' + format.format(item.units / 100) : item.category+' · '+format.format(item.units)+' '+(item.units===1?'unidad':'unidades')
    const detail = document.createElement('small')
    detail.textContent = [item.city,date.format(new Date(item.created)),item.description].filter(Boolean).join(' · ') + ' · '
    if (item.hash) {
      const link = document.createElement('a')
      link.textContent = 'Ver comprobante ↗'
      link.href = 'https://stellar.expert/explorer/testnet/tx/'+item.hash
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      detail.append(link)
    } else detail.append('Recuperado del contrato')
    const author = document.createElement('small')
    author.textContent = 'Registrado por '+item.organizer
    li.append(title,amount,detail,author)
    return li
  }))
}
async function refresh() {
  const current = ++version
  try {
    const response = await fetch('/api/donations')
    if (!response.ok) throw Error()
    const data = await response.json()
    if (current !== version) return
    entries = data
    render()
  } catch {
    if (current === version) $('#status').textContent = 'No se pudo actualizar el registro. Reintentaremos en unos segundos.'
  }
}
$('#filters').onclick = event => {
  if (event.target.tagName !== 'BUTTON') return
  for (const button of $('#filters').children) button.setAttribute('aria-pressed', String(button === event.target))
  city = event.target === $('#filters').firstElementChild ? null : event.target.textContent
  render()
}
function updateFields() {
  const money = fields.category.value === 'Dinero'
  Object.assign(fields.quantity,{step:money?'0.01':'1',min:money?'0.01':'1',max:money?'9999999.99':'9999999'})
  $('#units').textContent = money ? 'Monto en bolivianos' : 'Cantidad de unidades'
  $('#detail').textContent = money ? 'Detalle (opcional y público)' : 'Descripción pública de lo recibido'
  fields.description.placeholder = ({Frazadas:'Ej. frazadas de dos plazas',Alimentos:'Ej. bolsas de arroz de 1 kg','Otros artículos':'Ej. kits de higiene'})[fields.category.value] || ''
  fields.description.required = !money
  fields.name.disabled = fields.anonymous.checked
  fields.name.required = !fields.anonymous.checked
  $('#name-label').hidden = fields.anonymous.checked
  if (fields.anonymous.checked) fields.name.value = ''
}
fields.category.onchange = fields.anonymous.onchange = updateFields
const network='Test SDF Network ; September 2015'
const note=text=>{for(const id of ['#feedback','#admin-feedback'])$(id).textContent=text}
async function api(path,data){
  const response=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'Error de conexión.')
  return result
}
function controls(){
  const waiting=busy||Boolean(sessionStorage.getItem('navidad-pending'))
  $('#entry').disabled=waiting||!(role?.owner||role?.city)
  fields.city.disabled=Boolean(role?.city)
  if(role?.city)fields.city.value=role.city
  $('#manage').hidden=!role?.owner
  $('#connect').hidden=Boolean(wallet)
  $('#open').hidden=!(role?.city||role?.owner)
  $('#connected').hidden=!wallet
  $('#connected').textContent=wallet?(wallet.slice(0,5)+'…'+wallet.slice(-4)):''
  $('#connected').title=wallet||''
  if(!role?.owner && $('#management').open)$('#management').close()
  for(const button of $('#admin').querySelectorAll('button'))button.disabled=waiting
}
$('#open').onclick=()=>modal.showModal()
$('#close').onclick=()=>modal.close()
$('#manage').onclick=()=>{if(role?.owner)$('#management').showModal()}
$('#close-admin').onclick=()=>$('#management').close()
let connecting=false
async function connect(prompt){
  if(connecting)return
  connecting=true
  $('#connect').disabled=true
  try{
    if(!prompt && !(await isAllowed()).isAllowed){
      wallet=null;role=null
      $('#role').textContent='Conecta la wallet que registró el equipo en Stellar Testnet.'
      return
    }
    const result=prompt?await requestAccess():await getAddress()
    if(result.error||!result.address)throw Error('Abre esta app con Freighter instalado y autoriza la conexión.')
    if((await getNetwork()).networkPassphrase!==network)throw Error('Selecciona Testnet en Freighter.')
    const next=await api('role?wallet='+encodeURIComponent(result.address))
    wallet=result.address; role=next
    $('#connection-error').hidden=Boolean(role.owner||role.city)
    $('#connection-error').textContent='Wallet conectada sin permiso para registrar aportes.'
    $('#role').textContent=(role.owner?'Owner · Todas las ciudades':role.city?'Organizador · '+role.city:'Wallet sin permiso para registrar')+' · '+wallet
  }catch(error){
    wallet=null;role=null
    $('#role').textContent=error.message
    if(prompt){$('#connection-error').textContent=error.message;$('#connection-error').hidden=false}
  }finally{connecting=false;$('#connect').disabled=false;controls()}
}
$('#connect').onclick=()=>connect(true)
window.addEventListener('focus',()=>{if(!busy)connect(false)})
connect(false)
async function checkPending(){
  const raw=sessionStorage.getItem('navidad-pending')
  if(!raw)return
  const pending=JSON.parse(raw)
  try{
    const result=await api('status?hash='+pending.hash)
    if(result.status==='SUCCESS'||result.status==='FAILED'){
      sessionStorage.removeItem('navidad-pending')
      note(result.status==='SUCCESS'?'Transacción confirmada en Stellar Testnet.':'La transacción falló. Puedes volver a intentarlo.')
      if(result.status==='SUCCESS' && pending.action==='record'){form.reset();updateFields()}
      controls()
      await refresh()
    }else if(result.status==='NOT_FOUND' && Date.now()>pending.expires+60000){
      sessionStorage.removeItem('navidad-pending');controls()
      note('La firma expiró sin confirmación. Revisa los eventos antes de volver a registrar.')
    }else note('Esperando confirmación de Stellar Testnet…')
  }catch{note('Esperando conexión para verificar la transacción.')}
}
async function sign(data){
  if(busy||sessionStorage.getItem('navidad-pending'))return
  busy=true;controls()
  try{
    const plan=await api('prepare',{...data,wallet})
    note('Confirma la operación en Freighter.')
    const result=await signTransaction(plan.xdr,{networkPassphrase:network,address:wallet})
    if(result.error||!result.signedTxXdr)throw Error('La wallet no firmó la operación.')
    sessionStorage.setItem('navidad-pending',JSON.stringify({hash:plan.hash,action:data.action,expires:Date.now()+180000}))
    await api('submit',{signed:result.signedTxXdr})
    note('Transacción enviada. Esperando confirmación…')
  }catch(error){note(error.message)}
  finally{busy=false;controls()}
}
form.onsubmit=async event=>{
  event.preventDefault()
  await sign({...Object.fromEntries(new FormData(form)),city:fields.city.value,anonymous:fields.anonymous.checked,action:'record'})
}
$('#admin').onsubmit=async event=>{
  event.preventDefault()
  await sign({...Object.fromEntries(new FormData(event.target)),action:event.submitter.value})
}
async function archive(){
  const rows=await api('archive')
  for(const row of rows){
    const item=document.createElement('li')
    item.textContent=[row.name||'Anónimo',row.city,row.category==='Dinero'?'Bs '+format.format(row.units/100):row.units+' · '+row.category,row.description,date.format(new Date(row.created))].filter(Boolean).join(' · ')
    $('#old').append(item)
  }
  $('#archive').hidden=!rows.length
}
archive().catch(()=>{})
controls()
checkPending()
refresh()
setInterval(checkPending,5500)
setInterval(refresh,15000)
