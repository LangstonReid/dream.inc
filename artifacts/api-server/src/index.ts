import app from "./app";
import { logger } from "./lib/logger";
import {runWorker,providerMode} from '@workspace/dream-backend';

// Paid-provider configuration fails before accepting requests.
providerMode();
if(process.env.DREAM_RELATIONAL_BACKEND==='1'){
  const stop=new AbortController();
  process.once('SIGTERM',()=>stop.abort());
  process.once('SIGINT',()=>stop.abort());
  void runWorker(stop.signal).catch(()=>{
    if(!stop.signal.aborted){logger.error('Matching worker stopped; check server configuration');process.exit(1);}
  });
}

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
