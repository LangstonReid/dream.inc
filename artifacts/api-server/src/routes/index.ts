import { Router, type IRouter } from "express";
import healthRouter from "./health";
import {handleCapture} from '@workspace/dream-backend';
import {CaptureRequestBody} from '@workspace/api-zod';

const router: IRouter = Router();

router.use(healthRouter);
router.post('/capture',(req,res)=>{
  const input=CaptureRequestBody.strict().safeParse(req.body);
  if(!input.success){
    res.setHeader('Cache-Control','no-store');
    res.status(400).json({error:'Please check the submitted information'});
    return;
  }
  req.body=input.data;
  void handleCapture(req,res);
});

export default router;
