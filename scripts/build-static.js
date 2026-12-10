import {cp, readFile, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {build} from 'esbuild'

await cp('public', 'dist', {recursive:true})
for(const name of ['stellar-sdk.min.js','stellar-sdk.min.js.LICENSE.txt']){
  await cp('node_modules/@stellar/stellar-sdk/dist/'+name,'dist/'+name)
}
const html=await readFile('public/index.html','utf8')
await writeFile('dist/index.html',html.replace('</head>','<script src="/stellar-sdk.min.js"></script></head>'))
await build({
  entryPoints:['static/network.js'],outfile:'dist/network.js',bundle:true,
  platform:'browser',format:'esm',alias:{'@stellar/stellar-sdk':resolve('static/stellar-sdk.js')}
})
