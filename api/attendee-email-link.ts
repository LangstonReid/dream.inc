import {createEmailLinkHandler,resendTransport} from '../src/server/index.js';
import type {APIRequest,APIResponse} from '../src/server/http.js';

const handle=createEmailLinkHandler(resendTransport);
export default function attendeeEmailLink(req:APIRequest,res:APIResponse){
  return handle(req,res);
}
