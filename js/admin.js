/* Lærer-dashboard: overblik, hvem mangler hvad, svære opgaver, elever og hold.
   Kun synligt for brugere med rollen "admin". Al data hentes via Cloud.call (se cloud.js). */
const Admin = (() => {
  const A = { tab: 'over', team: '', sort: { k: 'name', d: 1 }, ov: [], users: { users: [], teams: [] }, hard: { items: [], lessons: [] }, made: null };
  const TOT = ORDER.length;

  /* ---------- Hjælpere ---------- */
  const doneN = d => ORDER.reduce((n, l) => n + (d && d[l.id] ? 1 : 0), 0);
  const nextOf = d => { const l = ORDER.find(l => !(d && d[l.id])); return l ? `${lab(l.d)} · ${l.name}` : 'Færdig med alt' };
  const lname = id => { if (id === 'rev') return 'Repetition'; const l = ORDER.find(l => l.id === id); return l ? `${lab(l.d)} · ${l.name}` : id };
  const acc = (c, w) => c + w ? Math.round(c / (c + w) * 100) : null;
  const days = ts => ts ? (Date.now() - new Date(ts).getTime()) / 864e5 : Infinity;
  const ago = ts => {
    if (!ts) return 'aldrig';
    const d = new Date(ts), t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.floor((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (diff <= 0) return 'i dag ' + d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
    if (diff === 1) return 'i går';
    if (diff < 7) return `for ${diff} dage siden`;
    return d.toLocaleDateString('da-DK', { day: 'numeric', month: 'short' });
  };
  const arWrap = s => esc(s).replace(/([؀-ۿ](?:[؀-ۿ\s،؟]*[؀-ۿ؟])?)/g, '<span class="ar">$1</span>');
  const meter = (v, max, label) => `<span class="mbar" role="img" aria-label="${esc(label)}" title="${esc(label)}"><i style="width:${max ? Math.min(100, v / max * 100) : 0}%"></i></span>`;
  const WORDS = ['nur', 'sama', 'qamar', 'najm', 'bahr', 'shams', 'ward', 'jabal', 'nahr', 'tamr', 'misk', 'qalam', 'kitab', 'bayt', 'bab', 'sukkar', 'shajar', 'zahra'];
  const genCode = () => { const r = new Uint32Array(2); crypto.getRandomValues(r); return WORDS[r[0] % WORDS.length] + '-' + String(100 + r[1] % 900) };
  const slug = n => n.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/å/g, 'aa').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 32);
  const teamOpts = (sel, none) => (none ? `<option value="">${none}</option>` : '') + A.users.teams.map(t => `<option value="${t.id}"${String(sel) === String(t.id) ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
  const X = '<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  const fail = e => toast(e.message || 'Noget gik galt');

  /* ---------- Data ---------- */
  async function load() {
    const team = A.team ? +A.team : null;
    const [ov, users, hard] = await Promise.all([
      Cloud.call('fusha_admin_overview', { p_team: team }),
      Cloud.call('fusha_admin_users'),
      Cloud.call('fusha_admin_hard', { p_team: team })
    ]);
    A.ov = ov || []; A.users = users || { users: [], teams: [] }; A.hard = hard || { items: [], lessons: [] };
  }
  async function reload(keepMsg) {
    if (!keepMsg) A.made = null;
    try { await load(); render() } catch (e) { fail(e) }
  }

  /* ---------- Åbn ---------- */
  async function open() {
    if (!Cloud.user || Cloud.user.role !== 'admin') return;
    A.tab = 'over'; A.made = null;
    $('front').hidden = true; $('home').hidden = true; $('admin').hidden = false; scrollTo(0, 0);
    $('admin').innerHTML = '<div class="adm"><p class="aload">Henter data …</p></div>';
    try { await load(); render() } catch (e) { $('admin').innerHTML = `<div class="adm"><p class="aerr">${esc(e.message)}</p></div>` }
  }

  /* ---------- Faneblade ---------- */
  const TABS = [['over', 'Overblik'], ['dars', 'Hvem mangler hvad'], ['hard', 'Svære opgaver'], ['users', 'Elever og hold']];
  function render() {
    const body = { over: tabOver, dars: tabDars, hard: tabHard, users: tabUsers }[A.tab]();
    $('admin').innerHTML = `<div class="adm">
      <div class="ahead">
        <div><h1>Lærer-dashboard</h1><p>${A.team ? 'Hold: ' + esc((A.users.teams.find(t => String(t.id) === A.team) || {}).name || '') : 'Alle hold'} · ${A.ov.filter(s => s.active).length} aktive elever</p></div>
        <div class="afilt">
          <label>Hold <select id="aTeam"><option value="">Alle hold</option>${teamOpts(A.team)}</select></label>
          <button class="btn ghost sm" id="aReload">Opdatér</button>
          <button class="btn ghost sm" id="aBack">Til appen</button>
        </div>
      </div>
      <nav class="atabs" role="tablist">${TABS.map(t => `<button role="tab" aria-selected="${A.tab === t[0]}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</nav>
      <div class="abody">${body}</div></div>`;
  }

  /* Overblik */
  function tabOver() {
    const st = A.ov.filter(s => s.active), n = st.length;
    if (!A.ov.length) return `<div class="empty"><b>Ingen elever endnu.</b><br>Opret dem under <button class="lnk" data-tab="users">Elever og hold</button>.</div>`;
    const act = st.filter(s => days(s.last_seen) < 7).length;
    const avg = n ? Math.round(st.reduce((a, s) => a + doneN(s.done), 0) / n / TOT * 100) : 0;
    const c = st.reduce((a, s) => a + s.correct, 0), w = st.reduce((a, s) => a + s.wrong, 0), ac = acc(c, w);
    const wk = st.reduce((a, s) => a + s.week_lessons, 0);
    const kpi = (v, l, sub) => `<div><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const val = {
      name: s => s.name.toLowerCase(), team: s => (s.team || '').toLowerCase(), prog: s => doneN(s.done), xp: s => s.xp,
      streak: s => s.streak, acc: s => acc(s.correct, s.wrong) ?? -1, week: s => s.week_lessons, seen: s => s.last_seen ? new Date(s.last_seen).getTime() : 0
    };
    const { k, d } = A.sort;
    const rows = A.ov.slice().sort((a, b) => (b.active - a.active) || ((val[k](a) > val[k](b) ? 1 : val[k](a) < val[k](b) ? -1 : 0) * d));
    const th = (key, label, cls) => `<th${cls ? ` class="${cls}"` : ''}><button data-sort="${key}" aria-sort="${k === key ? (d > 0 ? 'ascending' : 'descending') : 'none'}">${label}${k === key ? (d > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
    return `<div class="kpis">
        ${kpi(n, 'elever', A.ov.length - n ? `${A.ov.length - n} slået fra` : '')}
        ${kpi(`${act}<small>/${n}</small>`, 'aktive de sidste 7 dage')}
        ${kpi(avg + '%', 'gennemsnitlig fremgang')}
        ${kpi(ac === null ? '–' : ac + '%', 'rigtige svar', c + w ? `${c} rigtige, ${w} forkerte` : 'ingen svar endnu')}
        ${kpi(wk, 'lektioner denne uge')}
      </div>
      <div class="tscroll"><table class="atable">
        <thead><tr>${th('name', 'Elev')}${th('team', 'Hold')}${th('prog', 'Fremgang')}<th>Er nået til</th>${th('xp', 'XP', 'num')}${th('streak', 'Streak', 'num')}${th('acc', 'Rigtige', 'num')}${th('week', 'Uge', 'num')}${th('seen', 'Sidst aktiv')}</tr></thead>
        <tbody>${rows.map(s => {
          const dn = doneN(s.done), a = acc(s.correct, s.wrong), stale = s.active && days(s.last_seen) >= 7;
          return `<tr data-u="${s.id}" class="${s.active ? '' : 'off'}${stale ? ' stale' : ''}" tabindex="0">
            <td><b>${esc(s.name)}</b><small>@${esc(s.username)}${!s.active ? ' · slået fra' : !s.last_seen ? ' · har ikke logget ind' : ''}</small></td>
            <td>${esc(s.team || '–')}</td>
            <td class="prog">${meter(dn, TOT, `${dn} af ${TOT} trin`)}<small>${dn}/${TOT}</small></td>
            <td>${esc(nextOf(s.done))}</td>
            <td class="num">${s.xp}</td><td class="num">${s.streak}</td>
            <td class="num" title="${s.correct} rigtige, ${s.wrong} forkerte">${a === null ? '–' : a + '%'}</td>
            <td class="num" title="${s.week_xp} XP denne uge">${s.week_lessons}</td>
            <td>${stale ? '<span class="dot" aria-hidden="true"></span>' : ''}${esc(ago(s.last_seen))}</td></tr>`;
        }).join('')}</tbody></table></div>
      <p class="anote"><span class="dot" aria-hidden="true"></span> = ikke aktiv i 7 dage eller mere. „Uge" = gennemførte lektioner de sidste 7 dage. Tryk på en elev for detaljer.</p>`;
  }

  /* Hvem mangler hvad */
  function tabDars() {
    const st = A.ov.filter(s => s.active);
    if (!st.length) return '<div class="empty">Ingen aktive elever i det valgte hold.</div>';
    return `<p class="anote">For hver Dars: hvem der er færdige, i gang eller ikke startet endnu.</p>` + DARS.map(d => {
      const ids = d.lessons.map(l => l.id), fin = [], part = [], none = [];
      st.forEach(s => { const k = ids.filter(i => s.done[i]).length; (k === ids.length ? fin : k ? part : none).push([s, k]) });
      const chip = ([s, k], cls) => `<button class="chip ${cls}" data-u="${s.id}" title="${k} af ${ids.length} trin">${esc(s.name)}${cls === 'part' ? ` <small>${k}/${ids.length}</small>` : ''}</button>`;
      return `<div class="drow">
        <div class="dh"><span class="dn" style="--c:${d.col}">${d.x ? 'E' + d.x : d.n}</span><b>${esc(d.title)}</b>
          <span class="dcount">${fin.length} af ${st.length} færdige</span>${meter(fin.length, st.length, `${fin.length} af ${st.length} færdige`)}</div>
        ${fin.length === st.length ? '<p class="allok">Alle er færdige ✓</p>' : `<div class="chips">
          ${fin.length ? `<span class="clab">Færdige</span>${fin.map(x => chip(x, 'fin')).join('')}` : ''}
          ${part.length ? `<span class="clab">I gang</span>${part.map(x => chip(x, 'part')).join('')}` : ''}
          ${none.length ? `<span class="clab">Ikke startet</span>${none.length === st.length ? '<span class="cnone">Ingen er startet endnu</span>' : none.map(x => chip(x, 'none')).join('')}` : ''}
        </div>`}</div>`;
    }).join('');
  }

  /* Svære opgaver */
  function tabHard() {
    const L = (A.hard.lessons || []).filter(l => l.pct > 0), I = A.hard.items || [];
    if (!L.length && !I.length) return '<div class="empty"><b>Ikke nok svar endnu.</b><br>Lektioner vises her, når de er besvaret mindst 5 gange, og opgaver når de er besvaret mindst 3 gange.</div>';
    return `<h2 class="ah2">Lektioner med flest fejl</h2>
      <div class="tscroll"><table class="atable">
        <thead><tr><th>Lektion</th><th>Andel forkerte</th><th class="num">Svar</th><th class="num">Elever</th></tr></thead>
        <tbody>${L.slice(0, 15).map(l => `<tr><td>${esc(lname(l.lesson))}</td><td class="prog">${meter(l.pct, 100, l.pct + '% forkerte')}<small>${l.pct}%</small></td><td class="num">${l.attempts}</td><td class="num">${l.students}</td></tr>`).join('')}</tbody>
      </table></div>
      <h2 class="ah2">Enkelte opgaver</h2>
      <p class="anote">Sorteret efter andelen af forkerte svar. Gode kandidater til at gennemgå i timen.</p>
      <div class="tscroll"><table class="atable">
        <thead><tr><th>Opgave</th><th>Lektion</th><th>Andel forkerte</th><th class="num">Forsøg</th><th class="num">Elever med fejl</th></tr></thead>
        <tbody>${I.map(x => `<tr><td class="lbl">${arWrap(x.label)}</td><td>${esc(lname(x.lesson))}</td><td class="prog">${meter(x.pct, 100, x.pct + '% forkerte')}<small>${x.pct}%</small></td><td class="num">${x.attempts}</td><td class="num">${x.students}</td></tr>`).join('')}</tbody>
      </table></div>`;
  }

  /* Elever og hold */
  function tabUsers() {
    const U = A.users.users, T = A.users.teams, me = Cloud.user.id;
    const made = A.made ? `<div class="codebox" role="status"><b>${esc(A.made.name)} er oprettet.</b> Giv ${A.made.role === 'admin' ? 'læreren' : 'eleven'} disse oplysninger:
        <div class="cred"><span>Brugernavn <b>${esc(A.made.username)}</b></span><span>Kode <b>${esc(A.made.code)}</b></span>
        <button class="btn ghost sm" data-copy="Brugernavn: ${esc(A.made.username)}\nKode: ${esc(A.made.code)}">Kopiér</button></div>
        <small>Første gang ${esc(A.made.name.split(' ')[0])} logger ind, skal der vælges en ny kode.</small></div>` : '';
    return `${made}
      <section class="acard"><h2 class="ah2">Opret bruger</h2>
        <form id="newUser" class="aform" autocomplete="off">
          <label>Navn<input name="name" required placeholder="fx Yusuf Ahmed"></label>
          <label>Brugernavn<input name="username" required pattern="[a-z0-9._\\-]{2,32}" placeholder="fx yusuf.ahmed" autocapitalize="none" spellcheck="false"></label>
          <label>Startkode<span class="inrow"><input name="code" required minlength="6" value="${genCode()}"><button type="button" class="btn ghost sm" id="regen">Ny</button></span></label>
          <label>Hold<select name="team">${teamOpts(A.team, 'Intet hold')}</select></label>
          <label>Rolle<select name="role"><option value="member">Elev</option><option value="admin">Lærer</option></select></label>
          <button class="btn" type="submit">Opret</button>
        </form></section>
      <section class="acard"><h2 class="ah2">Brugere (${U.length})</h2>
        <div class="tscroll"><table class="atable">
          <thead><tr><th>Navn</th><th>Brugernavn</th><th>Hold</th><th>Rolle</th><th>Sidst aktiv</th><th></th></tr></thead>
          <tbody>${U.map(u => `<tr class="${u.active ? '' : 'off'}">
            <td><button class="lnk" data-u="${u.id}">${esc(u.name)}</button>${u.active ? '' : '<small>slået fra</small>'}${u.must_change && u.active ? '<small>venter på egen kode</small>' : ''}</td>
            <td>@${esc(u.username)}</td><td>${esc(u.team || '–')}</td><td>${u.role === 'admin' ? 'Lærer' : 'Elev'}</td><td>${esc(ago(u.last_seen))}</td>
            <td class="acts">${u.id === me ? '<small>dig</small>' : `<button class="btn ghost sm" data-reset="${u.id}">Ny kode</button><button class="btn ghost sm" data-active="${u.id}" data-to="${!u.active}">${u.active ? 'Slå fra' : 'Slå til'}</button>`}</td></tr>`).join('')}</tbody>
        </table></div></section>
      <section class="acard"><h2 class="ah2">Hold</h2>
        ${T.length ? `<ul class="teams">${T.map(t => `<li><b>${esc(t.name)}</b><span>${t.members} elever</span><button class="btn ghost sm" data-rename="${t.id}">Omdøb</button><button class="btn ghost sm" data-delteam="${t.id}">Slet</button></li>`).join('')}</ul>` : '<p class="anote">Ingen hold endnu.</p>'}
        <form id="newTeam" class="aform inline"><label>Nyt hold<input name="name" required placeholder="fx Hold A, søndag"></label><button class="btn" type="submit">Opret hold</button></form>
      </section>`;
  }

  /* ---------- Elevdetaljer (i arket) ---------- */
  async function student(id) {
    $('sheetIn').innerHTML = `<div class="hd"><h2>Henter …</h2><button class="x" data-close aria-label="Luk">${X}</button></div>`;
    $('sheet').classList.add('on'); $('sheet').scrollTop = 0;
    let r; try { r = await Cloud.call('fusha_admin_student', { p_user: id }) } catch (e) { $('sheet').classList.remove('on'); return fail(e) }
    const u = r.user, p = r.progress || { xp: 0, streak: 0, done: {} }, t = r.totals || { correct: 0, wrong: 0 };
    const dn = doneN(p.done), a = acc(t.correct, t.wrong), self = u.id === Cloud.user.id;
    const xp28 = (r.days || []).reduce((s, d) => s + d.xp, 0), days28 = (r.days || []).length;
    $('sheetIn').innerHTML = `<div class="hd"><h2>${esc(u.name)}</h2><button class="x" data-close aria-label="Luk">${X}</button></div>
      <p class="umeta">@${esc(u.username)} · ${u.role === 'admin' ? 'Lærer' : 'Elev'} · ${esc(u.team || 'intet hold')} · ${u.active ? 'aktiv' : '<b>slået fra</b>'} · sidst aktiv ${esc(ago(u.last_seen))}</p>
      <div class="kpis sm">
        <div><b>${dn}<small>/${TOT}</small></b><span>trin</span></div>
        <div><b>${p.xp}</b><span>XP</span></div>
        <div><b>${p.streak}</b><span>streak</span></div>
        <div><b>${a === null ? '–' : a + '%'}</b><span>rigtige</span><small>${t.correct} / ${t.wrong} forkerte</small></div>
        <div><b>${days28}</b><span>dage med øvelse</span><small>sidste 28 dage · ${xp28} XP</small></div>
      </div>
      <p><b>Er nået til:</b> ${esc(nextOf(p.done))}</p>
      <h3 class="ah3">Fremgang pr. Dars</h3>
      <div class="dcells">${DARS.map(d => { const ids = d.lessons.map(l => l.id), k = ids.filter(i => p.done[i]).length, pc = Math.round(k / ids.length * 100);
        return `<span class="dc${pc === 100 ? ' full' : ''}" style="--p:${pc}%" title="${esc(lab(d))}: ${k} af ${ids.length} trin">${d.x ? 'E' + d.x : d.n}</span>` }).join('')}</div>
      <p class="anote">Mørkere felt = flere trin gennemført. Hold musen over et felt for tal.</p>
      ${r.weak.length ? `<h3 class="ah3">Opgaver ${esc(u.name.split(' ')[0])} har svært ved</h3>
        <ul class="weak">${r.weak.map(w => `<li><span class="lbl">${arWrap(w.label)}</span><small>${esc(lname(w.lesson))} · ${w.wrong} forkert af ${w.attempts}</small></li>`).join('')}</ul>` : ''}
      <h3 class="ah3">Seneste lektioner</h3>
      ${r.lessons.length ? `<div class="tscroll"><table class="atable sm"><thead><tr><th>Hvornår</th><th>Lektion</th><th class="num">Rigtige</th><th class="num">Forkerte</th><th class="num">XP</th><th></th></tr></thead>
        <tbody>${r.lessons.map(l => `<tr><td>${esc(ago(l.created_at))}</td><td>${esc(lname(l.lesson_id))}</td><td class="num">${l.correct}</td><td class="num">${l.wrong}</td><td class="num">${l.xp}</td><td>${l.completed ? 'Gennemført' : '<small>Ikke gennemført</small>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="anote">Ingen lektioner endnu.</p>'}
      <h3 class="ah3">Administration</h3>
      <form id="editUser" class="aform" data-u="${u.id}">
        <label>Navn<input name="name" value="${esc(u.name)}" required></label>
        <label>Hold<select name="team">${teamOpts(u.team_id, 'Intet hold')}</select></label>
        <label>Rolle<select name="role"${self ? ' disabled' : ''}><option value="member"${u.role === 'member' ? ' selected' : ''}>Elev</option><option value="admin"${u.role === 'admin' ? ' selected' : ''}>Lærer</option></select></label>
        <button class="btn" type="submit">Gem ændringer</button>
      </form>
      <div id="sCode"></div>
      ${self ? '' : `<div class="dangers">
        <button class="btn ghost sm" data-reset="${u.id}">Giv ny kode</button>
        <button class="btn ghost sm" data-active="${u.id}" data-to="${!u.active}">${u.active ? 'Slå fra' : 'Slå til igen'}</button>
        <button class="btn ghost sm danger" data-del="${u.id}" data-name="${esc(u.name)}">Slet bruger</button>
      </div>`}`;
  }

  /* ---------- Handlinger ---------- */
  async function resetCode(id) {
    const u = A.users.users.find(x => x.id === id) || A.ov.find(x => x.id === id) || { name: 'brugeren' };
    const code = genCode();
    if (!confirm(`Giv ${u.name} en ny kode?\n\nDen gamle kode holder op med at virke, og ${u.name} bliver logget ud på alle enheder.`)) return;
    try {
      await Cloud.call('fusha_admin_reset_code', { p_user: id, p_code: code });
      const box = `<div class="codebox" role="status"><b>Ny kode til ${esc(u.name)}:</b><div class="cred"><span>Brugernavn <b>${esc(u.username || '')}</b></span><span>Kode <b>${esc(code)}</b></span>
        <button class="btn ghost sm" data-copy="Brugernavn: ${esc(u.username || '')}\nKode: ${esc(code)}">Kopiér</button></div><small>Der skal vælges en ny kode ved næste login.</small></div>`;
      if ($('sheet').classList.contains('on') && $('sCode')) $('sCode').innerHTML = box;
      else { A.made = null; await reload(); $('admin').querySelector('.abody').insertAdjacentHTML('afterbegin', box) }
    } catch (e) { fail(e) }
  }
  async function setActive(id, to) {
    const u = A.users.users.find(x => x.id === id) || { name: 'brugeren' };
    if (!to && !confirm(`Slå ${u.name} fra?\n\n${u.name} bliver logget ud og kan ikke logge ind, før du slår brugeren til igen. Fremgangen bevares.`)) return;
    try { await Cloud.call('fusha_admin_update_user', { p_user: id, p_active: to }); toast(to ? `${u.name} er slået til` : `${u.name} er slået fra`); $('sheet').classList.remove('on'); reload() } catch (e) { fail(e) }
  }

  $('admin').addEventListener('click', async e => {
    const b = e.target.closest('button,tr[data-u]'); if (!b) return;
    if (b.dataset.tab) { A.tab = b.dataset.tab; A.made = A.tab === 'users' ? A.made : null; render(); return }
    if (b.dataset.sort) { const k = b.dataset.sort; A.sort = { k, d: A.sort.k === k ? -A.sort.d : (k === 'name' || k === 'team' ? 1 : -1) }; render(); return }
    if (b.id === 'aReload') { reload(); toast('Opdateret'); return }
    if (b.id === 'aBack') { showFront(); return }
    if (b.id === 'regen') { b.closest('form').code.value = genCode(); return }
    if (b.dataset.copy !== undefined) { copy(b.dataset.copy); return }
    if (b.dataset.reset) { resetCode(b.dataset.reset); return }
    if (b.dataset.active) { setActive(b.dataset.active, b.dataset.to === 'true'); return }
    if (b.dataset.rename) {
      const t = A.users.teams.find(x => String(x.id) === b.dataset.rename), n = prompt('Nyt navn til holdet:', t ? t.name : '');
      if (n && n.trim()) { try { await Cloud.call('fusha_admin_save_team', { p_id: +b.dataset.rename, p_name: n.trim() }); reload(true) } catch (err) { fail(err) } }
      return;
    }
    if (b.dataset.delteam) {
      const t = A.users.teams.find(x => String(x.id) === b.dataset.delteam);
      if (confirm(`Slet holdet „${t ? t.name : ''}"?\n\nEleverne beholdes – de står bare uden hold bagefter.`)) {
        try { await Cloud.call('fusha_admin_delete_team', { p_id: +b.dataset.delteam }); if (A.team === b.dataset.delteam) A.team = ''; reload(true) } catch (err) { fail(err) }
      }
      return;
    }
    if (b.dataset.u) { student(b.dataset.u); return }
  });
  $('admin').addEventListener('keydown', e => { const r = e.target.closest('tr[data-u]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); student(r.dataset.u) } });
  $('admin').addEventListener('change', e => { if (e.target.id === 'aTeam') { A.team = e.target.value; reload() } });
  $('admin').addEventListener('input', e => {
    const f = e.target.form; if (!f || f.id !== 'newUser') return;
    if (e.target.name === 'name' && !f.username.dataset.touched) f.username.value = slug(e.target.value);
    if (e.target.name === 'username') f.username.dataset.touched = '1';
  });
  $('admin').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, btn = f.querySelector('[type=submit]');
    if (f.id === 'newUser') {
      const v = { name: f.name.value.trim(), username: f.username.value.trim().toLowerCase(), code: f.code.value.trim(), team: f.team.value, role: f.role.value };
      btn.disabled = true;
      try {
        await Cloud.call('fusha_admin_create_user', { p_username: v.username, p_name: v.name, p_code: v.code, p_team: v.team ? +v.team : null, p_role: v.role });
        A.made = v; await reload(true);
      } catch (err) { fail(err); btn.disabled = false }
    }
    if (f.id === 'newTeam') {
      btn.disabled = true;
      try { await Cloud.call('fusha_admin_save_team', { p_name: f.name.value.trim() }); await reload(true) } catch (err) { fail(err); btn.disabled = false }
    }
  });

  /* Handlinger i elevarket */
  $('sheet').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !$('sheet').querySelector('#editUser,#sCode')) return;
    if (b.dataset.reset) resetCode(b.dataset.reset);
    else if (b.dataset.active) setActive(b.dataset.active, b.dataset.to === 'true');
    else if (b.dataset.copy !== undefined) copy(b.dataset.copy);
    else if (b.dataset.del) {
      const n = b.dataset.name;
      if (prompt(`Slet ${n} for altid? Al fremgang og statistik for ${n} forsvinder og kan ikke gendannes.\n\nOvervej "Slå fra" i stedet.\n\nSkriv SLET for at bekræfte:`) === 'SLET') {
        Cloud.call('fusha_admin_delete_user', { p_user: b.dataset.del }).then(() => { $('sheet').classList.remove('on'); toast(`${n} er slettet`); reload() }).catch(fail);
      }
    }
  });
  $('sheet').addEventListener('submit', async e => {
    if (e.target.id !== 'editUser') return; e.preventDefault();
    const f = e.target, id = f.dataset.u;
    try {
      await Cloud.call('fusha_admin_update_user', { p_user: id, p_name: f.name.value.trim(), p_team: f.team.value ? +f.team.value : null,
        p_clear_team: !f.team.value, p_role: f.role.disabled ? null : f.role.value });
      toast('Gemt'); $('sheet').classList.remove('on'); reload();
    } catch (err) { fail(err) }
  });

  function copy(t) {
    const txt = t.replace(/\\n/g, '\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Kopieret')).catch(() => prompt('Kopiér teksten:', txt));
  }

  return { open, student };
})();
