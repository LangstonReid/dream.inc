import {runWorker} from './worker.js';
const stop=new AbortController();
process.once('SIGTERM',()=>stop.abort());
process.once('SIGINT',()=>stop.abort());
runWorker(stop.signal).catch(error=>{
  if(!stop.signal.aborted){
    process.stderr.write(`${error instanceof Error?error.message:'Worker startup failed'}\n`);
    process.exitCode=1;
  }
});
