import {supabase} from './client';
export const messagesChanged=()=>window.dispatchEvent(new Event('dream-messages-changed'));
export function watchConversations(refresh:()=>void){
  const channel=supabase?.channel(`conversation-list-${crypto.randomUUID()}`)
    .on('postgres_changes',{event:'*',schema:'public',table:'conversations'},refresh)
    .on('postgres_changes',{event:'*',schema:'public',table:'conversation_reads'},refresh)
    .subscribe(status=>{if(status==='SUBSCRIBED')refresh();});
  const timer=window.setInterval(refresh,30000);
  window.addEventListener('dream-messages-changed',refresh);
  window.addEventListener('focus',refresh);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);
    window.removeEventListener('dream-messages-changed',refresh);if(channel)void supabase?.removeChannel(channel);};
}
