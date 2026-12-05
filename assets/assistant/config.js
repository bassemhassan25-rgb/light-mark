(() => {
  'use strict';
  // After the companion service is published, put its permanent HTTPS URL here.
  // This is a public address, never an OpenAI key or administration credential.
  const SERVICE_URL = 'https://basmat-daw-studio-kw.d6b7fdggwf.chatgpt.site';
  const script = document.currentScript;
  const assets = new URL('./', script.src).href;
  const siteBase = new URL('../../', script.src).href;
  const content = window.SITE_CONTENT;
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const service = SERVICE_URL || (local ? 'http://127.0.0.1:8787' : '');
  window.BDAA_CONFIG = {
    endpoint: service ? service.replace(/\/+$/, '') + '/v1/' : '', assets, siteBase,
    greeting: 'أهلًا بك في بصمة الضوء 👋 كيف يمكنني مساعدتك في التصوير أو صناعة المحتوى أو إدارة حسابات التواصل الاجتماعي؟',
    quickQuestions: ['خدمات التصوير', 'تصوير المنتجات', 'تصوير الفعاليات', 'إدارة السوشيال ميديا', 'صناعة المحتوى', 'تصميم الإعلانات', 'الباقات والأسعار', 'طلب عرض سعر', 'التحدث عبر واتساب'],
    whatsapp: 'https://wa.me/' + content.company.whatsapp,
    contacts: content.whatsappContacts.map(item => ({id:item.id,label:item.label,display:item.display,url:'https://wa.me/'+item.number})),
    services: content.services.map(({id,title,description}) => ({id,title,description})),
    character:true, position:'left', characterSize:280, autoRotate:true,
    modelURL:assets+'models/basmat-photographer-3d.glb', fallbackURL:'', retentionDays:0,
    enabled:true, scope:'home', pages:[], version:'standalone-3'
  };
})();
