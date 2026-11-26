import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { Avatar, Page } from '@/components/dream';
import { useStore } from '@/lib/store';
import { demoIntroductionState, firstName, getEvent, getMatches, getPerson, getThreads, otherId, timeAgo } from '@/lib/selectors';
import { colivingStories, colivingDetails } from '@/data/coliving';
import { InlineDemoInfo } from './inline-info';
import type { Match } from '@/data/types';
import { patchAccount, patchMembership } from '@/lib/attendee/account';

function Contact(){
  return <span className="inline-flex min-h-10 items-center rounded-full border border-line bg-paper-2 px-3 py-2 text-xs text-ink-muted">Contact details hidden in this demo</span>;
}

export function ColivingMatches(){
  const {state,update}=useStore(),{account,event}=usePortal(),{id}=useParams(),nav=useNavigate();
  const [working,setWorking]=useState(false);
  if(!account||!event)return null;
  const all=getMatches(state).filter(m=>m.status==='accepted'&&(m.aId==='p000'||m.bId==='p000')&&!state.passed.includes(m.id));
  const active=all;
  const chosen=active.find(m=>m.id===id)??active.find(m=>m.id.endsWith('maya-portfolio'))??active[0];
  const choose=(m:Match)=>nav(`/matches/${m.id}`);
  const person=chosen?getPerson(state,otherId(chosen)):null;
  const intro=chosen?demoIntroductionState(state,chosen):null;
  const accept=()=>{
    if(!chosen||!person||!intro||intro.accepted||working)return;
    setWorking(true);
    update(s=>{
      const next={...s,demoConsents:{...s.demoConsents,[`${chosen.id}:${chosen.aId==='p000'?'A':'B'}`]:true}};
      if(!demoIntroductionState(next,chosen).unlocked)return next;
      const tid=`cg-thread-${chosen.id}`;
      const withThread=getThreads(next).some(t=>t.id===tid)?next:{...next,extraThreads:[...next.extraThreads,{id:tid,matchId:chosen.id,personId:person.id,unread:false,messages:[]}]};
      return patchAccount(patchMembership(withThread,account.id,chosen.eventId,m=>({...m,accepted:{...m.accepted,[person.id]:tid}})),account.id,a=>({...a,threadIds:[...new Set([...a.threadIds,tid])]}));
    });
    window.setTimeout(()=>setWorking(false),280);
  };
  const story=chosen?colivingStories[chosen.id]:undefined;
  const dreamer=chosen?getPerson(state,chosen.aId):null,giver=chosen?getPerson(state,chosen.bId):null;
  const reason=chosen?.reason??'';
  return <PortalShell event={event}>
    <Page>
      <p className="eyebrow">Your community</p><h1 className="h2 mt-2">All your matches</h1>
      <p className="mt-3 text-sm text-ink-muted">{active.length} introductions across your house, Linden Houses in Brussels and the alumni network. Every person and conversation here is fictional.</p>
      <div className="mt-6 grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]" data-tour="resident-matches">
        <div className="space-y-3" data-tour="guide-match-list">
          {active.length===0&&<p className="card p-5">No matches yet. We will email you when there is one.</p>}
          {active.map(m=>{const p=getPerson(state,otherId(m))!,v=demoIntroductionState(state,m);
            return <div key={m.id} className={`card relative ${chosen?.id===m.id?'border-accent ring-1 ring-accent':''}`}>
              <span className="absolute right-2 top-2"><InlineDemoInfo topic="resident match"/></span>
              <button onClick={()=>choose(m)} className="block w-full rounded-2xl p-5 text-left focus-visible:outline-2 focus-visible:outline-accent" data-testid={`demo-match-${m.id}`}>
              <span className="flex items-center gap-3 pr-5"><Avatar name={p.name} size={36}/><span className="person-name text-lg">{p.name}</span></span>
              <span className="mt-2 block text-xs text-ink-muted" data-testid="match-resident-location">{colivingDetails(p.id)?.house}</span>
              <span className="mt-3 block text-xs text-accent">{m.aId==='p000'?`${firstName(p.name)} can help you`:`You can help ${firstName(p.name)}`}</span>
              <span className="mt-2 block line-clamp-2 text-sm text-ink-muted">{m.reason}</span>
              <span className="badge mt-3">{v.unlocked?'Introduced':v.accepted?`Waiting on ${firstName(p.name)}`:'Waiting on you'}</span>
            </button></div>;
          })}
        </div>
        {chosen&&person&&intro&&<section className="card min-w-0 self-start p-5 sm:p-7" data-tour="intro-consent" data-guide-protect="true" data-guide-card="resident-introduction">
          <div className="flex items-center gap-3"><Avatar name={person.name} size={48}/><div><h2 className="h3">{person.name}</h2><p className="mt-1 text-xs text-ink-muted">{[...new Set([colivingDetails(person.id)?.house,getEvent(state,chosen.eventId)?.name].filter(Boolean))].join(' · ')}</p></div></div>
          <p className="mt-4 text-sm text-ink-muted">{person.bio}</p>
          <div className="mt-5 flex flex-wrap gap-2" data-tour="guide-intro-outcome">
            <InlineDemoInfo topic="consent"/>
            {intro.unlocked?<><Contact/><Link className="btn btn-accent w-full sm:w-auto" to={`/messages/${getThreads(state).find(t=>t.matchId===chosen.id)?.id??`cg-thread-${chosen.id}`}`}>Open conversation</Link></>
              :intro.accepted?<p className="rounded-xl bg-paper-2 p-4 text-sm" role="status">You said yes. Waiting on {firstName(person.name)}.</p>
              :<><button type="button" className="btn btn-accent flex-1" onClick={accept} disabled={working} data-tour="guide-intro-yes">{working?'Saving…':'Yes, introduce us'}</button><button className="btn btn-outline" onClick={()=>update(s=>({...s,passed:[...s.passed,chosen.id]}))}>Not now</button></>}
          </div>
          <h3 className="eyebrow mt-7" data-tour="guide-intro-result">Why this is a match <InlineDemoInfo topic="reason"/></h3><p className="mt-2 leading-relaxed" data-tour="guide-intro-reason">{reason}</p>
          <div className="mt-5 space-y-3" data-tour="guide-intro-entries">
            <blockquote className="rounded-xl bg-paper-2 p-4"><p className="eyebrow">{chosen.aId==='p000'?'Your Dream':`${firstName(dreamer!.name)}’s Dream`}</p><p className="mt-2 text-sm">{dreamer?.dreamEntries?.[story?.dreamIndex??0]}</p></blockquote>
            <blockquote className="rounded-xl bg-paper-2 p-4"><p className="eyebrow">{chosen.bId==='p000'?'Your Give':`${firstName(giver!.name)}’s Give`}</p><p className="mt-2 text-sm">{giver?.giveEntries?.[story?.giveIndex??0]}</p></blockquote>
          </div>
          <p className="mt-5 text-xs leading-relaxed text-ink-muted">Both people choose whether to meet. Saying yes here changes only this fictional walkthrough.</p>
        </section>}
      </div>
    </Page>
  </PortalShell>;
}

