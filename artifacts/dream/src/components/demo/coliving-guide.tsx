import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {Check,Compass,Play,RotateCcw,X} from 'lucide-react';
import {useStore} from '@/lib/store';
import {getThreads} from '@/lib/selectors';
import {colivingMetrics} from '@/lib/coliving-metrics';
import {GuidePointer} from './guide-pointer';
import {CopyDemoLink} from './demo-tour';
import {colivingGuideQuestions,colivingGuideSteps,type GuideContext} from './coliving-guide-data';
import {clearGuideRows,pinGuideRows} from './guide-row-order';
import {clearPackPractice,demoRoleFor,ROLE_INFO,routeMatches,setTour,startTour,trapTab,usePrefersReducedMotion,useTour,type DemoRole} from './demo-config';
import {DEMO_START_PATH} from '@/lib/runtime-mode';
import './coliving-guide.css';

export function ColivingGuide({eventId,token,threadId,onRole}:{eventId?:string;token?:string;threadId?:string;onRole:(r:DemoRole,scope?:string)=>void}){
  const {state,reset}=useStore(),tour=useTour(),nav=useNavigate(),{pathname,search}=useLocation();
  useEffect(()=>{
    const pill=document.querySelector<HTMLElement>('.cg-guide .demo-guide-toggle');
    if(!pill)return;
    const root=document.documentElement,previous=root.style.getPropertyValue('--demo-guide-reserve');
    const measure=()=>root.style.setProperty('--demo-guide-reserve',`${Math.ceil(innerHeight-pill.getBoundingClientRect().top+16)}px`);
    const observer=new ResizeObserver(measure);observer.observe(pill);window.addEventListener('resize',measure);measure();
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);if(previous)root.style.setProperty('--demo-guide-reserve',previous);else root.style.removeProperty('--demo-guide-reserve');};
  },[]);
  const reduced=usePrefersReducedMotion(),viewRole=demoRoleFor(pathname),role=tour.role??viewRole;
  const [menu,setMenu]=useState(false),[playing,setPlaying]=useState(false),[hovered,setHovered]=useState(false);
  const [ack,setAck]=useState(false),[leaving,setLeaving]=useState(false),[resultTarget,setResultTarget]=useState<string>();
  const [fallback,setFallback]=useState(false);
  const transition=useRef<number|undefined>(undefined);
  const snapshot=useRef<{run:number;ctx:GuideContext}>({run:-1,ctx:{}});
  if(snapshot.current.run!==tour.run)snapshot.current={run:tour.run,ctx:tour.guideContext??{eventId,token,threadId}};
  const ctx=snapshot.current.ctx;
  const ownThread=getThreads(state).find(t=>t.matchId==='cg-e1-maya-portfolio')?.id;
  const gap=useMemo(()=>colivingMetrics(state,ctx.eventId??'e1').categories.find(x=>x.label==='Career introductions'),[state,ctx.eventId]);
  const menuGap=useMemo(()=>eventId===ctx.eventId?gap:colivingMetrics(state,eventId??'e1').categories.find(x=>x.label==='Career introductions'),[state,eventId,ctx.eventId,gap]);
  const guideCtx={...ctx,threadId:ownThread??ctx.threadId,careerWanted:gap?.wanted,careerOffered:gap?.offered};
  const steps=useMemo(()=>colivingGuideSteps(role,guideCtx),[role,ctx.eventId,ctx.token,guideCtx.threadId,gap?.wanted,gap?.offered]);
  const questions=useMemo(()=>colivingGuideQuestions(role,guideCtx),[role,ctx.eventId,ctx.token,guideCtx.threadId,gap?.wanted,gap?.offered]);
  const menuQuestions=colivingGuideQuestions(viewRole,{eventId,token,threadId,careerWanted:menuGap?.wanted,careerOffered:menuGap?.offered});
  const question=tour.mode==='question'?questions.find(q=>q.id===tour.question):undefined;
  const step=question??steps[Math.min(tour.step,steps.length-1)];
  const identity=`${tour.run}:${question?.id??step.id}`;
  const started=useRef('');
  const pendingNav=useRef(false);
  const ready=routeMatches(step.route,pathname,search)&&viewRole===role;
  const active=tour.active&&tour.welcomed;
  const contextRef=useRef({active,playing,step,ack,identity,ready,menu});
  contextRef.current={active,playing,step,ack,identity,ready,menu};

  const stopTransition=()=>{if(transition.current!==undefined)clearTimeout(transition.current);transition.current=undefined;};
  const exit=useCallback(()=>{
    stopTransition();setPlaying(false);setLeaving(false);setMenu(false);clearGuideRows();
    setTour(t=>({...t,active:false,paused:false,welcomed:true}));
  },[]);
  const tuck=useCallback(()=>{
    stopTransition();setPlaying(false);setLeaving(false);
    setTour(t=>({...t,active:false,paused:true,welcomed:true}));
  },[]);

  useEffect(()=>{
    if(!active)return;
    if(!tour.guideContext)setTour(t=>({...t,guideContext:ctx}));
    if(started.current!==identity){
      started.current=identity;setAck(false);setFallback(false);setResultTarget(undefined);setLeaving(false);setMenu(false);
      if(!ready){pendingNav.current=true;nav(step.route);}
    }else if(ready)pendingNav.current=false;
    else if(!pendingNav.current)tuck();
  },[active,identity,ready,step.route,ctx,nav,tuck,tour.guideContext]);
  useEffect(()=>()=>{stopTransition();clearGuideRows();},[]);
  useEffect(()=>()=>clearGuideRows(),[identity]);
  useEffect(()=>{
    if(!active||!ready||!step.fallback)return;
    const timer=window.setTimeout(()=>{
      if(!document.querySelector(step.target)&&document.querySelector(step.fallback!))setFallback(true);
    },150);
    return()=>clearTimeout(timer);
  },[active,ready,identity,step.target,step.fallback]);

  const move=(delta:number)=>{
    const c=contextRef.current;
    if(!c.active||leaving)return;
    setMenu(false);
    if(tour.mode==='question'){exit();return;}
    const next=Math.max(0,Math.min(steps.length-1,tour.step+delta));
    if(next===tour.step)return;
    setLeaving(true);
    stopTransition();
    transition.current=window.setTimeout(()=>{
      clearGuideRows();
      setTour(t=>({...t,step:next,paused:false}));
      setLeaving(false);
    },reduced?150:280);
  };
  const next=()=>{
    const c=contextRef.current;
    if(c.step.closing){exit();return;}
    if(c.step.action!=='point'&&!c.ack&&!fallback){setAck(true);return;}
    move(1);
  };
  const nextRef=useRef(next),moveRef=useRef(move);
  nextRef.current=next;moveRef.current=move;
  useEffect(()=>{
    const click=(e:MouseEvent)=>{
      const el=e.target instanceof Element?e.target:null;
      if(!e.isTrusted||!el)return;
      if(!el.closest('.cg-guide'))setMenu(false);
      if(!contextRef.current.active||el.closest('[data-guide-ui],.demo-scrim'))return;
      tuck();
    };
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&contextRef.current.menu){e.preventDefault();setMenu(false);document.querySelector<HTMLButtonElement>('[data-testid="button-role-toggle"]')?.focus();}
      if(!contextRef.current.active)return;
      const el=e.target instanceof Element?e.target:null;
      if(el?.closest('[data-testid="guide-pointer-play"]')&&['Enter',' '].includes(e.key))return;
      setPlaying(false);
      if(e.key==='Escape'){e.preventDefault();exit();return;}
      if(el?.matches('input,textarea,[contenteditable="true"]')){
        if(e.isTrusted&&!['Tab','Shift','Control','Meta','Alt'].includes(e.key))tuck();
        return;
      }
      if(e.key==='ArrowLeft'){e.preventDefault();moveRef.current(-1);}
      if(e.key==='ArrowRight'){
        e.preventDefault();
        const button=document.querySelector<HTMLButtonElement>('[data-testid="guide-pointer-next"]');
        if(button&&!button.disabled)button.click();else if(contextRef.current.step.closing)exit();
      }
    };
    document.addEventListener('click',click,true);window.addEventListener('keydown',key);
    return()=>{document.removeEventListener('click',click,true);window.removeEventListener('keydown',key);};
  },[exit,tuck]);
  useEffect(()=>{if(step.closing||!active)setPlaying(false);},[step.closing,active]);

  const openQuestion=(id:string,fromRelated=false)=>{
    stopTransition();clearGuideRows();setAck(false);setPlaying(false);setMenu(false);
    const r=fromRelated?role:viewRole;
    onRole(r,fromRelated?ctx.eventId:eventId);
    setTour(t=>({...t,welcomed:true,active:true,paused:false,mode:'question',question:id,role:r,step:0,run:t.run+1,guideContext:fromRelated?ctx:{eventId,token,threadId}}));
  };
  const resume=()=>{
    setMenu(false);setPlaying(false);onRole(role,ctx.eventId);
    started.current='';setTour(t=>({...t,active:true,paused:false,welcomed:true}));
  };
  const restart=()=>{exit();setTour(t=>({...t,welcomed:false,mode:'tour',question:undefined,step:0}));};
  const boundTarget=(el:HTMLElement)=>{
    if(step.id!=='matches'||role!=='organizer')return;
    const row=el.closest<HTMLElement>('[data-tour="guide-match-row"]');
    if(!row||!ctx.eventId)return;
    const ids=Array.from(row.parentElement?.querySelectorAll<HTMLElement>('[data-guide-match-id][data-tour="guide-match-row"]')??[]).map(r=>r.dataset.guideMatchId!);
    pinGuideRows(ctx.eventId,ids);
    row.style.minHeight=`${row.getBoundingClientRect().height}px`;
    row.dataset.guideLocked='true';
    setResultTarget(`[data-tour="guide-accepted-result"][data-guide-match-id="${CSS.escape(row.dataset.guideMatchId!)}"]`);
  };
  const currentTarget=ack?(resultTarget??step.resultTarget??step.target):fallback?step.fallback!:step.target;
  const pointerStep={
    id:`${identity}:${ack?'result':fallback?'available':'action'}`,
    title:ack?(step.resultTitle??step.title):fallback&&step.resultTitle?step.resultTitle:step.title,
    body:ack?(step.resultSentence??step.sentence):fallback&&step.resultSentence?step.resultSentence:step.sentence,
    target:currentTarget,action:ack||fallback?'point' as const:step.action,typeText:step.text,
  };
  const related=question?.related.map(id=>{
    const q=questions.find(x=>x.id===id)!;
    return{id,label:q.question,onSelect:()=>openQuestion(id,true)};
  });
  const checklist=Array.from(new Map(colivingGuideSteps(viewRole,{eventId,token,threadId}).filter(s=>s.screen).map(s=>[s.screen!,s])).values());
  const seen=checklist.filter(s=>tour.seen.includes(s.screen!)).length;
  const closeRef=useRef<HTMLButtonElement>(null);
  const closingRef=useRef<HTMLElement>(null);
  useEffect(()=>{if(menu)closeRef.current?.focus();},[menu]);
  useEffect(()=>{if(active&&ready&&step.closing)closingRef.current?.querySelector<HTMLButtonElement>('button')?.focus();},[active,ready,step.closing]);

  return <>
    <div className="demo-guide cg-guide" data-guide-ui data-testid="role-switcher">
      {menu&&<div className="demo-guide-panel" role="dialog" aria-label="Show me" data-testid="show-me-panel">
        <div className="flex items-center justify-between"><p className="demo-kicker">{ROLE_INFO[viewRole].label} · Show me</p><button ref={closeRef} className="demo-icon" aria-label="Close Show me" onClick={()=>setMenu(false)}><X size={16}/></button></div>
        {tour.paused&&<button className="demo-btn demo-btn-primary mt-3 w-full" onClick={resume} data-testid="button-resume-guide"><Play size={14}/>Resume {ROLE_INFO[role].label.toLowerCase()} guide</button>}
        <ul className="cg-questions">{menuQuestions.map(q=><li key={q.id}><button onClick={()=>openQuestion(q.id)} data-testid={`show-me-${q.id}`}>{q.question}</button></li>)}</ul>
        <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-sm text-ink-muted">{seen} of {checklist.length} parts seen</summary><ul className="mt-2">{checklist.map(s=><li key={s.id} className="demo-check"><span className="demo-check-box">{tour.seen.includes(s.screen!)&&<Check size={12}/>}</span><span>{s.title}</span></li>)}</ul></details>
        <div className="mt-3 grid gap-2 border-t border-line pt-3">
          <button className="demo-btn" onClick={restart} data-testid="button-restart-tour"><RotateCcw size={14}/>Restart tour</button>
          <CopyDemoLink testId="button-copy-demo-link-guide"/>
          <button className="tlink justify-self-start text-xs" onClick={()=>{exit();reset();clearPackPractice();nav(DEMO_START_PATH);}}>Reset fictional data</button>
        </div>
      </div>}
      <button className="demo-guide-toggle" aria-expanded={menu} onClick={()=>{setPlaying(false);if(active)tuck();setMenu(v=>!v);}} data-tour="guide-origin" data-testid="button-role-toggle"><Compass size={16}/>Show me{tour.paused?<span className="demo-guide-count">Resume</span>:<span className="demo-guide-count">{seen}/{checklist.length}</span>}</button>
    </div>
    {active&&ready&&!step.closing&&<GuidePointer step={pointerStep} stepIndex={question?0:tour.step} stepCount={question?1:steps.length}
      onTarget={boundTarget} onNext={()=>nextRef.current()} onBack={!question&&tour.step>0?()=>moveRef.current(-1):undefined} onClose={exit}
      playing={playing&&!hovered&&!leaving} onPlayToggle={()=>setPlaying(p=>!p)} onHover={setHovered} exiting={leaving}
      autoDelay={ack?1200:step.action==='click'?1800:step.action==='type'?1000:4000} related={related} nextLabel={question?'Done':'Next'}/>}
    {active&&ready&&step.closing&&<div className="cg-closing demo-scrim" data-guide-ui>
      <section ref={closingRef} className="demo-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-closing-title" data-testid="guide-closing-card" onKeyDown={e=>trapTab(e,closingRef.current)}>
        <div className="flex items-center justify-between"><p className="demo-kicker">{ROLE_INFO[role].label} · {tour.step+1} of {steps.length}</p><button className="demo-icon" onClick={exit} aria-label="Close guide"><X size={16}/></button></div>
        <h2 id="guide-closing-title" className="demo-serif mt-4 text-3xl">{step.title}</h2>
        <p className="mt-4 leading-relaxed">{step.sentence}</p>
        <p className="mt-4 text-sm text-ink-muted" data-testid="guide-closing-share">Send this to a colleague so they can try it too.</p>
        <a className="demo-btn demo-btn-primary mt-5 w-full" href="mailto:hello@dream.inc">hello@dream.inc</a>
        <div className="mt-2"><CopyDemoLink testId={`button-copy-demo-link-${role}`}/></div>
        <button className="demo-btn mt-2 w-full" onClick={()=>{const r=role==='organizer'?'attendee':'organizer';onRole(r,ctx.eventId);startTour(r);}} data-testid="button-tour-switch">See the {ROLE_INFO[role==='organizer'?'attendee':'organizer'].label.toLowerCase()} tour</button>
        <div className="mt-5 flex justify-between"><button className="demo-btn" onClick={()=>moveRef.current(-1)}>Back</button><button className="demo-btn demo-btn-primary" onClick={exit} data-testid="button-tour-finish">Finish</button></div>
      </section>
    </div>}
  </>;
}
