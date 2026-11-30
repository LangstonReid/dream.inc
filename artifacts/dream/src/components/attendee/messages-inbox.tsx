import type {KeyboardEvent,ReactNode} from 'react';
import {Avatar} from '@/components/dream';
import './messages-inbox.css';

export interface InboxRow{id:string;name:string;preview:string;time?:string;unread?:number|boolean}
export interface MessagesInboxProps{
  rows:InboxRow[];activeId?:string;mobileThread:boolean;loading?:boolean;error?:ReactNode;
  onSelect:(id:string,userClick?:boolean)=>void;children:ReactNode;headerAction?:ReactNode;
}

function onListKey(e:KeyboardEvent<HTMLElement>){
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  const rows=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button.mi-row'));
  if(!rows.length)return;
  e.preventDefault();
  const i=rows.indexOf(document.activeElement as HTMLButtonElement);
  const next=e.key==='ArrowDown'?(i<0?0:Math.min(rows.length-1,i+1)):(i<0?rows.length-1:Math.max(0,i-1));
  rows[next]?.focus();
}

export function MessagesInbox({rows,activeId,mobileThread,loading,error,onSelect,children,headerAction}:MessagesInboxProps){
  const unread=rows.filter(r=>r.unread).length;
  return <div className="messages-inbox" data-testid="messages-inbox-shell" data-tour="conversation" data-thread-open={mobileThread?'true':'false'}>
    <section className="mi-list" data-tour="messages-list" aria-labelledby="mi-title" aria-busy={!!loading}>
      <header className="mi-head">
        <div className="flex items-center justify-between gap-3"><h1 id="mi-title" className="mi-title">Messages</h1>{headerAction}</div>
        <p className="mi-sub" data-testid="text-inbox-count">{loading?'Loading conversations':rows.length===0?'No conversations yet':`${rows.length} ${rows.length===1?'conversation':'conversations'}${unread?` · ${unread} unread`:''}`}</p>
      </header>
      <div className="mi-scroll" data-testid="messages-list-scroll" onKeyDown={onListKey}>
        {error&&<div className="mi-error" role="alert">{error}</div>}
        {loading&&rows.length===0&&<div role="status" aria-label="Loading conversations">
          {[0,1,2,3].map(i=><div key={i} className="mi-skel"><span style={{width:36,height:36}}/><div style={{flex:1}}><span style={{width:'45%',height:10}}/><span style={{width:'75%',height:8,marginTop:8}}/></div></div>)}
        </div>}
        {!loading&&!error&&rows.length===0&&<p className="mi-empty">When you and a match both accept an introduction, your conversation appears here.</p>}
        <ul aria-label="Conversations">
          {rows.map(r=>{
            const on=r.id===activeId;
            const n=typeof r.unread==='number'?r.unread:r.unread?1:0;
            return <li key={r.id}>
              <button type="button" className="mi-row" aria-current={on?'true':undefined} data-unread={n>0?'true':'false'}
                onClick={e=>onSelect(r.id,e.isTrusted)} data-testid={`row-thread-${r.id}`}
                aria-label={`${r.name}${n>0?`, ${n} unread`:''}. ${r.preview}`}>
                <Avatar name={r.name} size={36}/>
                <span className="mi-row-body">
                  <span className="mi-row-top"><span className="mi-name">{r.name}</span>{r.time&&<span className="mi-time">{r.time}</span>}</span>
                  <span className="mi-preview" style={{display:'block'}}>{r.preview}</span>
                </span>
                {n>0&&<span className="mi-dot" aria-hidden/>}
              </button>
            </li>;
          })}
        </ul>
      </div>
    </section>
    <div className="mi-pane">{children}</div>
  </div>;
}

export default MessagesInbox;
