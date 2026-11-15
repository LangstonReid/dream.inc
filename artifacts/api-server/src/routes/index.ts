import { Router, type IRouter } from "express";
import healthRouter from "./health";
import {handleCapture} from '@workspace/dream-backend';

const router: IRouter = Router();

router.use(healthRouter);
router.post('/capture',(req,res)=>{void handleCapture(req,res);});

export default router;
