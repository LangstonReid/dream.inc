import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium} from '../../src/server/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';

const configSource=stripTypeScriptTypes(await readFile('artifacts/dream/src/content/landing.ts','utf8'))
  .replaceAll('import.meta.env.MODE',JSON.stringify('production'));
const config=await import(`data:text/javascript;base64,${Buffer.from(configSource).toString('base64')}`);

// Temporary loopback-only static server for the built files, never a deployment.
const root=resolve('artifacts/dream/dist/public'),cache=new Map();
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript',
  '.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon'};
const server=createServer(async(request,response)=>{
  try{
    const url=new URL(request.url,'http://localhost');
    const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+'/')){response.writeHead(403).end();return;}
    if(!cache.has(file)){
      const data=await readFile(file);
      cache.set(file,{data:gzipSync(data),type:mime[extname(file)]??'application/octet-stream'});
    }
    const item=cache.get(file);
    response.writeHead(200,{'content-type':item.type,'content-encoding':'gzip','cache-control':'no-store'}).end(item.data);
  }catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  const session=await context.newCDPSession(page);
  await session.send('Performance.enable');
  const profiling=process.argv.includes('--profile');
  if(profiling){
    await session.send('Profiler.enable');
    await session.send('Profiler.setSamplingInterval',{interval:10000});
    await session.send('Profiler.start');
  }
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled',{cacheDisabled:true});
  await session.send('Network.emulateNetworkConditions',{offline:false,latency:150,
    downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8,connectionType:'cellular4g'});
  await session.send('Emulation.setCPUThrottlingRate',{rate:profiling?1:4});
  await page.addInitScript(()=>{
    window.__landingMetrics={lcp:0,lcpElement:'',cls:0,longTasks:[]};
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries())window.__landingMetrics.longTasks.push({start:entry.startTime,duration:entry.duration});
    }).observe({type:'longtask',buffered:true});
    new PerformanceObserver(list=>{
      const last=list.getEntries().at(-1);
      if(last){window.__landingMetrics.lcp=last.startTime;window.__landingMetrics.lcpElement=last.element?.outerHTML.slice(0,220)??'';}
    }).observe({type:'largest-contentful-paint',buffered:true});
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries())if(!entry.hadRecentInput)window.__landingMetrics.cls+=entry.value;
    }).observe({type:'layout-shift',buffered:true});
  });
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByTestId('page-landing').waitFor({timeout:30000});
  await page.locator('h1').waitFor();
  await page.waitForTimeout(3000);
  for(const pilot of config.PILOTS)assert.equal(await page.getByTestId(`card-pilot-${pilot.id}`).count(),
    config.showStat(pilot)?1:0,'Production pilot visibility disagrees with owner approval');
  assert.equal(await page.getByTestId('text-hero-proof').count(),config.showStat(config.HERO_PROOF)?1:0);
  assert.equal(await page.getByTestId('section-logos').count(),config.PILOT_LOGOS.permissionConfirmed?1:0);
  assert.equal(await page.locator('.lp-tag-pending,[data-testid="notice-preview-verification"]').count(),0);
  assert.equal(await page.locator('iframe').count(),0);
  const metrics=await page.evaluate(()=>({...window.__landingMetrics,
    heading:document.querySelector('h1')?.getBoundingClientRect().toJSON(),
    resources:performance.getEntriesByType('resource').sort((a,b)=>b.duration-a.duration).slice(0,8).map(r=>({
      url:r.name.replace(location.origin,''),duration:r.duration,bytes:r.transferSize
    })),
    navigation:performance.getEntriesByType('navigation')[0].toJSON()}));
  const report={...metrics,profile:{width:390,height:844,rttMs:150,downloadMbps:1.6,cpuSlowdown:profiling?1:4,gzip:true,coldCache:true},
    lcpTargetMs:2000,lcpTargetPassed:metrics.lcp>0&&metrics.lcp<2000,
    productionEvidenceGatesPassed:true,
    limitations:'Lab timing on a local static build, not a Lighthouse score or a measurement of the published app.'};
  const runtime=await session.send('Performance.getMetrics');
  report.runtime=Object.fromEntries(runtime.metrics.filter(m=>/Duration|Count/.test(m.name)).map(m=>[m.name,m.value]));
  await mkdir('generated-artifacts/landing-complete',{recursive:true});
  if(profiling){
    const {profile}=await session.send('Profiler.stop');
    await writeFile('generated-artifacts/landing-complete/startup-cpu-profile.json',JSON.stringify(profile));
    const totals=new Map();
    for(let i=0;i<(profile.samples??[]).length;i++){
      const id=profile.samples[i];
      totals.set(id,(totals.get(id)??0)+(profile.timeDeltas?.[i]??0));
    }
    report.cpuHotspots=profile.nodes.map(node=>({
      name:node.callFrame.functionName,url:node.callFrame.url.replace(base,''),
      line:node.callFrame.lineNumber,column:node.callFrame.columnNumber,
      milliseconds:Math.round((totals.get(node.id)??0)/1000),
    })).filter(node=>node.milliseconds>5&&node.name!=='(idle)')
      .sort((a,b)=>b.milliseconds-a.milliseconds).slice(0,16);
  }
  await page.screenshot({path:'generated-artifacts/landing-complete/production-mobile.png'});
  await writeFile('generated-artifacts/landing-complete/production-metrics.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  await context.close();
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
