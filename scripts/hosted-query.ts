import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export async function hostedQuery(sql:string,write=false):Promise<any[]>{
  const url=process.env.SUPABASE_DATABASE_URL;
  if(!url)throw new Error('SUPABASE_DATABASE_URL is required');
  const dir=await mkdtemp(join(tmpdir(),'dream-sql-'));
  try{
    const file=join(dir,'query.sql');await writeFile(file,sql);
    const result=spawnSync('pnpm',['exec','supabase','db','query',`--remote=${url}`,'--file',file,'--output','json',
      ...(write?['--yes']:['--read-only'])],{encoding:'utf8',timeout:180000,maxBuffer:5_000_000});
    if(result.status!==0)throw new Error((result.stderr||'Hosted query failed')
      .replaceAll(url,'[database connection]').replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi,'[database connection]'));
    const output=result.stdout;
    // Commands surrounding a SELECT may have command tags before/after JSON.
    const start=output.indexOf('{'),end=output.lastIndexOf('}');
    if(start<0)return [];
    return JSON.parse(output.slice(start,end+1)).rows??[];
  }finally{await rm(dir,{recursive:true,force:true});}
}
