import { ReplitConnectors } from '@replit/connectors-sdk';
import {claimNotifications,finishNotification,notificationRecipient,type Notice} from './data/outbox.js';
// No profile prose, contact details or message contents leave Dream in alerts.
export function notificationText(kind:Notice['kind']) {
  return kind==='message' ? 'You have a new message in Dream. Sign in to read it. You can change email preferences in Messages.'
    : 'You have a new introduction in Dream. Sign in to review it. Conversation opens only when both members accept. You can change email preferences in Messages.';
}
export async function dispatchNotifications() {
  const notices=await claimNotifications();
  await Promise.all(notices.map(async n=>{
    const finish=(status:string,failure:string|null,providerId?:string)=>finishNotification(n,status,failure,providerId);
    try {
      const to=await notificationRecipient(n);
      if(!to){await finish('cancelled','Consent withdrawn or conversation unavailable');return;}
      const from=process.env.DREAM_NOTIFICATION_FROM;
      if(!from){await finish('failed','Email unavailable: a verified notification sender has not been configured.');return;}
      const connectors=new ReplitConnectors();
      const response=await connectors.proxy('resend','/emails',{
        method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':n.id},
        body:JSON.stringify({from,to:[to],subject:n.kind==='message'?'New Dream message':'New Dream introduction',text:notificationText(n.kind)}),
        signal:AbortSignal.timeout(10000),
      });
      if(!response.ok){await finish('failed',`Email provider rejected the notification (${response.status}).`);return;}
      const result=await response.json() as {id?:string};
      if(!result.id){await finish('failed','Email provider did not confirm submission.');return;}
      // "Submitted" is not an assertion that an email reached an inbox.
      await finish('submitted',null,result.id);
    } catch {
      await finish('failed','Email submission could not be confirmed. Your conversation is still saved.');
    }
  }));
}
