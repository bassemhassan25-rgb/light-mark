// Companion service on the existing public Sites origin. The main website
// stays on GitHub Pages; old portfolio URLs continue at its canonical domain.
import service from './worker.mjs';
import { issue, verify, cookie, adminCookie, mac } from './auth.mjs';

function denied(message='غير مسموح بالدخول إلى لوحة الإدارة.') {
  return new Response(JSON.stringify({message}),{status:403,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
}
export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url),path=url.pathname;
    if(path.startsWith('/admin')) {
      // These headers are provided and sanitized by Sites dispatch. Public
      // customers stay anonymous; only the Site owner can enter administration.
      const id=request.headers.get('oai-authenticated-user-id');
      if(!env.ADMIN_OWNER_ID) return denied('لوحة الإدارة لم تُضبط بعد.');
      if(id!==env.ADMIN_OWNER_ID) {
        if(!id&&request.method==='GET'&&['/admin','/admin/'].includes(path))
          return Response.redirect(new URL('/signin-with-chatgpt?return_to=%2Fadmin%2F',url),303);
        return denied();
      }
      if(path==='/admin/api/login') return denied('استخدم تسجيل الدخول بحساب مالك الموقع.');
      if(path==='/admin/api/session'&&request.method==='GET') {
        let session=await verify(env,cookie(request),'admin'),token;
        if(!session){const auth=await issue(env,'admin');session=auth.payload;token=auth.token;}
        return Response.json({csrf:await mac(env,'csrf:'+session.id)},{headers:{'Cache-Control':'no-store',...(token?{'Set-Cookie':adminCookie(token,request)}:{})}});
      }
    }
    if(path.startsWith('/v1/')||path.startsWith('/admin')||path==='/health') {
      const response=await service.fetch(request,env,ctx);
      if(request.method==='GET'&&['/admin','/admin/'].includes(path)&&response.ok) {
        const html=(await response.text()).replace('<button id="logout" class="quiet" type="button">تسجيل الخروج</button>','<a id="logout" class="button quiet" href="/signout-with-chatgpt?return_to=%2F" target="_top">تسجيل الخروج</a>');
        return new Response(html,{status:response.status,headers:response.headers});
      }
      return response;
    }
    return Response.redirect(new URL(path+url.search,'https://basmatdaw.com'),302);
  },
  scheduled:service.scheduled
};
