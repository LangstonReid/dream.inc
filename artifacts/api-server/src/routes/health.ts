import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import {providerMode,relationalEnabled,workerHealth,retryRuntimeHealth,launchHealth} from '@workspace/dream-backend';

const router: IRouter = Router();

router.get("/healthz", async (_req, res) => {
  try{
    const [worker,readiness]=relationalEnabled()?await Promise.all([workerHealth(),launchHealth()]):
      [{last_claim_at:null,queued:0,running:0,failed:0},undefined];
    res.status(readiness?.healthy===false?503:200).json(HealthCheckResponse.parse({
      status:readiness?.healthy===false?'degraded':'ok',provider:providerMode(),worker,readiness,...retryRuntimeHealth()}));
  }catch{
    res.status(503).json({status:'unavailable'});
  }
});

export default router;
