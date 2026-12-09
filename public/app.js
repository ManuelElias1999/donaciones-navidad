const $ = selector => document.querySelector(selector)
const form = $('#form')
const modal = $('#modal')
const fields = form.elements
const format = new Intl.NumberFormat('es-BO', {maximumFractionDigits:2})
const date = new Intl.DateTimeFormat('es-BO', {timeZone:'America/La_Paz',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
let entries = null
let city = null
let requestId = null
let version = 0

function render() {
  if (!entries) return
  const visible = entries.filter(item => !city || item.city === city)
  const totals = {Dinero:0,Juguetes:0,Ropa:0}
  for (const item of visible) totals[item.category] += item.units
  $('#cash').textContent = 'Bs ' + format.format(totals.Dinero / 100)
  $('#toys').textContent = format.format(totals.Juguetes)
  $('#clothes').textContent = format.format(totals.Ropa)
  $('#count').textContent = visible.length + (visible.length === 1 ? ' aporte' : ' aportes')
  $('#status').textContent = visible.length ? '' : 'Todavía no se registraron aportes' + (city ? ' en '+city : '') + '.'
  $('#list').replaceChildren(...visible.map(item => {
    const li = document.createElement('li')
    const title = document.createElement('strong')
    title.textContent = item.name || 'Anónimo'
    const amount = document.createElement('b')
    amount.textContent = item.category === 'Dinero' ? 'Bs ' + format.format(item.units / 100) : format.format(item.units) + (item.category === 'Ropa' ? ' prendas' : ' juguetes')
    const detail = document.createElement('small')
    detail.textContent = [item.city,date.format(new Date(item.created)),item.description].filter(Boolean).join(' · ') + ' · '
    if (item.hash) {
      const link = document.createElement('a')
      link.textContent = 'Ver comprobante ↗'
      link.href = 'https://stellar.expert/explorer/testnet/tx/'+item.hash
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      detail.append(link)
    } else detail.append('Comprobante pendiente')
    li.append(title,amount,detail)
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
  fields.description.required = !money
  fields.name.disabled = fields.anonymous.checked
  fields.name.required = !fields.anonymous.checked
  $('#name-label').hidden = fields.anonymous.checked
  if (fields.anonymous.checked) fields.name.value = ''
}
fields.category.onchange = fields.anonymous.onchange = updateFields
$('#open').onclick = () => {modal.showModal();$('#token').focus()}
$('#close').onclick = () => modal.close()
form.addEventListener('input', event => {
  if (event.target !== $('#token')) requestId = null
  $('#feedback').textContent = ''
})
form.onsubmit = async event => {
  event.preventDefault()
  requestId ||= crypto.randomUUID()
  const data = {...Object.fromEntries(new FormData(form)), id:requestId, anonymous:fields.anonymous.checked}
  $('#submit').disabled = true
  $('#feedback').textContent = 'Guardando…'
  try {
    const response = await fetch('/api/donations',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+$('#token').value},body:JSON.stringify(data)})
    const result = await response.json()
    if (!response.ok) throw Error(result.error)
    const token = $('#token').value
    const lastCity = fields.city.value
    form.reset()
    fields.city.value = lastCity
    $('#token').value = token
    requestId = null
    updateFields()
    $('#feedback').textContent = 'Aporte guardado. Puedes registrar otro o cerrar esta ventana.'
    await refresh()
  } catch (error) {$('#feedback').textContent = error.message === 'Failed to fetch' ? 'Se perdió la conexión. Reintenta para confirmar el mismo aporte.' : error.message}
  finally {$('#submit').disabled = false}
}
refresh()
setInterval(refresh,15000)