export function ColivingMessages(){
  const {state,update}=useStore(),{account,event}=usePortal(),{id}=useParams(),nav=useNavigate();
  const [text,setText]=useState(''),[notice,setNotice]=useState(''),[options,setOptions]=useState(false);
  const alerts=account?.notify.newMessage??false;
  const bottom=useRef<HTMLDivElement>(null);
  const threads=getThreads(state).filter(t=>{const m=getMatches(state).find(m=>m.id===t.matchId);return m&&(m.aId==='p000'||m.bId==='p000')&&demoIntroductionState(state,m).unlocked;});
  const thread=threads.find(t=>t.id===id)??threads[0];
  const match=thread?getMatches(state).find(m=>m.id===thread.matchId):null;
  const person=thread?getPerson(state,thread.personId):null;
  const hasMine=thread?.messages.some(m=>m.from==='me');
  useEffect(()=>{setText(thread&&!thread.messages.length&&person?`Hi ${firstName(person.name)}, I would love to take you up on your offer. Would this weekend work?`:'');},[thread?.id]);
  useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest'});},[thread?.messages.length]);
  useEffect(()=>{if(thread?.unread)update(s=>({...s,readThreads:[...new Set([...s.readThreads,thread.id])]}));},[thread?.id,thread?.unread]);
  if(!account||!event)return null;
  const send=()=>{
    if(!thread||!text.trim())return;
    const msg={id:`local-${Date.now()}`,from:'me' as const,text:text.trim(),at:new Date().toISOString()};
    update(s=>({...s,sent:{...s.sent,[thread.id]:[...(s.sent[thread.id]??[]),msg]}}));setText('');
  };
  const story=match?colivingStories[match.id]:undefined;
  const a=match?getPerson(state,match.aId):null,b=match?getPerson(state,match.bId):null;
  return <PortalShell event={event}><div className="mx-auto max-w-[680px]" data-tour="conversation">
    <Page><h1 className="h2">Your conversations</h1><p className="mt-3 text-sm text-ink-muted">A small introduction can be the start of a friendship.</p></Page>
    <label htmlFor="demo-conversation" className="mt-5 block text-xs text-ink-muted">Conversation</label>
    <select id="demo-conversation" className="field mt-1" value={thread?.id??''} onChange={e=>nav(`/messages/${e.target.value}`)}>
      {!threads.length&&<option>No conversations yet</option>}
      {threads.map(t=><option key={t.id} value={t.id}>{getPerson(state,t.personId)?.name}</option>)}
    </select>
    {!thread||!person||!match?<div className="card mt-5 p-6"><p>No conversations yet. Both people need to say yes first.</p><Link className="tlink mt-3 inline-block" to="/matches">See your matches</Link></div>:<section className="card mt-5 overflow-hidden">
      <header className="border-b border-line p-5">
        <Link to="/matches" className="tlink inline-flex items-center gap-1 text-sm"><ArrowLeft size={14}/>Back to Matches</Link>
        <div className="mt-4 flex items-center gap-3"><Avatar name={person.name} size={42}/><div className="min-w-0 flex-1"><h2 className="h3 text-2xl">{person.name}</h2><p className="mt-1 text-xs text-ink-muted">{getEvent(state,match.eventId)?.name}</p></div><button type="button" className="icon-btn text-xl" aria-expanded={options} aria-label="Conversation options" onClick={()=>setOptions(v=>!v)}>···</button></div>
        <div className="mt-3"><Contact/></div>
        {options&&<p className="mt-3 text-xs text-ink-muted">This conversation is fictional and stays in this browser. No email is sent from the demo.</p>}
      </header>
      <details className="border-b border-line p-5" open={!hasMine||undefined}>
        <summary className="cursor-pointer text-sm font-medium">Why you were introduced</summary><p className="mt-3 text-sm">{match.reason}</p>
        <blockquote className="mt-3 rounded-xl bg-paper-2 p-3 text-sm"><p className="eyebrow">{match.aId==='p000'?'Your Dream':`${firstName(a!.name)}’s Dream`}</p><p className="mt-1">{a?.dreamEntries?.[story?.dreamIndex??0]}</p></blockquote>
        <blockquote className="mt-3 rounded-xl bg-paper-2 p-3 text-sm"><p className="eyebrow">{match.bId==='p000'?'Your Give':`${firstName(b!.name)}’s Give`}</p><p className="mt-1">{b?.giveEntries?.[story?.giveIndex??0]}</p></blockquote>
      </details>
      <div className="max-h-[400px] min-h-[180px] space-y-4 overflow-y-auto p-5" aria-label="Messages" role="log">
        {thread.messages.length===0&&<p className="py-6 text-center text-sm text-ink-muted">You have both said yes. Make the first hello your own.</p>}
        {thread.messages.map(m=><div key={m.id} className={`flex flex-col ${m.from==='me'?'items-end':'items-start'}`}>
          <p className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed ${m.from==='me'?'bg-accent text-white':'bg-paper-2 text-ink'}`}>{m.text}</p><time className="mt-1 text-[11px] text-ink-muted" dateTime={m.at}>{timeAgo(m.at)}</time>
        </div>)}<div ref={bottom}/>
      </div>
      <form className="sticky bottom-0 border-t border-line bg-paper p-5" data-tour="composer" onSubmit={e=>{e.preventDefault();send();}}>
        <div className="mb-4 flex items-start justify-between gap-4"><label htmlFor="demo-alerts" className="text-sm">Email me when {firstName(person.name)} replies<span className="mt-1 block text-xs leading-relaxed text-ink-muted">One email at most every 10 minutes. You can turn this off anytime.</span></label><button id="demo-alerts" role="switch" aria-checked={alerts} type="button" className={`mt-1 h-6 w-11 shrink-0 rounded-full p-1 ${alerts?'bg-accent':'bg-line-strong'}`} onClick={()=>{update(s=>patchAccount(s,account.id,a=>({...a,notify:{...a.notify,newMessage:!alerts}})));setNotice(alerts?'Email alerts off.':'Email alerts on. Demo only, no email will be sent.');}}><span className={`block h-4 w-4 rounded-full bg-white transition-transform ${alerts?'translate-x-5':''}`}/></button></div>
        {notice&&<p className="mb-3 text-xs text-ink-muted" role="status">{notice}</p>}
        {!hasMine&&<p className="mb-2 text-xs text-ink-muted">A first message to get you started. Edit it or write your own.</p>}
        <label className="sr-only" htmlFor="demo-message">Your message</label><textarea id="demo-message" rows={3} className="field resize-y" data-tour="guide-composer" value={text} onChange={e=>setText(e.target.value)} placeholder={`Write to ${firstName(person.name)}`} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}}/>
        <button className="btn btn-accent mt-3 min-h-12 w-full" disabled={!text.trim()} type="submit">Send</button>
      </form>
    </section>}
  </div></PortalShell>;
}
