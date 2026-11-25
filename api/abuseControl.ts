import crypto from 'node:crypto';
import type { Response } from 'express';
import { boundedWindowLimiter } from './requestSafety.js';
type Scope='pin'|'payment'|'field'|'admin_lookup';
const ordinary=boundedWindowLimiter(10,60_000),administrative=boundedWindowLimiter(30,60_000);
export async function securityAttempt(database:any,key:string,scope:Scope):Promise<{available:boolean;allowed:boolean}> {
  if (!(scope==='admin_lookup'?administrative:ordinary)(scope+':'+key)) return {available:true,allowed:false};
  if (!database) return {available:false,allowed:false};
  try {
    const {data,error}=await database.rpc('jaga_allow_security_attempt',{p_scope:scope,p_key:crypto.createHash('sha256').update(key).digest('hex')});
    return {available:!error&&typeof data==='boolean',allowed:!error&&data===true};
  } catch {return {available:false,allowed:false};}
}
export async function enforceSecurityAttempt(database:any,key:string,scope:Scope,res:Response):Promise<boolean> {
  const result=await securityAttempt(database,key,scope);
  if (result.available&&result.allowed) return true;
  if (result.available) {
    res.setHeader('Retry-After', '60');
  }
  res.status(result.available?429:503).json({success:false,code:result.available?'RATE_LIMITED':'ABUSE_CONTROL_UNAVAILABLE',
    error:result.available?'Too many attempts. Please try later / Terlalu banyak percubaan. Sila cuba kemudian (Too many PIN checks)':'Service temporarily unavailable / Perkhidmatan tidak tersedia buat sementara waktu'});
  return false;
}
