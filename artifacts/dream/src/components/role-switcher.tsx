import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronUp, X } from 'lucide-react';
import { useStore, type Role } from '@/lib/store';
import { cn } from '@/lib/utils';
import { demoBase, demoMode, DEMO_START_PATH } from '@/lib/runtime-mode';

const PUBLIC_DEMO_ENTRY_PATHS = new Set(['/', '/pricing', '/join', '/privacy']);

const TOUR: {role:Role;label:string;pages:{label:string;to:string}[]}[]=[
  {role:'admin',label:'Super Admin',pages:[{label:'Platform overview',to:'/admin'},{label:'Matching desk',to:'/admin/matching'}]},
  {role:'organizer',label:'Organizer',pages:[
    {label:'Event dashboard',to:DEMO_START_PATH},
    {label:'People directory',to:'/org/events/e2?tab=people'},
    {label:'Community matches',to:'/org/events/e2?tab=matches'},
    {label:'Community analytics',to:'/org/events/e2?tab=analytics'},
    {label:'Settings & white labeling',to:'/org/events/e2?tab=settings'},
    {label:'Organization analytics',to:'/org/analytics'},
    {label:'Create an event',to:'/org/events/new'},
    {label:'Plans & billing',to:'/org/billing'},
  ]},
  {role:'attendee',label:'Attendee',pages:[
    {label:'My profile & giving impact',to:'/profile'},{label:'My matches',to:'/matches'},
    {label:'My conversations',to:'/messages'},{label:'Account settings',to:'/settings'},
    {label:'Event invitation',to:'/i/long-table?welcome=1'},{label:'Onboarding',to:'/onboard?e=e1'},
  ]},
];

export function DemoEntryButton() {
  return (
    <a href={`${demoBase}${DEMO_START_PATH}`} data-testid="button-open-demo-top"
      className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full border-2 border-[#bf9a67] bg-[#20150e] px-3 text-[12px] font-bold uppercase tracking-[0.04em] text-white shadow-[0_4px_18px_rgba(32,21,14,0.22)] transition hover:bg-[#3c291b] hover:shadow-[0_5px_24px_rgba(32,21,14,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-600 sm:min-h-[52px] sm:px-5 sm:text-[14px]">
      <span aria-hidden="true" className="hidden h-2 w-2 rounded-full bg-amber-300 sm:block" />
      Explore demo <ArrowUpRight aria-hidden="true" size={16}/>
    </a>
  );
}

export function RoleSwitcher() {
  const {state,update,reset}=useStore();
  const [open,setOpen]=useState(false);
  const nav=useNavigate();
  const {pathname,search}=useLocation();
  const role:Role=pathname.startsWith('/admin')?'admin':pathname.startsWith('/org')?'organizer':pathname==='/'?state.role:'attendee';
  const selected=TOUR.find(group=>group.role===role)!;
  const switchRole=(next:Role)=>{
    const group=TOUR.find(item=>item.role===next)!;
    update(s=>({...s,role:next}));
    nav(group.pages[0].to);
    setOpen(false);
  };
  if(!demoMode)return PUBLIC_DEMO_ENTRY_PATHS.has(pathname.replace(/\/$/, '') || '/') ? <a href={`${demoBase}${DEMO_START_PATH}`} className="fixed bottom-4 left-4 z-[100] rounded-full border border-line bg-ink px-4 py-3 text-sm text-paper shadow-lg" data-testid="button-open-demo">Explore demo</a> : null;
  return <>
    <header className="fixed inset-x-0 top-0 z-[150] bg-[#a42d38] text-white shadow-lg" data-testid="demo-role-ribbon">
      <div className="mx-auto flex h-[120px] max-w-[1600px] flex-col justify-center gap-2 px-4 py-3 lg:h-[84px] lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:px-6">
        <div className="flex items-center justify-between gap-4">
          <div aria-live="polite">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/80">Interactive demo · Fictional data</p>
            <p className="text-[16px] font-semibold">{selected.label} view</p>
          </div>
          <a className="rounded-full border border-white/40 px-3 py-2 text-[12px] font-medium text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white lg:hidden" href={import.meta.env.BASE_URL}>Exit demo</a>
        </div>
        <nav className="grid grid-cols-3 gap-1.5 sm:gap-2" aria-label="Switch demo view">
          {(['organizer','attendee','admin'] as const).map(view=>{
            const group=TOUR.find(item=>item.role===view)!;
            return <button key={view} type="button" aria-pressed={role===view}
              className={cn('min-h-11 rounded-full border px-3 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-5 sm:text-[14px]',role===view?'border-white bg-white text-[#8c1e2b] shadow-sm':'border-white/40 bg-white/5 text-white hover:bg-white/15')}
              onClick={()=>switchRole(view)} data-testid={`ribbon-role-${view}`}>{group.label}</button>;
          })}
        </nav>
        <div className="hidden text-right lg:block">
          <a className="rounded-full border border-white/40 px-3 py-2 text-[12px] font-medium text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white" href={import.meta.env.BASE_URL}>Exit demo</a>
          <p className="mt-2 text-[10px] text-white/80">No live changes</p>
        </div>
      </div>
    </header>
    <div className="fixed bottom-[76px] left-3 z-[110] lg:bottom-4 lg:left-4" data-testid="role-switcher">
      {open&&<div className="card mb-3 w-[min(350px,calc(100vw-24px))] overflow-hidden p-3 shadow-xl">
        <div className="flex items-center justify-between px-2 py-2"><p className="eyebrow">Explore the platform</p><button className="icon-btn" onClick={()=>setOpen(false)} aria-label="Close demo navigator"><X size={16}/></button></div>
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-paper-2 p-1" role="group" aria-label="Demo roles">
          {TOUR.map(group=><button key={group.role} className={cn('rounded-lg px-1 py-2 text-[12px]',role===group.role?'bg-ink text-paper':'text-ink-muted')} onClick={()=>switchRole(group.role)} data-testid={`button-role-${group.role}`}>{group.label}</button>)}
        </div>
        <nav className="flex max-h-[45vh] flex-col gap-0.5 overflow-auto" aria-label={`${selected.label} demo pages`}>
          {selected.pages.map(page=><button key={page.to} className="navlink w-full text-left text-sm" data-active={pathname+search===page.to?'true':'false'} onClick={()=>{update(s=>({...s,role}));nav(page.to);setOpen(false);}}>{page.label}</button>)}
        </nav>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 border-t border-line px-2 pt-3 text-[12px]">
          <button className="tlink" onClick={()=>{reset();setOpen(false);nav(DEMO_START_PATH);}}>Reset fictional data</button>
          <a className="tlink" href={import.meta.env.BASE_URL}>Back to live site</a>
        </div>
      </div>}
      <button onClick={()=>setOpen(value=>!value)} aria-expanded={open} aria-label="Open demo navigator" className="flex items-center gap-2 rounded-full border border-line bg-ink px-4 py-3 text-[13px] text-paper shadow-lg" data-testid="button-role-toggle">
        <span className="h-2 w-2 rounded-full bg-amber-400"/>Demo navigator<ChevronUp size={15} className={cn(open&&'rotate-180')}/>
      </button>
    </div>
  </>;
}
