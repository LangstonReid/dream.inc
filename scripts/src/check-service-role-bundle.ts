import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../..');
const output=path.join(root,'artifacts/dream/dist');
const needles=[Buffer.from('service_role')];
const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(secret)needles.push(Buffer.from(secret));
const violations:string[]=[];
async function scan(directory:string){
  for(const item of await readdir(directory,{withFileTypes:true})){
    const file=path.join(directory,item.name);
    if(item.isDirectory())await scan(file);
    else{
      const content=await readFile(file);
      if(needles.some(needle=>content.includes(needle)))violations.push(path.relative(root,file));
    }
  }
}
await scan(output);
if(violations.length)throw Error(`Server-only credential marker found in client output: ${violations.join(', ')}`);
console.log(`Client bundle passed server-secret isolation check${secret?' (including configured key)':''}.`);
