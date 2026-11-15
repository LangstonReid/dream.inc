import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../..');
const violations:string[]=[];
async function walk(dir:string){
  for(const e of await readdir(dir,{withFileTypes:true})){
    if(['node_modules','dist','.git','.local','attached_assets'].includes(e.name))continue;
    const file=path.join(dir,e.name);
    if(e.isDirectory())await walk(file);
    else if(/\.(ts|tsx)$/.test(file)&&file.includes('/src/server/')&&!file.includes('/src/server/data/')){
      const text=await readFile(file,'utf8');
      if(/\.from\(['"`]|\.rpc\(|createClient\(|\.query\(|\.exec\(/.test(text)&&!file.includes('/tests/'))violations.push(path.relative(root,file));
    }
  }
}
await walk(path.join(root,'src/server'));
if(violations.length){process.stderr.write(`Database calls outside data layer: ${violations.join(', ')}\n`);process.exitCode=1;}
else process.stdout.write('Server database boundary passed\n');
