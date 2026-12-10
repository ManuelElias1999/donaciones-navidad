export async function api(path,data){
  const response=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'Error de conexión.')
  return result
}

export const list = () => api('donations')
