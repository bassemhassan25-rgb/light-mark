import { now, random, mac, issue, verify, digest, equal, cookie, adminCookie } from './auth.mjs';
import * as store from './store.mjs';
import { aiReply } from './answers.mjs';
import { ADMIN_HTML, ADMIN_CSS, ADMIN_JS } from './admin.mjs';

const fields = { name:100, phone:40, service:240, activity:180, location:180, date:100, quantity:100, coverage:100, platforms:180, budget:100, notes:1500 };
const labels = { name:'الاسم',phone:'الهاتف أو واتساب',service:'الخدمة',activity:'النشاط',location:'المكان',date:'الموعد المقترح',quantity:'الكمية',coverage:'مدة الفعالية',platforms:'المنصات',budget:'الميزانية الاختيارية',notes:'التفاصيل والمراجع' };
export class HttpError extends Error { constructor(status, message, code='request') { super(message); this.status=status; this.code=code; } }
function json(data,status=200,headers={}) { return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...headers}}); }
function allowed(env,origin) { return (env.ALLOWED_ORIGINS || '').split(',').map(s=>s.trim()).includes(origin); }
function ip(request) { return request.headers.get('CF-Connecting-IP') || 'unavailable'; }
function requireOrigin(request,env,admin=false) {
  const origin=request.headers.get('Origin');
  if(admin ? origin!==new URL(request.url).origin : !origin || !allowed(env,origin)) throw new HttpError(403,'هذا الاتصال غير مسموح.','origin');
}
async function body(request, max=20000) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) throw new HttpError(415,'صيغة الطلب غير صحيحة.');
  if(Number(request.headers.get('Content-Length'))>max) throw new HttpError(413,'الطلب أطول من المسموح.');
  const reader=request.body?.getReader();if(!reader) return {};
  const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done) break;size+=value.length;if(size>max){await reader.cancel();throw new HttpError(413,'الطلب أطول من المسموح.');}chunks.push(value);}
  const data=new Uint8Array(size);let offset=0;for(const part of chunks){data.set(part,offset);offset+=part.length;}
  try { const parsed=JSON.parse(new TextDecoder().decode(data));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error();return parsed; } catch {throw new HttpError(400,'راجع صيغة البيانات.');}
}
function text(value,max,required=false) {
  if(typeof value!=='string'||value.length>max) throw new HttpError(400,'راجع طول وصيغة البيانات.');
  const result=value.replace(/\u0000/g,'').replace(/<[^>]*>/g,'').trim();
  if(required&&!result) throw new HttpError(400,'كمّل البيانات المطلوبة.'); return result;
}
function phoneDigits(value){return value.replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));}
function details(data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw new HttpError(400,'راجع تفاصيل الطلب.');
  const result={};for(const[key,max]of Object.entries(fields))result[key]=text(data[key]??'',max,['name','phone','service','activity','location','date','quantity'].includes(key));
  result.phone=phoneDigits(result.phone);
  if(!/^[+()\d\s-]+$/.test(result.phone)||result.phone.replace(/\D/g,'').length<7||result.phone.replace(/\D/g,'').length>15)throw new HttpError(400,'اكتب رقم هاتف صحيحًا من ٧ إلى ١٥ رقمًا.');
  if(/فعالي|مناسب|حفل|مؤتمر|معرض|event|conference/i.test(`${result.service} ${result.activity}`)&&!result.coverage)throw new HttpError(400,'اذكر مدة الفعالية، ولو بشكل تقريبي.');
  if(/سوشيال|تواصل|حسابات|social|account/i.test(result.service)&&!result.platforms)throw new HttpError(400,'اذكر المنصات المطلوبة.');return result;
}
function settingsInput(data,previous,env,request){
  const result={...previous};
  for(const key of ['enabled','character','autoRotate'])if(typeof data[key]==='boolean')result[key]=data[key];
  if(data.scope!==undefined){if(!['home','selected','all'].includes(data.scope))throw new HttpError(400,'اختيار الصفحات غير صحيح.');result.scope=data.scope;}
  if(data.pages!==undefined){if(!Array.isArray(data.pages)||data.pages.length>50||data.pages.some(p=>typeof p!=='string'||!/^\/[a-zA-Z0-9_\-./%]*$/.test(p)||p.includes('..')))throw new HttpError(400,'اكتب مسارات صفحات صحيحة.');result.pages=[...new Set(data.pages)];}
  for(const[k,max]of Object.entries({greeting:700,knowledge:18000}))if(data[k]!==undefined)result[k]=text(data[k],max,k==='greeting');
  if(data.quickQuestions!==undefined){if(!Array.isArray(data.quickQuestions)||data.quickQuestions.length>24)throw new HttpError(400,'حدّد حتى ٢٤ سؤالًا سريعًا.');result.quickQuestions=data.quickQuestions.map(q=>text(q,100,true));}
  if(data.whatsapp!==undefined){if(typeof data.whatsapp!=='string'||!/^https:\/\/wa\.me\/[0-9]{7,15}$/.test(data.whatsapp))throw new HttpError(400,'اكتب رابط واتساب wa.me صحيحًا.');result.whatsapp=data.whatsapp;}
  for(const[k,min,max]of [['characterSize',260,320],['dailyLimit',10,5000],['retentionDays',0,365]])if(data[k]!==undefined){if(!Number.isInteger(data[k])||data[k]<min||data[k]>max)throw new HttpError(400,'القيمة العددية خارج المدى المسموح.');result[k]=data[k];}
  if(data.position!==undefined){if(!['left','right'].includes(data.position))throw new HttpError(400,'موضع غير صحيح.');result.position=data.position;}
  if(data.model!==undefined){if(typeof data.model!=='string'||!/^[a-zA-Z0-9._:-]{2,100}$/.test(data.model))throw new HttpError(400,'اسم النموذج غير صحيح.');result.model=data.model;}
  for(const[k,extension]of [['modelURL','.glb'],['fallbackURL','.webp']])if(data[k]!==undefined){
    if(data[k]===''){result[k]='';continue;}
    try{const url=new URL(data[k]);if(!allowed(env,url.origin)&&url.origin!==new URL(request.url).origin)throw new Error();if(!url.pathname.toLowerCase().endsWith(extension)||url.search||url.hash||url.username||url.password)throw new Error();result[k]=url.href;}catch{throw new HttpError(400,`اكتب رابط ${extension} دائمًا على نطاق موقعك، دون إضافات مؤقتة.`);}
  }
  return result;
}
async function visitor(request,env){
  requireOrigin(request,env);
  const session=await verify(env,request.headers.get('X-Basmat-Session'),'visitor');if(!session)throw new HttpError(403,'نحدّث الاتصال بالمساعد، ثم نكمل.','session_expired');
  if(!(await store.settings(env)).enabled)throw new HttpError(503,'المساعد غير متاح الآن. يمكنك التواصل على واتساب.');return session;
}
async function admin(request,env,write=false){
  const session=await verify(env,cookie(request),'admin');if(!session)throw new HttpError(401,'سجّل دخول الإدارة أولًا.','admin_login');
  if(write){requireOrigin(request,env,true);if(!equal(request.headers.get('X-Basmat-CSRF')||'',await mac(env,'csrf:'+session.id)))throw new HttpError(403,'أعد تسجيل دخول الإدارة.');}
  return session;
}
function csvCell(value){let s=String(value??'');if(/^[\s\uFEFF\u200B]*[=+@\-\t\r]/u.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
function csvResponse(env){
  const encoder=new TextEncoder();let stopped=false;
  const stream=new ReadableStream({async start(controller){try{
    controller.enqueue(encoder.encode('\uFEFF'+['المرجع','التاريخ UTC','موافقة الحفظ UTC',...Object.values(labels)].map(csvCell).join(',')+'\r\n'));
    let cursor=null;
    do{const page=await store.leads(env,cursor,100);if(!page.length)break;
      for(const row of page){if(stopped)return;controller.enqueue(encoder.encode([row.id,new Date(row.createdAt*1000).toISOString(),new Date(row.consentAt*1000).toISOString(),...Object.keys(labels).map(k=>row.details[k])].map(csvCell).join(',')+'\r\n'));}
      const last=page.at(-1);cursor={time:last.createdAt,id:last.id};if(page.length<100)break;
    }while(!stopped);if(!stopped)controller.close();
  }catch{controller.error(new Error('Export incomplete'));}},cancel(){stopped=true;}});
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuwait'}).format(new Date());
  return new Response(stream,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="basmat-requests-${date}.csv"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
export function createHandler({fetchAI=fetch}={}) {
  return async function handler(request,env){
    const url=new URL(request.url),path=url.pathname;let cors={};
    try{
      if(path.startsWith('/v1/')){
        requireOrigin(request,env);
        cors={'Access-Control-Allow-Origin':request.headers.get('Origin'),'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Basmat-Session','Access-Control-Max-Age':'600'};
        if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
      }
      const result=await route(request,env,{url,path,fetchAI});
      for(const[k,v]of Object.entries(cors))result.headers.set(k,v);
      result.headers.set('X-Content-Type-Options','nosniff');result.headers.set('Referrer-Policy','no-referrer');return result;
    }catch(error){
      const status=error instanceof HttpError?error.status:503;
      return json({code:error instanceof HttpError?error.code:'service_unavailable',message:error instanceof HttpError?error.message:'تعذر إكمال الطلب الآن. التفاصيل أمامك ويمكنك التواصل عبر واتساب.'},status,cors);
    }
  };
}
async function route(request,env,{url,path,fetchAI}) {
  if(request.method==='GET'&&['/admin','/admin/','/admin/app.js','/admin/style.css'].includes(path)){
    const type=path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html';
    const value=type==='text/html'?ADMIN_HTML:type==='text/css'?ADMIN_CSS:ADMIN_JS;
    return new Response(value,{headers:{'Content-Type':`${type}; charset=utf-8`,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});
  }
  if(request.method==='GET'&&path==='/health')return json({ok:true,service:'basmat-assistant'});
  if(request.method==='GET'&&path==='/v1/config')return json({settings:store.publicSettings(await store.settings(env))});
  if(request.method==='POST'&&path==='/v1/session'){
    if(!(await store.settings(env)).enabled)throw new HttpError(503,'المساعد غير متاح الآن. تواصل مع الفريق عبر واتساب.');
    if(!await store.rate(env,'boot',ip(request),20,600))throw new HttpError(429,'طلبات كثيرة. جرّب بعد قليل أو تواصل على واتساب.');
    const session=await issue(env);return json({sessionToken:session.token,aiAvailable:!!await store.key(env)});
  }
  if(request.method==='POST'&&path==='/v1/chat'){
    const session=await visitor(request,env),config=await store.settings(env);
    if(!await store.rate(env,'chat-session',session.id,12,60)||!await store.rate(env,'chat-ip',ip(request),40,60)||!await store.rate(env,'chat-day','site',config.dailyLimit,86400))throw new HttpError(429,'وصلنا عدد كبير من الرسائل. جرّب بعد دقيقة أو تواصل على واتساب.');
    const data=await body(request);if(data.website)throw new HttpError(400,'تعذر قبول الرسالة.');
    const message=text(data.message,1200,true),history=Array.isArray(data.history)?data.history:[];
    return json(await aiReply(message,history,config,await store.key(env),fetchAI));
  }
  if(request.method==='POST'&&path==='/v1/leads'){
    const session=await visitor(request,env);
    if(!await store.rate(env,'lead-session',session.id,3,3600)||!await store.rate(env,'lead-ip',ip(request),10,3600))throw new HttpError(429,'طلبات كثيرة. تقدر تكمل التفاصيل عبر واتساب.');
    const data=await body(request);
    if(data.consent!==true||data.website)throw new HttpError(400,'راجع الملخص ووافق على حفظ بياناته أولًا.');
    if(now()-session.issued<2)throw new HttpError(400,'راجع التفاصيل وانتظر لحظة قبل حفظ الطلب.');
    const saved=await store.saveLead(env,session,details(data.details));
    return json({saved:true,reference:saved.reference,message:'تم حفظ طلبك للمراجعة. الحجز يحتاج تأكيد الفريق.'},saved.duplicate?200:201);
  }
  if(request.method==='POST'&&path==='/admin/api/login'){
    requireOrigin(request,env,true);
    if(!env.ADMIN_TOKEN_HASH||!await store.rate(env,'admin-login',ip(request),5,900))throw new HttpError(429,'توقف قليلًا قبل المحاولة مرة أخرى.');
    const data=await body(request),code=text(data.accessCode,200,true);
    if(!equal(await digest(code),env.ADMIN_TOKEN_HASH))throw new HttpError(401,'رمز الدخول غير صحيح.');
    const auth=await issue(env,'admin');return json({csrf:await mac(env,'csrf:'+auth.payload.id)},200,{'Set-Cookie':adminCookie(auth.token,request)});
  }
  if(path.startsWith('/admin/api/')){
    const auth=await admin(request,env,!['GET','HEAD'].includes(request.method));
    if(request.method==='GET'&&path==='/admin/api/session')return json({csrf:await mac(env,'csrf:'+auth.id)});
    if(request.method==='POST'&&path==='/admin/api/logout')return json({ok:true},200,{'Set-Cookie':adminCookie('',request,true)});
    if(request.method==='GET'&&path==='/admin/api/settings')return json({settings:await store.settings(env),keyConfigured:!!await store.key(env),keyFromEnvironment:!!env.OPENAI_API_KEY});
    if(request.method==='POST'&&path==='/admin/api/settings'){
      const data=await body(request,60000),updated=settingsInput(data,await store.settings(env),env,request);
      if(data.apiKey!==undefined&&data.apiKey!==''&&(typeof data.apiKey!=='string'||!/^[a-zA-Z0-9_-]{20,400}$/.test(data.apiKey)))throw new HttpError(400,'صيغة مفتاح التشغيل غير صحيحة.');
      if(data.removeKey===true)await env.DB.prepare('DELETE FROM settings WHERE name = ?').bind('openai_key').run();
      else if(data.apiKey)await store.saveKey(env,data.apiKey);
      await store.saveSettings(env,updated);return json({ok:true,keyConfigured:!!await store.key(env)});
    }
    if(request.method==='GET'&&path==='/admin/api/leads'){
      let cursor=null;if(url.searchParams.has('before')){try{cursor=JSON.parse(url.searchParams.get('before'));if(!Number.isSafeInteger(cursor.time)||typeof cursor.id!=='string'||cursor.id.length>80)throw new Error();}catch{throw new HttpError(400,'صفحة طلبات غير صحيحة.');}}
      const rows=await store.leads(env,cursor,51),hasMore=rows.length>50;rows.length=Math.min(rows.length,50);const last=rows.at(-1);
      return json({leads:rows,nextCursor:hasMore&&last?{time:last.createdAt,id:last.id}:null});
    }
    if(request.method==='GET'&&path==='/admin/api/leads.csv')return csvResponse(env);
    if(request.method==='DELETE'&&path.startsWith('/admin/api/leads/')){
      const id=decodeURIComponent(path.slice('/admin/api/leads/'.length));if(!/^BD-[A-Za-z0-9_-]{8,40}$/.test(id))throw new HttpError(400,'مرجع غير صحيح.');
      await env.DB.prepare('DELETE FROM leads WHERE id = ?').bind(id).run();return json({deleted:true});
    }
  }
  throw new HttpError(404,'الصفحة غير موجودة.','not_found');
}
const handler=createHandler();
export default {fetch:handler,async scheduled(_controller,env){await store.cleanup(env);}};
