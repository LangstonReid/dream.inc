// Remove only white pixels connected to the outside, preserving the arrow's white fill.
import {createRequire} from 'node:module';
const sharp=createRequire(new URL('../../src/server/package.json',import.meta.url))('sharp');
const source='attached_assets/Screenshot_2026-11-26_at_10.40.18_PM_1795750822290.png';
const output='artifacts/dream/src/components/demo/guide-cursor.png';
const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const {width:w,height:h}=info;
const outside=new Uint8Array(w*h),queue=[];
const bright=i=>data[i*4]>205&&data[i*4+1]>205&&data[i*4+2]>205;
const add=i=>{if(!outside[i]&&bright(i)){outside[i]=1;queue.push(i);}};
for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}
for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
for(let q=0;q<queue.length;q++){
  const i=queue[q],x=i%w,y=Math.floor(i/w);
  if(x)add(i-1);if(x<w-1)add(i+1);if(y)add(i-w);if(y<h-1)add(i+w);
}
let left=w,top=h,right=0,bottom=0,white=0;
for(let i=0;i<w*h;i++){
  if(outside[i])data[i*4+3]=0;
  else{
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    if(bright(i))white++;
  }
}
if(white<1000)throw new Error('The arrow must retain its enclosed white fill.');
// A one-pixel transparent border keeps the original antialiased edge intact.
left=Math.max(0,left-1);top=Math.max(0,top-1);right=Math.min(w-1,right+1);bottom=Math.min(h-1,bottom+1);
await sharp(data,{raw:{width:w,height:h,channels:4}}).extract({left,top,width:right-left+1,height:bottom-top+1}).png().toFile(output);
console.log({output,width:right-left+1,height:bottom-top+1,opaqueWhitePixels:white});
