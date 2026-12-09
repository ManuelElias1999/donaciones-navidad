import test from 'node:test'
import assert from 'node:assert/strict'
import {donation} from './donations.js'

const base = {city:'La Paz', category:'Dinero', quantity:'10,05', anonymous:true, name:'Privado'}
test('convierte bolivianos a centavos y descarta el nombre anónimo', () => {
  const row = donation(base)
  assert.equal(row.units, 1005)
  assert.equal(row.name, null)
})
test('rechaza montos inválidos y bienes sin descripción o fraccionados', () => {
  for (const quantity of ['0', '-1', '2.001', '1e3']) assert.throws(() => donation({...base, quantity}))
  for (const patch of [{quantity:'1'}, {quantity:'1.5',description:'Abrigo'}])
    assert.throws(() => donation({...base,category:'Ropa',...patch}))
})
test('registra prendas con cantidad entera y nombre autorizado', () => {
  const row = donation({...base, city:'Santa Cruz', category:'Ropa', description:'Abrigos', quantity:'2', anonymous:false, name:' Ana '})
  assert.equal(row.units,2)
  assert.equal(row.name,'Ana')
})
test('registra frazadas, alimentos y otros artículos por unidad', () => {
  for (const category of ['Frazadas','Alimentos','Otros artículos']) {
    const row=donation({...base,category,quantity:'3',description:'Tres unidades'})
    assert.equal(row.category,category)
    assert.equal(row.units,3)
  }
})
