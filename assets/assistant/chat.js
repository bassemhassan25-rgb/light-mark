const texts = {
  name: ['ما اسمك؟', 'الاسم', 'Your name?', 'Name'],
  phone: ['ما رقم الهاتف أو واتساب المناسب للتواصل؟', 'مثال: +965…', 'What phone or WhatsApp number can the team reach you on?', 'Phone / WhatsApp'],
  service: ['ما الخدمة المطلوبة؟', 'الخدمة أو نوع المشروع', 'Which service do you need?', 'Service or project type'],
  activity: ['ما نوع نشاطك أو مشروعك؟', 'مطعم، متجر، شركة…', 'What type of business or project is it?', 'Business / project type'],
  location: ['أين تريد تنفيذ المشروع؟', 'المنطقة ومكان التصوير', 'Where would the project take place?', 'Area and shooting location'],
  date: ['ما الموعد التقريبي المطلوب؟', 'موعد مقترح أو مرن', 'When would you like to start?', 'Approximate date / flexible'],
  quantity: ['ما عدد الصور أو الفيديوهات التقريبي؟', 'عدد تقريبي أو محتاج ترشيح', 'Approximately how many photos or videos?', 'Quantity / need advice'],
  coverage: ['كم ساعة تحتاج لتغطية الفعالية؟', 'المدة التقريبية أو غير محددة', 'How long is the event coverage?', 'Approximate duration'],
  platforms: ['ما المنصات التي تريد إدارتها؟', 'اكتب المنصات المطلوبة', 'Which social platforms need management?', 'Platforms'],
  budget: ['هل عندك ميزانية تقريبية؟ هذا السؤال اختياري.', 'ميزانية تقريبية — اختياري', 'Any approximate budget? This is optional.', 'Approximate budget — optional'],
  notes: ['هل تريد إضافة تفاصيل أو روابط مراجع بصرية؟ اختياري.', 'تفاصيل وروابط مراجع — اختياري', 'Any details or links to visual references? Optional.', 'Notes / reference links — optional'],
};
const limits = { name: 100, phone: 40, service: 240, activity: 180, location: 180, date: 100, quantity: 100, coverage: 100, platforms: 180, budget: 100, notes: 1500 };
const labels = { name: ['الاسم', 'Name'], phone: ['رقم الهاتف أو واتساب', 'Phone / WhatsApp'], service: ['الخدمة المطلوبة', 'Requested service'], activity: ['نوع النشاط', 'Business / project'], location: ['مكان التنفيذ', 'Location'], date: ['الموعد المقترح', 'Proposed date'], quantity: ['عدد الصور أو الفيديوهات', 'Photo / video quantity'], coverage: ['مدة تغطية الفعالية', 'Event coverage duration'], platforms: ['المنصات', 'Platforms'], budget: ['الميزانية الاختيارية', 'Optional budget'], notes: ['تفاصيل ومراجع', 'Notes and references'] };
export async function createChat(panel, config, close) {
  let nonce = '', history = [], pending = false, controller, generation = 0, language = 'ar', details = {}, step = 0, quote = false, editing = false, saved = false, sessionPromise;
  panel.innerHTML = `<header class="bdaa-head"><div><small>نصنع محتوى… يترك أثر</small><h2>مساعد بصمة الضوء</h2><p class="bdaa-mode">معاك في بداية فكرتك</p></div><div class="bdaa-tools"><button type="button" class="bdaa-clear" aria-label="مسح المحادثة">مسح</button><button type="button" class="bdaa-close" aria-label="إغلاق المحادثة">×</button></div></header><div class="bdaa-log" role="log" aria-label="رسائل المحادثة" aria-live="polite" aria-relevant="additions"></div><div class="bdaa-typing" role="status" hidden>يكتب الآن<span aria-hidden="true">…</span></div><div class="bdaa-quick" aria-label="أسئلة سريعة"></div><div class="bdaa-quote" hidden></div><form class="bdaa-composer"><label class="bdaa-sr" for="bdaa-message">سؤالك</label><textarea id="bdaa-message" maxlength="1200" rows="1" placeholder="اسألنا عن فكرتك…" dir="auto" required></textarea><label class="bdaa-honey" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><button type="submit" class="bdaa-send" aria-label="إرسال السؤال">إرسال</button></form><p class="bdaa-privacy">المحادثة آلية، والفريق يؤكد التفاصيل. تُعالج الأسئلة عبر OpenAI عند تفعيل الخدمة، ولا تُحفظ بيانات طلبك إلا بموافقتك.</p>`;
  const $ = selector => panel.querySelector(selector), log = $('.bdaa-log'), input = $('#bdaa-message'), quick = $('.bdaa-quick'), quoteBox = $('.bdaa-quote');
  $('.bdaa-close').addEventListener('click', close);
  function message(text, role = 'assistant') {
    const article = document.createElement('div'); article.className = `bdaa-message bdaa-${role}`; article.dir = 'auto'; article.textContent = text;
    log.append(article); while (log.children.length > 50) log.firstElementChild.remove(); log.scrollTop = log.scrollHeight; return article;
  }
  function link(number, label, text) {
    const a = document.createElement('a');
    const url = new URL(number); url.searchParams.set('text', text);
    a.href = url.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'bdaa-action'; a.textContent = label; return a;
  }
  function contactLinks(container, text) {
    const primary = config.contacts.find(contact => contact.url === config.whatsapp);
    const title = primary ? (language === 'en' ? `WhatsApp ${primary.id === 'usa' ? 'USA' : 'Kuwait'}` : primary.label) : (language === 'en' ? 'WhatsApp the team' : 'واتساب الفريق');
    container.append(link(config.whatsapp, title, text));
    for (const contact of config.contacts.filter(contact => contact.url !== config.whatsapp)) container.append(link(contact.url, language === 'en' ? `WhatsApp ${contact.id === 'usa' ? 'USA' : 'Kuwait'}` : contact.label, text));
  }
  function handoff() {
    const box = document.createElement('div'); box.className = 'bdaa-handoffs';
    contactLinks(box, quote && details.service ? summary() : 'السلام عليكم، شفت أعمال بصمة ضوء وحابب أعرف تفاصيل تنفيذ مشروع.'); log.append(box); log.scrollTop = log.scrollHeight;
  }
  function quickButtons() {
    quick.replaceChildren();
    for (const label of config.quickQuestions) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
      button.addEventListener('click', () => {
        if (pending) return;
        if (/واتساب|whatsapp/i.test(label)) { message(label, 'user'); handoff(); }
        else if (/عرض سعر|quote/i.test(label)) startQuote();
        else ask(label);
      }); quick.append(button);
    }
  }
  async function fetchJSON(url, options) {
    const timeout = new AbortController(), parent = options.signal;
    const cancel = () => timeout.abort();
    const timer = setTimeout(cancel, 35000);
    parent?.addEventListener('abort', cancel, { once: true });
    if (parent?.aborted) cancel();
    try {
      const response = await fetch(url, { ...options, signal: timeout.signal });
      return { response, result: await response.json() };
    } finally { clearTimeout(timer); parent?.removeEventListener('abort', cancel); }
  }
  async function session() {
    if (!config.endpoint) return;
    if (nonce) return;
    sessionPromise ||= fetchJSON(`${config.endpoint}session`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(({ response: r, result: data }) => {
      if (!r.ok || !data.sessionToken) throw new Error(data.message || 'تعذر الاتصال بالمساعد.');
      nonce = data.sessionToken; $('.bdaa-mode').textContent = data.aiAvailable ? 'مساعد آلي • التفاصيل يراجعها الفريق' : 'إجابات من معلومات الموقع • الفريق معاك على واتساب';
    }).finally(() => { sessionPromise = null; });
    await sessionPromise;
  }
  async function request(path, data, retried = false) {
    await session();
    const { response, result } = await fetchJSON(`${config.endpoint}${path}`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-Basmat-Session': nonce }, body: JSON.stringify(data), signal: controller?.signal });
    if (response.status === 403 && result.code === 'session_expired' && !retried) { nonce = ''; await session(); return request(path, data, true); }
    if (!response.ok) { const error = new Error(result.message || 'تعذر إكمال الطلب الآن.'); error.publicMessage = true; throw error; }
    return result;
  }
  function busy(value) {
    pending = value; $('.bdaa-typing').hidden = !value; $('.bdaa-send').disabled = value; input.disabled = value;
    quick.querySelectorAll('button').forEach(button => { button.disabled = value; });
  }
  async function ask(text) {
    if (pending || !text.trim()) return;
    language = /\p{Script=Arabic}/u.test(text) ? 'ar' : /[a-z]/i.test(text) ? 'en' : language;
    message(text, 'user'); input.value = ''; const run = generation; busy(true); controller = new AbortController();
    try {
      const recent = history.map(turn => ({ role: turn.role, content: turn.content.slice(0, 1200) }));
      // Bound UTF-8 bytes, not just characters, so long Arabic conversations
      // remain below the REST request limit without loading/storing transcripts.
      while (recent.length && new TextEncoder().encode(JSON.stringify({ message: text, history: recent })).length > 16000) recent.shift();
      const data = config.endpoint ? await request('chat', { message: text.slice(0, 1200), history: recent, website: $('.bdaa-honey input').value }) : offlineReply(text);
      if (run !== generation) return;
      const reply = data.reply || (language === 'en' ? 'Please contact the team for this detail.' : 'خلّينا نراجع التفاصيل مع الفريق.');
      message(reply); history = [...history, { role: 'user', content: text }, { role: 'assistant', content: reply }].slice(-10);
      if (data.suggestQuote || data.fallback) {
        const actions = document.createElement('div'); actions.className = 'bdaa-handoffs';
        const button = document.createElement('button'); button.type = 'button'; button.className = 'bdaa-action'; button.textContent = language === 'en' ? 'Prepare a project brief' : 'جهّز طلب عرض سعر'; button.addEventListener('click', startQuote); actions.append(button); contactLinks(actions, 'السلام عليكم، أريد مناقشة تفاصيل مشروعي مع فريق بصمة ضوء.'); log.append(actions); log.scrollTop = log.scrollHeight;
      }
    } catch (error) {
      if (run !== generation) return;
      message(language === 'en' ? 'The assistant is unavailable right now. Your message has not been submitted as a project request. You can prepare a brief or speak to the team on WhatsApp.' : error.publicMessage ? error.message : 'تعذر الاتصال بالمساعد الآن. تقدر تجهّز طلبك أو تتكلم مع الفريق على واتساب.'); handoff();
    } finally { if (run === generation) { busy(false); if (!quote) input.focus({ preventScroll: true }); } }
  }
  $('.bdaa-composer').addEventListener('submit', event => { event.preventDefault(); ask(input.value.trim()); });
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (!pending) $('.bdaa-composer').requestSubmit(); } });
  const steps = () => {
    const fields = ['name', 'phone', 'service', 'activity', 'location', 'date', 'quantity'];
    if (/فعالي|مناسب|حفل|مؤتمر|معرض|event|conference/i.test(`${details.service || ''} ${details.activity || ''}`)) fields.push('coverage');
    if (/سوشيال|تواصل|حسابات|social|account/i.test(details.service || '')) fields.push('platforms');
    return [...fields, 'budget', 'notes'];
  };
  function startQuote() {
    if (pending) return;
    quote = true; saved = false; editing = false; step = 0; quick.hidden = true; $('.bdaa-composer').hidden = true; quoteBox.hidden = false; renderStep();
  }
  function renderStep() {
    const fields = steps(), field = fields[step];
    if (!field) { renderSummary(); return; }
    const en = language === 'en', label = texts[field], optional = ['budget', 'notes'].includes(field);
    quoteBox.replaceChildren();
    const top = document.createElement('p'); top.className = 'bdaa-step'; top.textContent = en ? `Project brief · ${step + 1}/${fields.length}` : `تجهيز الطلب · ${step + 1}/${fields.length}`;
    const form = document.createElement('form'); form.className = 'bdaa-quote-form';
    const question = document.createElement('label'); question.htmlFor = 'bdaa-quote-value'; question.textContent = label[en ? 2 : 0];
    const value = document.createElement(field === 'notes' ? 'textarea' : 'input'); value.id = 'bdaa-quote-value'; value.name = field; value.dir = 'auto'; value.maxLength = limits[field]; value.placeholder = label[en ? 3 : 1]; value.value = details[field] || ''; value.required = !optional;
    if (field === 'phone') { value.type = 'tel'; value.autocomplete = 'tel'; }
    if (field === 'name') value.autocomplete = 'name';
    const hint = document.createElement('p'); hint.className = 'bdaa-field-note';
    if (field === 'date') hint.textContent = en ? 'A proposed date; the team confirms availability.' : 'موعد مقترح؛ الفريق يؤكد إمكانية التنفيذ.';
    if (field === 'budget') hint.textContent = en ? 'Your estimate is not a studio price or commitment.' : 'الرقم الذي تذكره تقدير منك، وليس سعرًا أو اتفاقًا من الاستوديو.';
    const error = document.createElement('p'); error.className = 'bdaa-error'; error.setAttribute('role', 'alert');
    const actions = document.createElement('div'); actions.className = 'bdaa-form-actions';
    const next = document.createElement('button'); next.type = 'submit'; next.className = 'bdaa-action'; next.textContent = editing ? (en ? 'Save edit' : 'حفظ التعديل') : (en ? 'Next' : 'التالي'); actions.append(next);
    if (optional) {
      const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'bdaa-text-button'; skip.textContent = en ? 'Skip' : 'تخطي'; skip.addEventListener('click', () => { details[field] = ''; advance(); }); actions.append(skip);
    }
    if (step > 0) {
      const back = document.createElement('button'); back.type = 'button'; back.className = 'bdaa-text-button'; back.textContent = en ? 'Back' : 'رجوع'; back.addEventListener('click', () => { details[field] = value.value; step--; renderStep(); }); actions.append(back);
    }
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'bdaa-text-button'; cancel.textContent = en ? 'Back to chat' : 'رجوع للمحادثة'; cancel.addEventListener('click', () => { details[field] = value.value; quote = false; quoteBox.hidden = true; quick.hidden = false; $('.bdaa-composer').hidden = false; input.focus({ preventScroll: true }); });
    function advance() {
      saved = false;
      if (editing) {
        const missing = steps().find(field => ['coverage', 'platforms'].includes(field) && details[field] === undefined);
        if (missing) { step = steps().indexOf(missing); renderStep(); }
        else { editing = false; renderSummary(); }
      } else { step++; renderStep(); }
    }
    form.addEventListener('submit', event => {
      event.preventDefault(); const text = field === 'phone' ? value.value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)) : value.value.trim();
      if (!optional && !text) return;
      if (field === 'phone' && !/^[+()\d\s-]+$/.test(text)) { error.textContent = en ? 'Enter a phone number.' : 'اكتب رقم هاتف صحيحًا.'; return; }
      if (field === 'phone' && (text.replace(/\D/g, '').length < 7 || text.replace(/\D/g, '').length > 15)) { error.textContent = en ? 'Use 7–15 digits.' : 'اكتب رقمًا من ٧ إلى ١٥ رقمًا.'; return; }
      details[field] = text; advance();
    });
    form.append(question, value, hint, error, actions, cancel); quoteBox.append(top, form); value.focus({ preventScroll: true });
  }
  function summary() {
    const en = language === 'en';
    return [(en ? 'Hello Basmat Daw, I would like a project quotation.' : 'السلام عليكم بصمة ضوء، أرغب في عرض سعر لمشروعي.'), ...steps().map(field => `${labels[field][en ? 1 : 0]}: ${details[field] || (en ? 'Not specified' : 'غير محدد')}`), en ? 'Please review availability and the final quote. No booking confirmed yet.' : 'يرجى مراجعة التفاصيل والموعد وعرض السعر. هذا الطلب لا يؤكد الحجز.'].join('\n');
  }
  function renderSummary() {
    const en = language === 'en'; quoteBox.replaceChildren();
    const title = document.createElement('h3'); title.textContent = en ? 'Review your project brief' : 'راجع ملخص طلبك';
    const list = document.createElement('dl'); list.className = 'bdaa-summary';
    steps().forEach((field, index) => {
      const row = document.createElement('div'), term = document.createElement('dt'), value = document.createElement('dd'), edit = document.createElement('button');
      term.textContent = labels[field][en ? 1 : 0]; value.textContent = details[field] || (en ? 'Not specified' : 'غير محدد'); value.dir = 'auto';
      edit.type = 'button'; edit.className = 'bdaa-text-button'; edit.textContent = en ? 'Edit' : 'تعديل'; edit.setAttribute('aria-label', `${edit.textContent} ${term.textContent}`); edit.addEventListener('click', () => { step = index; editing = true; renderStep(); });
      row.append(term, value, edit); list.append(row);
    });
    const label = document.createElement('label'); label.className = 'bdaa-consent';
    const consent = document.createElement('input'); consent.type = 'checkbox'; consent.id = 'bdaa-save-consent';
    const consentText = document.createElement('span');
    const retention = config.retentionDays > 0 ? (en ? ` A ${config.retentionDays}-day retention policy with periodic deletion applies.` : ` مدة الاحتفاظ ${config.retentionDays} يومًا مع حذف دوري.`) : (en ? ' The team keeps the request until it is deleted administratively; I can request deletion.' : ' يبقى الطلب حتى تحذفه إدارة الموقع، ويمكنني طلب حذف بياناتي.');
    consentText.textContent = (en ? 'I agree to save these details privately with the studio so the team can contact me.' : 'أوافق على حفظ هذه التفاصيل بشكل خاص في لوحة الموقع ليتواصل معي الفريق.') + retention;
    label.append(consent, consentText);
    const save = document.createElement('button'); save.type = 'button'; save.className = 'bdaa-action bdaa-save'; save.disabled = true; save.textContent = en ? 'Save request for the team' : 'احفظ طلبي للفريق';
    const status = document.createElement('p'); status.className = 'bdaa-save-status'; status.setAttribute('role', 'status');
    if (!config.endpoint) { label.hidden=true;save.hidden=true; }
    consent.addEventListener('change', () => { save.disabled = !consent.checked || saved; });
    save.addEventListener('click', async () => {
      if (!consent.checked || saved || pending) return;
      const run = generation; save.disabled = true; status.textContent = en ? 'Saving…' : 'نحفظ طلبك…'; controller = new AbortController(); pending = true;
      try {
        const activeDetails = Object.fromEntries(steps().map(field => [field, details[field] || '']));
        const result = await request('leads', { consent: true, details: activeDetails, website: $('.bdaa-honey input').value });
        if (run !== generation) return;
        if (!result.saved) throw new Error('تعذر حفظ الطلب.');
        saved = true; status.textContent = en ? `Saved for review. Reference: ${result.reference}. Booking needs team confirmation.` : `تم حفظ طلبك للمراجعة. المرجع: ${result.reference}. الحجز يحتاج تأكيد الفريق.`;
      } catch (error) { if (run === generation) { status.textContent = (error.publicMessage ? error.message : en ? 'The request could not be saved right now.' : 'تعذر حفظ الطلب الآن.') + (en ? ' You can continue on WhatsApp below.' : ' يمكنك إكمال الطلب عبر واتساب أدناه.'); save.disabled = !consent.checked; } }
      finally { if (run === generation) pending = false; }
    });
    const note = document.createElement('p'); note.className = 'bdaa-field-note'; note.textContent = en ? 'Review the details, then choose a WhatsApp number. You press Send in WhatsApp. Saving here is optional; no booking is confirmed.' : 'راجع التفاصيل واختر رقم واتساب. أنت تضغط «إرسال» داخل واتساب. الحفظ هنا اختياري، والطلب لا يعني تأكيد الحجز.';
    const links = document.createElement('div'); links.className = 'bdaa-handoffs'; contactLinks(links, summary());
    const back = document.createElement('button'); back.type = 'button'; back.className = 'bdaa-text-button'; back.textContent = en ? 'Back to chat' : 'رجوع للمحادثة'; back.addEventListener('click', () => { quote = false; quoteBox.hidden = true; quick.hidden = false; $('.bdaa-composer').hidden = false; input.focus({ preventScroll: true }); });
    quoteBox.append(title, list, label, save, status, links, note, back); quoteBox.scrollTop = 0;
  }
  $('.bdaa-clear').addEventListener('click', () => {
    if (!window.confirm('مسح المحادثة وتفاصيلها من هذا الجهاز؟ لا يُلغى أي طلب سبق حفظه لدى الفريق.')) return;
    generation++; controller?.abort(); history = []; details = {}; step = 0; quote = false; saved = false; editing = false; language = 'ar'; busy(false); input.value = ''; log.replaceChildren(); quoteBox.replaceChildren(); quoteBox.hidden = true; $('.bdaa-composer').hidden = false; quick.hidden = false; message(config.greeting); input.focus({ preventScroll: true });
  });
  function offlineReply(text) {
    const en=language==='en',general=en?'Details depend on the project, quantities, date and location. Prepare a brief or speak to the Basmat Daw team for a suitable quote.':'تختلف التفاصيل حسب نوع المشروع والعدد والموعد والمكان. تقدر تجهّز طلب عرض سعر هنا وتكمّله على واتساب ليراجعه الفريق.';
    if(/سعر|أسعار|اسعار|باقة|باقات|price|cost|package|عقار|بورتريه|portrait|hours|ساعات|سياس|تصميم (ال)?إعلانات/i.test(text))return {reply:general,suggestQuote:true,source:'site'};
    if(en)return {reply:'Basmat Daw provides photography, video editing, 2D/3D motion graphics, social media management, paid campaigns and brand support in Kuwait. '+general,suggestQuote:true,source:'site'};
    const map=[['مونتاج','video'],['فيديو','video'],['موشن','motion'],['سوشيال','social'],['حسابات','social'],['تواصل','social'],['حمل','ads'],['تصوير','photography'],['منتج','photography'],['حفل','photography'],['محتوى','video']];
    for(const[word,id]of map)if(text.includes(word)){const item=config.services.find(s=>s.id===id);return {reply:item.title+': '+item.description,suggestQuote:true,source:'site'};}
    return {reply:general,suggestQuote:true,source:'site'};
  }
  message(config.greeting); quickButtons();
  if(!config.endpoint)$('.bdaa-mode').textContent='إجابات من معلومات الموقع • كمّل طلبك على واتساب';
  session().catch(() => { $('.bdaa-mode').textContent = 'الفريق معاك على واتساب'; });
  return { focus() { if (quote) quoteBox.querySelector('input,textarea,button')?.focus({ preventScroll: true }); else input.focus({ preventScroll: true }); } };
}
