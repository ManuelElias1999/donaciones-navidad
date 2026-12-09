export const cities = ['La Paz', 'Cochabamba', 'Santa Cruz']
export const categories = ['Dinero', 'Juguetes', 'Ropa', 'Frazadas', 'Alimentos', 'Otros artículos']

export function donation(input) {
  const {city, category, anonymous, quantity, description = '', name = ''} = input ?? {}
  if (!cities.includes(city) || !categories.includes(category)) throw Error('Elige una ciudad y un tipo de aporte.')
  if (typeof anonymous !== 'boolean' || typeof description !== 'string' || typeof name !== 'string') throw Error('Revisa los datos del aporte.')
  if (!anonymous && (!name.trim() || name.trim().length > 80)) throw Error('Escribe un nombre de hasta 80 caracteres.')
  const money = category === 'Dinero'
  const pattern = money ? /^\d{1,7}([.,]\d{1,2})?$/ : /^\d{1,7}$/
  if (typeof quantity !== 'string' || !pattern.test(quantity)) throw Error('Revisa el monto o la cantidad.')
  const units = Math.round(Number(quantity.replace(',', '.')) * (money ? 100 : 1))
  if (units <= 0) throw Error('La cantidad debe ser mayor a cero.')
  if (description.trim().length > 160 || (!money && !description.trim())) throw Error('Describe el aporte en hasta 160 caracteres.')
  return {city, category, units, description: description.trim(), name: anonymous ? null : name.trim()}
}
