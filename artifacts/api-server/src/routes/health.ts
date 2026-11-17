import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import {providerMode,relationalEnabled,workerHealth} from '@workspace/dream-backend';

const router: IRouter = Router();

router.get("/healthz", async (_req, res) => {
  try{
    const worker=relationalEnabled()?await workerHealth():{last_claim_at:null,queued:0,running:0,failed:0};
    res.json(HealthCheckResponse.parse({status:'ok',provider:providerMode(),worker}));
  }catch{
    res.status(503).json({status:'unavailable'});
  }
});

export default router;
