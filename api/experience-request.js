import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
const origins = new Set(['https://amysterling.org','https://www.amysterling.org']);
const devices = new Set(['Any device','iPhone or mobile','Laptop or desktop','Gaming PC','VR headset']);
const limits = new Map();
function limited(req) {
  const key = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const now = Date.now();
  for (const [k,v] of limits) if (v.until < now) limits.delete(k);
  const old=limits.get(key)||{count:0,until:now+600000};
  old.count++; limits.set(key,old);
  return old.count>8;
}
export default async function handler(req,res) {
  const origin=req.headers.origin;
  res.setHeader('Vary','Origin');
  res.setHeader('Cache-Control','no-store');
  if (!origins.has(origin)) return res.status(403).json({error:'Origin not allowed.'});
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if (req.method==='OPTIONS') return res.status(204).end();
  if (req.method!=='POST') return res.status(405).json({error:'Use POST.'});
  if (limited(req)) return res.status(429).json({error:'Too many requests. Please try later.'});
  if (!String(req.headers['content-type']).startsWith('application/json')) return res.status(415).json({error:'Expected JSON.'});
  if (+req.headers['content-length']>12000) return res.status(413).json({error:'Request too large.'});
  let b=req.body;
  try { if(typeof b==='string') b=JSON.parse(b); } catch { return res.status(400).json({error:'Invalid request.'}); }
  if (!b || typeof b!=='object' || Array.isArray(b)) return res.status(400).json({error:'Invalid request.'});
  if (b.website) return res.status(400).json({error:'Please leave the website field blank.'});
  const str=(v)=>typeof v==='string'?v.trim():'';
  const idea=str(b.idea), name=str(b.name), email=str(b.email), device=str(b.device);
  if(!idea || idea.length>2000 || name.length>100 || email.length>200 || (email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || !devices.has(device)) return res.status(400).json({error:'Check your request and try again.'});
  const id=randomUUID(), createdAt=new Date().toISOString();
  try {
    await put('requests/'+createdAt.slice(0,10)+'/'+id+'.json',JSON.stringify({id,createdAt,idea,name,email,device},null,2),{access:'private',contentType:'application/json',addRandomSuffix:false});
    return res.status(201).json({ok:true,id});
  } catch(err) {
    console.error('Request storage failed:',err?.name);
    return res.status(503).json({error:'We could not save your request. Please try again.'});
  }
}
