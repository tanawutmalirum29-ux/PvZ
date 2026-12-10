import { cpSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
const root=resolve('web'), output=resolve('dist/cloudflare')
if(!existsSync(join(root,'index.html')) || !statSync(root).isDirectory()) throw new Error('Missing web entrypoint')
rmSync(output,{recursive:true,force:true})
mkdirSync(output,{recursive:true})
cpSync(root,output,{recursive:true,filter:(file)=>!file.endsWith('.test.mjs')})
if(!existsSync(join(output,'index.html'))) throw new Error('Cloudflare build has no index.html')
console.log('Cloudflare Pages content ready at dist/cloudflare (original-art web lab)')
