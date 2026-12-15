/* Login, konti og synkronisering med Supabase (se supabase/schema.sql).
   Er js/config.js ikke udfyldt, er Cloud.on = false, og appen kører lokalt som før.
   Bruger hjælpere fra app.js ($, esc, toast, P, KEY, save, showFront) – de kaldes først efter indlæsning. */
const Cloud = (() => {
  const CFG = window.FUSHA_CONFIG || {};
  const url = (CFG.supabaseUrl || '').replace(/\/+$/, ''), key = CFG.supabaseAnonKey || '';
  const LS = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } },
               set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} },
               del: k => { try { localStorage.removeItem(k) } catch (e) {} } };
  const C = { on: !!(url && key), user: null, token: LS.get('fusha-token') };
  let saveT = null, busy = false, lastCode = '';

  /* ---------- API ---------- */
  async function rpc(fn, args) {
    const h = { 'Content-Type': 'application/json', apikey: key };
    if (key.startsWith('eyJ')) h.Authorization = 'Bearer ' + key;   // gammel "anon"-nøgle er en JWT
    let r;
    try { r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: h, body: JSON.stringify(args || {}) }) }
    catch (e) { const err = new Error('Ingen forbindelse til serveren'); err.offline = true; throw err }
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null } catch (e) {}
    if (!r.ok) {
      const err = new Error((j && (j.message || j.hint)) || ('Serverfejl ' + r.status));
      err.code = j && j.code; err.auth = err.code === '28000';
      if (err.auth && fn !== 'fusha_me') expired();
      throw err;
    }
    return j;
  }
  C.rpc = rpc;
  C.call = (fn, args) => rpc(fn, Object.assign({ p_token: C.token }, args || {}));

  /* ---------- Fremgang ---------- */
  const blank = () => ({ done: {}, xp: 0, streak: 0, last: '', miss: [] });
  function merge(a, b) {               // fletter b ind i a (a vinder ved lige)
    if (!b) return a;
    a.done = Object.assign({}, b.done || {}, a.done || {});
    a.xp = Math.max(a.xp || 0, b.xp || 0);
    if ((b.last || '') > (a.last || '')) { a.last = b.last; a.streak = b.streak || 0 }
    const m = (a.miss || []).slice(); (b.miss || []).forEach(x => { if (!m.includes(x)) m.push(x) });
    a.miss = m.slice(-60);
    return a;
  }
  C.queue = () => { if (!C.on || !C.user) return; clearTimeout(saveT); saveT = setTimeout(push, 1200) };
  async function push() {
    if (!C.user || busy) return; busy = true;
    try {
      const srv = await C.call('fusha_save_progress', { p_state: P });
      const before = Object.keys(P.done).length; merge(P, srv);
      try { localStorage.setItem(KEY, JSON.stringify(P)) } catch (e) {}
      if (Object.keys(P.done).length !== before) refresh();
      LS.del(dirtyKey());
    } catch (e) { LS.set(dirtyKey(), '1') }
    finally { busy = false }
  }
  const dirtyKey = () => 'fusha-dirty:' + (C.user && C.user.id);
  const outKey = () => 'fusha-outbox:' + (C.user && C.user.id);

  /* Gemmer en lektion (med de enkelte svar) – lægges i kø, hvis der ikke er net */
  C.lesson = (info, answers) => {
    if (!C.on || !C.user) return;
    const box = JSON.parse(LS.get(outKey()) || '[]');
    box.push({ l: Object.assign({ at: new Date().toISOString() }, info), a: answers || [] });
    LS.set(outKey(), JSON.stringify(box.slice(-50)));
    flush();
  };
  async function flush() {
    if (!C.user) return;
    let box = JSON.parse(LS.get(outKey()) || '[]');
    while (box.length) {
      try { await C.call('fusha_record_lesson', { p_lesson: box[0].l, p_answers: box[0].a }) } catch (e) { return }
      box = JSON.parse(LS.get(outKey()) || '[]'); box.shift(); LS.set(outKey(), JSON.stringify(box));
    }
  }
  addEventListener('online', () => { if (C.user) { flush(); if (LS.get(dirtyKey())) push() } });

  function refresh() { if (!$('front').hidden) front(); else if (!$('home').hidden) home() }

  /* ---------- Opstart og login ---------- */
  C.boot = async (startLocal) => {
    if (!C.on) { startLocal(); return }
    document.body.classList.add('cloud');
    if (!C.token) { showLogin(); return }
    try { await enter(await rpc('fusha_me', { p_token: C.token })) }
    catch (e) {
      const cached = JSON.parse(LS.get('fusha-user') || 'null');
      if (e.offline && cached) { await enter(cached, true); toast('Ingen forbindelse – din fremgang gemmes, når du er online igen') }
      else { forget(); showLogin(e.auth ? 'Du er blevet logget ud. Log ind igen.' : e.message) }
    }
  };

  async function enter(u, offline) {
    C.user = u; LS.set('fusha-user', JSON.stringify(u)); userBtn();
    if (u.must_change && !offline) { showChange(true); return }
    hideAuth();
    KEY = 'fusha-v1:' + u.id; P = blank(); load();
    // Fremgang fra før login på denne enhed?
    const anon = JSON.parse(LS.get('fusha-v1') || 'null'), n = anon ? Object.keys(anon.done || {}).length : 0;
    if (n && confirm(`Der ligger fremgang på denne enhed fra før login (${n} trin). Vil du føje den til ${u.name}s konto?\n\nTryk Annuller, hvis det ikke er din.`)) {
      merge(P, anon); LS.del('fusha-v1');
    }
    if (!offline) {
      try { merge(P, await C.call('fusha_get_progress')) } catch (e) {}
    }
    try { localStorage.setItem(KEY, JSON.stringify(P)) } catch (e) {}
    showFront();
    if (!offline) { push(); flush() }
  }

  function forget() { $('admin').hidden = true; $('admin').innerHTML = ''; C.token = null; C.user = null; LS.del('fusha-token'); LS.del('fusha-user'); userBtn() }
  function expired() {
    if (!C.user) return;
    forget(); KEY = 'fusha-v1'; P = blank();
    if (typeof S !== 'undefined' && S) quit();
    showLogin('Du er blevet logget ud. Log ind igen.');
  }
  C.logout = async () => {
    $('sheet').classList.remove('on');
    clearTimeout(saveT); await push().catch(() => {});
    try { await rpc('fusha_logout', { p_token: C.token }) } catch (e) {}
    forget(); KEY = 'fusha-v1'; P = blank(); showLogin();
  };

  /* ---------- Skærme ---------- */
  const logo = '<div class="alogo"><span class="ar">فُصْحَى</span><span>Arabisk bog 1</span></div>';
  function showAuth(html) {
    const a = $('auth'); a.innerHTML = `<div class="abox">${logo}${html}</div>`; a.hidden = false;
    document.body.classList.add('authing'); const f = a.querySelector('input'); if (f) setTimeout(() => f.focus(), 30);
  }
  function hideAuth() { $('auth').hidden = true; $('auth').innerHTML = ''; document.body.classList.remove('authing') }
  const errBox = (m) => `<p class="aerr" role="alert"${m ? '' : ' hidden'}>${m ? esc(m) : ''}</p>`;
  const setErr = (m) => { const e = $('auth').querySelector('.aerr'); e.textContent = m; e.hidden = !m };
  const busyBtn = (b, on, txt) => { b.disabled = on; if (txt) b.textContent = txt };

  function showLogin(msg) {
    showAuth(`<h1>Log ind</h1><p class="asub">Brug det brugernavn og den kode, du har fået af din lærer.</p>
      <form id="aform" novalidate>
        <label>Brugernavn<input name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label>Kode<input name="c" type="password" autocomplete="current-password" required></label>
        ${errBox(msg)}
        <button class="btn" type="submit">Log ind</button>
      </form>
      <p class="ahelp">Har du glemt din kode? Spørg din lærer – læreren kan give dig en ny.</p>`);
    $('aform').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target, b = f.querySelector('button');
      const u = f.u.value.trim(), c = f.c.value;
      if (!u || !c) { setErr('Skriv både brugernavn og kode'); return }
      busyBtn(b, true, 'Logger ind …'); setErr('');
      try {
        const r = await rpc('fusha_login', { p_username: u, p_code: c });
        if (!r.ok) { setErr(r.error); busyBtn(b, false, 'Log ind'); f.c.select(); return }
        C.token = r.token; LS.set('fusha-token', r.token); lastCode = c;
        await enter(r.user);
      } catch (err) { setErr(err.message); busyBtn(b, false, 'Log ind') }
    });
  }

  function showChange(forced) {
    const html = `<h1>${forced ? 'Vælg din egen kode' : 'Skift kode'}</h1>
      <p class="asub">${forced ? `Velkommen, ${esc(C.user.name)}! Du er logget ind med en midlertidig kode. Vælg nu din egen kode, som kun du kender.` : 'Vælg en ny kode på mindst 6 tegn.'}</p>
      <form id="aform" novalidate>
        <label${forced && lastCode ? ' hidden' : ''}>Nuværende kode<input name="o" type="password" autocomplete="current-password" value="${forced ? esc(lastCode) : ''}"></label>
        <label>Ny kode<input name="n" type="password" autocomplete="new-password" minlength="6"></label>
        <label>Gentag ny kode<input name="r" type="password" autocomplete="new-password" minlength="6"></label>
        ${errBox('')}
        <button class="btn" type="submit">Gem kode</button>
        ${forced ? '<button class="lnk" type="button" id="aout">Log ud</button>' : '<button class="lnk" type="button" id="acancel">Annuller</button>'}
      </form>`;
    showAuth(html);
    const f = $('aform');
    if (forced && lastCode) f.n.focus();
    f.addEventListener('submit', async e => {
      e.preventDefault(); const b = f.querySelector('.btn');
      if (f.n.value.length < 6) { setErr('Den nye kode skal være mindst 6 tegn'); return }
      if (f.n.value !== f.r.value) { setErr('De to nye koder er ikke ens'); return }
      busyBtn(b, true, 'Gemmer …');
      try {
        const u = await C.call('fusha_change_code', { p_old: f.o.value, p_new: f.n.value });
        lastCode = '';
        if (forced) { await enter(u); toast('Din nye kode er gemt') }
        else { C.user = u; LS.set('fusha-user', JSON.stringify(u)); hideAuth(); toast('Din nye kode er gemt') }
      } catch (err) { setErr(err.message); busyBtn(b, false, 'Gem kode') }
    });
    const out = $('aout'); if (out) out.addEventListener('click', C.logout);
    const cancel = $('acancel'); if (cancel) cancel.addEventListener('click', hideAuth);
  }
  C.changeCode = () => { $('sheet').classList.remove('on'); showChange(false) };

  /* ---------- Brugerknap og menu ---------- */
  function userBtn() {
    const b = $('userBtn'); if (!b) return;
    if (!C.user) { b.hidden = true; return }
    b.hidden = false;
    b.textContent = C.user.name.split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase();
    b.title = C.user.name; b.setAttribute('aria-label', 'Min konto: ' + C.user.name);
  }
  C.menu = () => {
    const u = C.user; if (!u) return;
    $('sheetIn').innerHTML = `<div class="hd"><h2>${esc(u.name)}</h2><button class="x" data-close aria-label="Luk"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>
      <p class="umeta">@${esc(u.username)} · ${u.role === 'admin' ? 'Lærer' : 'Elev'}${u.team ? ' · ' + esc(u.team) : ''}</p>
      <div class="umenu">
        ${u.role === 'admin' ? '<button class="btn" id="mAdmin">Lærer-dashboard</button>' : ''}
        <button class="btn ghost" id="mCode">Skift kode</button>
        <button class="btn ghost" id="mOut">Log ud</button>
      </div>`;
    $('sheet').classList.add('on');
    $('mCode').onclick = C.changeCode; $('mOut').onclick = C.logout;
    const a = $('mAdmin'); if (a) a.onclick = () => { $('sheet').classList.remove('on'); Admin.open() };
  };
  return C;
})();
