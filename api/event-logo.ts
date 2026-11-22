import {publicEventLogo} from '../src/server/index.js';
import type {IncomingMessage,ServerResponse} from 'node:http';

export default async function eventLogo(req:IncomingMessage,res:ServerResponse){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  try{
    const logo=await publicEventLogo(new URL(req.url??'/','http://localhost').searchParams.get('invite')??'');
    if(logo?.url){res.writeHead(302,{Location:logo.url}).end();return;}
    if(logo?.image){res.writeHead(200,{'Content-Type':'image/png'}).end(logo.image);return;}
  }catch{/* No lookup detail is public. */}
  res.writeHead(404).end();
}
