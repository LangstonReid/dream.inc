import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {AppShell} from './app-shell';
import {Page} from './dream';
import {useStore} from '@/lib/store';
import {getEvents} from '@/lib/selectors';
import {captureRequest} from '@/lib/live/data';

interface Report {id:string;matchId:string;reason:string;status:string;createdAt:string}
export function CommunicationModeration() {
  const {state}=useStore();
  const accountId=state.capture?.userId??undefined;
  const [reports,setReports]=useState<Report[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const refresh=useCallback(async()=>{
    try{setReports(await captureRequest<Report[]>('communications',{operation:'reports'},accountId));setError('');}
    catch(e){setError(e instanceof Error?e.message:'Could not load reports');}
  },[accountId]);
  useEffect(()=>{void refresh();const timer=window.setInterval(()=>void refresh(),10000);return()=>window.clearInterval(timer);},[refresh]);
  const moderate=async(r:Report)=>{
    setBusy(true);try{
      await captureRequest('communications',{operation:'moderate',matchId:r.matchId,reportId:r.id},accountId);await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Could not resolve report');}finally{setBusy(false);}
  };
  return <AppShell><Page>
    <p className="eyebrow">Matching desk</p><h1 className="h2 mt-3">Review introductions <em>and reports.</em></h1>
    <p className="mt-4 text-ink-muted">Review ranked Dream/Give suggestions inside a community. Approving an introduction invites both members to consent; it never sends a message on their behalf.</p>
    <p className="caption mt-3">Cross-community introductions are not enabled: membership in one community does not grant access to another community’s members.</p>
    <ul className="mt-5 space-y-2">{getEvents(state).filter(e=>state.capture?.ownedEventIds.includes(e.id)).map(e=><li key={e.id}><Link className="tlink" to={`/org/events/${e.id}?tab=matches`}>Review {e.name} suggestions</Link></li>)}</ul>
    <h2 className="h3 mt-10">Member reports</h2>
    {error&&<p role="alert" className="mt-4">{error}<button className="tlink ml-3" onClick={()=>void refresh()}>Retry</button></p>}
    {!reports.length&&!error&&<p className="caption mt-4">No reports in communities you moderate.</p>}
    <ul className="mt-4 space-y-4">{reports.map(r=><li key={r.id} className="card p-5"><p className="whitespace-pre-wrap">{r.reason}</p><p className="caption mt-2">{r.status==='open'?'Blocked automatically pending review':'Resolved; conversation remains closed'}</p>
      {r.status==='open'&&<button className="btn btn-outline mt-3" disabled={busy} onClick={()=>void moderate(r)}>Resolve and keep conversation closed</button>}</li>)}</ul>
  </Page></AppShell>;
}
