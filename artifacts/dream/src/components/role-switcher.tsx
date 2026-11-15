import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronUp, X } from 'lucide-react';
import { useStore, type Role } from '@/lib/store';
import { cn } from '@/lib/utils';
import { demoBase, demoMode } from '@/lib/runtime-mode';

const TOUR: {role:Role;label:string;pages:{label:string;to:string}[]}[]=[
  {role:'admin',label:'Super Admin',pages:[{label:'Platform overview',to:'/admin'},{label:'Matching desk',to:'/admin/matching'}]},
  {role:'organizer',label:'Organizer',pages:[
    {label:'Event dashboard',to:'/org/events/e2?tab=dashboard'},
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

export function RoleSwitcher() {
  const {state,update,reset}=useStore();
  const [open,setOpen]=useState(false);
  const nav=useNavigate();
  const {pathname}=useLocation();
  const role:Role=pathname.startsWith('/admin')?'admin':pathname.startsWith('/org')?'organizer':pathname==='/'?state.role:'attendee';
  const selected=TOUR.find(group=>group.role===role)!;
  if(!demoMode)return <a href={`${demoBase}/admin`} className="fixed bottom-4 left-4 z-[100] rounded-full border border-line bg-ink px-4 py-3 text-sm text-paper shadow-lg" data-testid="button-open-demo">Explore demo</a>;
  return <>
    <div className="fixed right-3 top-2 z-[100] flex items-center gap-3 rounded-full border border-line bg-paper px-4 py-2 text-[11px] shadow-sm" role="status">
      <span className="h-2 w-2 rounded-full bg-amber-500" />
      <span>Demo · Fictional data · No live changes</span>
      <a className="tlink" href={import.meta.env.BASE_URL}>Exit demo</a>
    </div>
    <div className="fixed bottom-[76px] left-3 z-[110] lg:bottom-4 lg:left-4" data-testid="role-switcher">
      {open&&<div className="card mb-3 w-[min(350px,calc(100vw-24px))] overflow-hidden p-3 shadow-xl">
        <div className="flex items-center justify-between px-2 py-2"><p className="eyebrow">Explore the platform</p><button className="icon-btn" onClick={()=>setOpen(false)} aria-label="Close demo navigator"><X size={16}/></button></div>
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-paper-2 p-1" role="group" aria-label="Demo roles">
          {TOUR.map(group=><button key={group.role} className={cn('rounded-lg px-1 py-2 text-[12px]',role===group.role?'bg-ink text-paper':'text-ink-muted')} onClick={()=>{update(s=>({...s,role:group.role}));nav(group.pages[0].to);}} data-testid={`button-role-${group.role}`}>{group.label}</button>)}
        </div>
        <nav className="flex max-h-[45vh] flex-col gap-0.5 overflow-auto" aria-label={`${selected.label} demo pages`}>
          {selected.pages.map(page=><button key={page.to} className="navlink w-full text-left text-sm" data-active={pathname===page.to.split('?')[0]?'true':'false'} onClick={()=>{update(s=>({...s,role}));nav(page.to);setOpen(false);}}>{page.label}</button>)}
        </nav>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 border-t border-line px-2 pt-3 text-[12px]">
          <button className="tlink" onClick={()=>{nav('/');setOpen(false);}}>Marketing site</button>
          <button className="tlink" onClick={()=>{reset();setOpen(false);nav('/admin');}}>Reset fictional data</button>
          <a className="tlink" href={import.meta.env.BASE_URL}>Back to live site</a>
        </div>
      </div>}
      <button onClick={()=>setOpen(value=>!value)} aria-expanded={open} aria-label="Open demo navigator" className="flex items-center gap-2 rounded-full border border-line bg-ink px-4 py-3 text-[13px] text-paper shadow-lg" data-testid="button-role-toggle">
        <span className="h-2 w-2 rounded-full bg-amber-400"/>Demo navigator<ChevronUp size={15} className={cn(open&&'rotate-180')}/>
      </button>
    </div>
  </>;
}
