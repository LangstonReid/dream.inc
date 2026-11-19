// Explicit operator recovery for an already completed real membership.
import {checked,db,rpc} from '../src/server/data/client.js';
import {dispatchMembershipConfirmations} from '../src/server/membership-confirmations.js';

async function main() {
  const args=process.argv.slice(2);
  const value=(key:string)=>args[args.indexOf(key)+1];
  const scope=value('--scope'),email=value('--email')?.trim().toLowerCase();
  if(!args.includes('--scope')||!args.includes('--email')||!/^[0-9a-f-]{36}$/.test(scope)||!email?.includes('@'))
    throw Error('Use --scope UUID --email ADDRESS; add --confirm to enqueue and send once.');
  const person=checked(await db().from('people').select('id,auth_user_id').eq('email',email).single());
  if(!person?.auth_user_id)throw Error('A real account is required');
  const member=checked(await db().from('scope_memberships').select('onboarding_completed_at,left_at')
    .eq('person_id',person.id).eq('scope_id',scope).single());
  if(!member?.onboarding_completed_at||member.left_at)throw Error('Completed current membership required');
  if(!args.includes('--confirm')){console.log(JSON.stringify({dryRun:true,scope,completed:true}));return;}
  const id=await rpc<string>('enqueue_membership_confirmation',{p_person:person.id,p_scope:scope});
  await dispatchMembershipConfirmations(id);
  const log=checked(await db().from('message_log').select('id,email_type,status,attempts,provider_id,last_event_at')
    .eq('membership_confirmation_id',id).maybeSingle());
  console.log(JSON.stringify({confirmationId:id,log},null,2));
}
main().catch(()=>{console.error('Confirmation stopped; inspect the private server diagnostics. No automatic duplicate send.');process.exitCode=1;});
