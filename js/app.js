/* CorujãoCS Universal · interface */
(function () {
  'use strict';
  var E = CCU.esc;

  // ---------- armazenamento local ----------
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var S = {
    lang: lsGet('ccu-lang', 'pt'),
    theme: lsGet('ccu-theme', 'claro'),
    agent: lsGet('ccu-agent', { name: '', gender: '' }),
    favs: new Set(lsGet('ccu-favs', [])),
    usage: lsGet('ccu-usage', {}),
    tab: lsGet('ccu-tab', 'modelos'),
    cat: 'all', canal: 'all', search: '', view: 'all',
    userPacks: lsGet('ccu-packs', []),
    off: new Set(lsGet('ccu-packs-off', [])),
    fech: { historico: null, resolvido: null, prazo: null, perguntou: null, tom: null },
    pz: { id: null, base: null, n: 5, uteis: true, fac: true },
    tree: { id: null, path: ['inicio'] },
    welcomed: lsGet('ccu-welcomed', false)
  };
  var CAT = null;     // catálogo mesclado
  var ANALYZER = null;

  // ---------- i18n ----------
  function t(key) {
    var d = (window.I18N[S.lang] || {})[key];
    if (d == null) d = window.I18N.pt[key];
    if (d == null) d = key;
    var args = Array.prototype.slice.call(arguments, 1);
    return d.replace(/\{(\d)\}/g, function (_, i) { return args[i] != null ? args[i] : ''; });
  }
  function L(v) { return CCU.L(v, S.lang); }

  // ---------- pacotes ----------
  function allPacks() {
    var builtin = (window.CCU_BUILTIN_PACKS || []).map(function (p) { return Object.assign({}, p, { _builtin: true }); });
    var user = S.userPacks.map(function (p) { return Object.assign({}, p, { _builtin: false }); });
    var ids = {};
    user.forEach(function (p) { ids[p.pack] = 1; });
    return builtin.filter(function (p) { return !ids[p.pack]; }).concat(user);
  }
  function rebuild() {
    var packs = allPacks().map(function (p) { return S.off.has(p.pack) ? Object.assign({}, p, { _desativado: true }) : p; });
    CAT = CCU.mergePacks(packs);
    CAT.catMap = {};
    CAT.categorias.forEach(function (c) { CAT.catMap[c.id] = c; });
    CAT.rules = CCU.compileRules(CAT.revisor);
    CAT.items = CAT.modelos.map(function (m) {
      var own = CCU.hasLang(m.texto, S.lang);
      var c = CAT.catMap[m.categoria];
      return {
        id: m.id, categoria: m.categoria || 'outros', categoriaNome: c ? L(c.nome) : t('other'),
        titulo: L(m.titulo) || m.id, texto: L(m.texto), assunto: L(m.assunto), canal: m.canal || 'chat',
        tags: m.tags || [], papel: m.papel || '', _pack: m._pack, fallback: !own
      };
    });
    var own = CAT.items.filter(function (i) { return !i.fallback; });
    var meta = {};
    CAT.categorias.forEach(function (c) { if (c.meta) meta[c.id] = 1; });
    ANALYZER = new CCU.Analyzer({
      lang: S.lang, items: (own.length ? own : CAT.items).filter(function (i) { return i.canal !== 'telefone'; }),
      synonyms: CAT.sinonimos[S.lang] || {}, phrases: CAT.frases.filter(function (f) { return !f.idioma || f.idioma === S.lang; }),
      metaCats: meta
    });
  }

  // ---------- utilidades de UI ----------
  function $(id) { return document.getElementById(id); }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function unb64(s) { return decodeURIComponent(escape(atob(s))); }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function copy(text, btn, kind) {
    var final = CCU.personalize(text, S.agent);
    var done = function (ok) {
      if (!btn) return;
      var o = btn.innerHTML;
      btn.innerHTML = ok ? '✓ ' + t('copied') : t('copy.err');
      btn.classList.add(ok ? 'ok' : 'err');
      setTimeout(function () { btn.innerHTML = o; btn.classList.remove('ok', 'err'); }, 1400);
    };
    var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(final) : Promise.reject();
    p.then(function () { done(true); }, function () { done(fallbackCopy(final)); });
    if (kind) Game.award(kind);
  }
  function toast(html, cls) {
    var el = document.createElement('div');
    el.className = 'toast ' + (cls || '');
    el.innerHTML = html;
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('show'); }, 10);
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 2600);
  }
  Game.toast = function (kind, x) {
    if (kind === 'xp') toast('🦉 ' + t('g.toast.xp', x.xp, x.pen));
    else if (kind === 'lvl') toast('⬆️ <b>' + t('g.toast.lvl', x) + '</b>', 'gold');
    else if (kind === 'ach') toast(x.ic + ' <b>' + t('g.toast.ach', x.t) + '</b>', 'green');
  };
  Game.onChange = function () { var m = $('owl-mini'); if (m) m.innerHTML = miniOwl(); };

  /** Abre o modal de variáveis se o texto tiver [CAMPOS]; senão copia direto. */
  function copyWithVars(text, btn, kind, id) {
    if (id) { S.usage[id] = (S.usage[id] || 0) + 1; lsSet('ccu-usage', S.usage); }
    var vars = CCU.detectVars(text);
    if (!vars.length) { copy(text, btn, kind); return; }
    var bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h3>📝 ' + t('vars.title') + '</h3><p class="muted small">' + t('vars.sub') + '</p>' +
      vars.map(function (v, i) {
        return '<label class="field"><span>' + E(v) + '</span><input id="vf-' + i + '" placeholder="' + E(t('vars.ph', v)) + '"></label>';
      }).join('') +
      '<div class="row gap"><button class="btn ghost" id="vm-x">' + t('cancel') + '</button><button class="btn pri grow" id="vm-ok">📋 ' + t('vars.copy') + '</button></div></div>';
    document.body.appendChild(bg);
    var close = function () { bg.remove(); };
    $('vf-0').focus();
    $('vm-x').onclick = close;
    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    bg.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); if (e.key === 'Enter') $('vm-ok').click(); });
    $('vm-ok').onclick = function () {
      var vals = {};
      vars.forEach(function (v, i) { vals[v] = $('vf-' + i).value; });
      close();
      copy(CCU.fillVars(text, vals), btn, kind);
    };
  }

  /** Destaca [VARIÁVEIS] no texto exibido. */
  function fmtText(s) {
    return E(CCU.personalize(s, S.agent)).replace(/\[([^\]\n]{1,42})\]/g, '<mark class="var">[$1]</mark>');
  }

  // ---------- navegação ----------
  var TABS = [
    { k: 'modelos', ic: '💬', g: 'consultar' }, { k: 'analisar', ic: '🔎', g: 'consultar' }, { k: 'telefone', ic: '📞', g: 'consultar' },
    { k: 'leis', ic: '⚖️', g: 'consultar' },
    { k: 'revisar', ic: '✅', g: 'ferramentas' }, { k: 'prazos', ic: '⏱️', g: 'ferramentas' }, { k: 'fechamento', ic: '🎯', g: 'ferramentas' },
    { k: 'anotacao', ic: '📝', g: 'ferramentas' },
    { k: 'coruja', ic: '🦉', g: 'voce' }, { k: 'pacotes', ic: '📦', g: 'voce' }, { k: 'config', ic: '⚙️', g: 'voce' }
  ];
  function miniOwl() {
    var g = Game.state, pr = Game.progress();
    return '<button class="owl-mini" data-tab="coruja"><span class="owl-av">' + Game.avatar(44) + '</span><span class="owl-txt"><b>' +
      E(g.name || 'Coruja') + '</b><small>' + t('g.level') + ' ' + Game.level() + ' · ' + g.penas + ' 🪶' + (g.streak > 1 ? ' · 🔥' + g.streak : '') +
      '</small><span class="bar"><span style="width:' + pr.pct + '%"></span></span></span></button>';
  }
  function renderNav() {
    var groups = ['consultar', 'ferramentas', 'voce'];
    var h = '<div class="brand"><span class="logo">' + Game.avatar(34, 'classica') + '</span><span><b>CorujãoCS</b><small>Universal</small></span></div>';
    h += '<div id="owl-mini">' + miniOwl() + '</div><nav>';
    groups.forEach(function (g) {
      h += '<div class="nav-g">' + t('grp.' + g) + '</div>';
      TABS.filter(function (x) { return x.g === g; }).forEach(function (x) {
        h += '<button class="nav-i' + (S.tab === x.k ? ' on' : '') + '" data-tab="' + x.k + '"><span>' + x.ic + '</span>' + t('nav.' + x.k) + '</button>';
      });
    });
    h += '</nav><div class="nav-foot"><div class="langs">' + CCU.LANGS.map(function (l) {
      return '<button class="lang' + (S.lang === l ? ' on' : '') + '" data-lang="' + l + '">' + l.toUpperCase() + '</button>';
    }).join('') + '</div><small class="muted">' + t('kbd') + '</small></div>';
    $('side').innerHTML = h;
  }
  function go(tab) {
    S.tab = tab; lsSet('ccu-tab', tab);
    renderNav(); renderMain();
    var m = $('main'); if (m) m.scrollTop = 0;
    document.body.classList.remove('nav-open');
  }

  function head(titleKey, descKey, ic) {
    return '<header class="page-h"><h1>' + (ic ? ic + ' ' : '') + t(titleKey) + '</h1>' + (descKey ? '<p class="muted">' + t(descKey) + '</p>' : '') + '</header>';
  }

  // ---------- Modelos ----------
  function filteredItems() {
    var top = Object.keys(S.usage).sort(function (a, b) { return S.usage[b] - S.usage[a]; }).slice(0, 15);
    var list = CAT.items.filter(function (it) {
      if (S.view === 'favs' && !S.favs.has(it.id)) return false;
      if (S.view === 'top' && top.indexOf(it.id) < 0) return false;
      if (S.cat !== 'all' && it.categoria !== S.cat) return false;
      if (S.canal !== 'all' && it.canal !== S.canal) return false;
      if (!S.search.trim()) return true;
      return CCU.fuzzyMatch(it.titulo + ' ' + it.texto + ' ' + it.categoriaNome + ' ' + it.tags.join(' ') + ' ' + (it.assunto || ''), S.search);
    });
    if (S.view === 'top') list.sort(function (a, b) { return (S.usage[b.id] || 0) - (S.usage[a.id] || 0); });
    return list;
  }
  function card(it, opts) {
    opts = opts || {};
    var c = CAT.catMap[it.categoria];
    var h = '<article class="card">';
    h += '<div class="card-top"><button class="fav' + (S.favs.has(it.id) ? ' on' : '') + '" data-fav="' + E(it.id) + '" title="' + t('favs') + '">' + (S.favs.has(it.id) ? '★' : '☆') + '</button>';
    h += '<span class="tag acc">' + (c && c.icone ? c.icone + ' ' : '') + E(it.categoriaNome) + '</span>';
    if (it.canal !== 'chat') h += '<span class="tag">' + t('channel.' + it.canal) + '</span>';
    if (it.fallback) h += '<span class="tag warn">PT</span>';
    if (opts.score) h += '<span class="tag">' + opts.score + '</span>';
    h += '<span class="tag soft right">' + E(it._pack) + '</span></div>';
    h += '<h3>' + E(it.titulo) + '</h3>';
    if (it.assunto) h += '<div class="subject"><b>' + t('subject') + ':</b> ' + E(it.assunto) + '</div>';
    h += '<p class="txt">' + fmtText(it.texto) + '</p>';
    h += '<button class="btn pri sm" data-copy="' + b64((it.assunto ? t('subject') + ': ' + it.assunto + '\n\n' : '') + it.texto) + '" data-id="' + E(it.id) + '" data-kind="copias">📋 ' + t('copy') + '</button>';
    h += '</article>';
    return h;
  }
  function renderModelos() {
    var cats = CAT.categorias.filter(function (c) { return CAT.items.some(function (i) { return i.categoria === c.id; }); });
    var h = head('nav.modelos', null, '💬');
    h += '<div class="toolbar"><input id="q" class="search" type="search" autocomplete="off" placeholder="' + E(t('search.ph')) + '" value="' + E(S.search) + '">';
    h += '<div class="seg">' + ['all', 'favs', 'top'].map(function (v) {
      return '<button class="' + (S.view === v ? 'on' : '') + '" data-view="' + v + '">' + (v === 'all' ? t('all') : v === 'favs' ? '★ ' + t('favs') : '🔥 ' + t('top')) + '</button>';
    }).join('') + '</div>';
    h += '<div class="seg">' + ['all', 'chat', 'email', 'telefone'].map(function (v) {
      return '<button class="' + (S.canal === v ? 'on' : '') + '" data-canal="' + v + '">' + (v === 'all' ? t('all') : t('channel.' + v)) + '</button>';
    }).join('') + '</div></div>';
    h += '<div class="chips"><button class="chip' + (S.cat === 'all' ? ' on' : '') + '" data-cat="all">' + t('all') + '</button>' + cats.map(function (c) {
      return '<button class="chip' + (S.cat === c.id ? ' on' : '') + '" data-cat="' + E(c.id) + '">' + (c.icone || '') + ' ' + E(L(c.nome)) + '</button>';
    }).join('') + '</div>';
    h += '<div id="list"></div>';
    $('main').innerHTML = h;
    renderList();
    var q = $('q');
    q.addEventListener('input', function () { S.search = q.value; renderList(); });
  }
  function renderList() {
    var f = filteredItems();
    $('list').innerHTML = '<div class="muted small count">' + t('results', f.length) + '</div>' +
      (f.length ? '<div class="grid">' + f.map(function (i) { return card(i); }).join('') + '</div>' : '<div class="empty">🦉<p>' + t('empty') + '</p></div>');
  }

  // ---------- Analisar conversa ----------
  var DEMO = {
    pt: 'Oi, boa tarde. Comprei um tênis faz 12 dias e até agora nada. O rastreio está parado desde segunda e ninguém me responde. Isso é um absurdo, já é a TERCEIRA vez que eu chamo vocês!!',
    es: 'Hola. Compré unas zapatillas hace 12 días y todavía nada. El seguimiento no cambia desde el lunes. Es absurdo, ya es la tercera vez que escribo!!',
    en: 'Hi. I bought sneakers 12 days ago and still nothing. Tracking has not moved since Monday. This is ridiculous, it is the third time I contact you!!'
  };
  function buildSuggestion(topCat) {
    var pick = function (fn) { return CAT.items.filter(function (i) { return !i.fallback && i.canal !== 'telefone'; }).filter(fn)[0] || CAT.items.filter(fn)[0]; };
    var greet = pick(function (i) { return i.papel === 'saudacao'; });
    var best = pick(function (i) { return i.categoria === topCat && !i.papel; }) || pick(function (i) { return i.categoria === topCat; });
    var close = pick(function (i) { return i.papel === 'encerramento'; });
    return [greet, best, close].filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (x) { return x.texto; }).join('\n\n');
  }
  function lawHints(text) {
    var hay = ' ' + CCU.normQ(text) + ' ';
    return CAT.leis.map(function (l) {
      var sc = 0;
      (l.palavras || []).forEach(function (k) { if (hay.indexOf(CCU.normQ(k)) >= 0) sc++; });
      return { l: l, sc: sc };
    }).filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 2);
  }
  function renderAnalisar() {
    var saved = lsGet('ccu-an-text', '');
    var h = head('an.title', 'an.desc', '🔎');
    h += '<div class="panel"><textarea id="an-in" rows="6" placeholder="' + E(t('an.ph')) + '">' + E(saved) + '</textarea>';
    h += '<div class="row gap"><button class="btn pri" id="an-go">🔎 ' + t('an.btn') + '</button><button class="btn ghost" id="an-demo">' + t('an.demo') + '</button><button class="btn ghost" id="an-clr">' + t('an.clear') + '</button></div></div>';
    h += '<div id="an-out"></div>';
    $('main').innerHTML = h;
    $('an-go').onclick = function () { runAnalyze(true); };
    $('an-demo').onclick = function () { $('an-in').value = DEMO[S.lang]; runAnalyze(true); };
    $('an-clr').onclick = function () { $('an-in').value = ''; lsSet('ccu-an-text', ''); $('an-out').innerHTML = ''; };
    $('an-in').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) runAnalyze(true); });
    if (saved) runAnalyze(false);
  }
  function runAnalyze(award) {
    var txt = $('an-in').value.trim();
    lsSet('ccu-an-text', txt);
    if (!txt) return;
    var r = ANALYZER.analyze(txt);
    var mood = CCU.moodSignals(txt, S.lang);
    var h = '';
    if (mood.upset) {
      h += '<div class="alert warn">😤 <b>' + t('an.mood') + '</b><div class="small muted">' + t('an.mood.words') + ': ' + E(mood.words.concat(mood.caps ? ['CAPS×' + mood.caps] : []).concat(mood.bangs ? ['!!×' + mood.bangs] : []).join(', ')) + '</div></div>';
    }
    if (!r.matches.length) {
      h += '<div class="empty">🦉<p>' + t('an.none') + '</p></div>';
    } else {
      var c = CAT.catMap[r.topCategory];
      h += '<div class="theme-pill">' + t('an.theme') + ': <b>' + (c ? (c.icone || '') + ' ' + E(L(c.nome)) : E(r.topCategory)) + '</b></div>';
      var sug = buildSuggestion(r.topCategory);
      if (mood.upset) {
        var emp = CAT.items.filter(function (i) { return i.categoria === 'empatia' && !i.fallback; })[0];
        if (emp) sug = sug.replace(/\n\n/, '\n\n' + emp.texto + '\n\n');
      }
      h += '<div class="panel suggestion"><div class="lbl">✨ ' + t('an.suggestion') + '</div><p class="txt">' + fmtText(sug) + '</p>' +
        '<button class="btn pri sm" data-copy="' + b64(sug) + '" data-kind="copias">📋 ' + t('copy') + '</button></div>';
      var laws = lawHints(txt);
      if (laws.length) {
        h += '<div class="lbl">⚖️ ' + t('an.laws') + '</div><div class="law-hints">' + laws.map(function (x) {
          return '<button class="chip" data-law="' + E(x.l.id) + '">' + E(x.l.artigo) + ' · ' + E(L(x.l.titulo)) + '</button>';
        }).join('') + '</div>';
      }
      h += '<div class="lbl">' + t('an.matches') + '</div><div class="grid">' + r.matches.map(function (m) { return card(m.item); }).join('') + '</div>';
    }
    $('an-out').innerHTML = h;
    if (award) Game.award('analises');
  }

  // ---------- Revisar ----------
  function renderRevisar() {
    var saved = lsGet('ccu-rv-text', '');
    var h = head('rv.title', 'rv.desc', '✅');
    h += '<div class="panel"><textarea id="rv-in" rows="7" placeholder="' + E(t('rv.ph')) + '">' + E(saved) + '</textarea>';
    h += '<div class="row gap"><button class="btn pri" id="rv-go">✅ ' + t('rv.btn') + '</button><span class="muted small" id="rv-cnt"></span></div></div><div id="rv-out"></div>';
    $('main').innerHTML = h;
    var inp = $('rv-in');
    var cnt = function () { $('rv-cnt').textContent = t('rv.chars', inp.value.length); };
    inp.addEventListener('input', function () { lsSet('ccu-rv-text', inp.value); cnt(); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) runReview(true); });
    $('rv-go').onclick = function () { runReview(true); };
    cnt();
    if (saved) runReview(false);
  }
  function runReview(award) {
    var txt = $('rv-in').value.trim();
    if (!txt) return;
    var r = CCU.review(txt, CAT.rules, S.lang);
    var ic = { critico: '🔴', alto: '🟠', medio: '🔵', baixo: '🟢' };
    var cls = r.nota >= 85 ? 'good' : r.nota >= 60 ? 'mid' : 'bad';
    var h = '<div class="score ' + cls + '"><span class="n">' + r.nota + '</span><span>' + t('rv.score') + '<br><small>' + (r.issues.length ? t('rv.found', r.issues.length) : t('rv.ok')) + '</small></span></div>';
    r.issues.forEach(function (x) {
      var title, desc, sug = '';
      if (x.key) { title = t(x.key); desc = t(x.key + '.d', x.extra) + (x.key === 'rv.vars' || x.key === 'rv.caps' ? ' <code>' + E(x.extra) + '</code>' : ''); }
      else { title = E(L(x.rule.rotulo)); desc = E(L(x.rule.descricao)); sug = L(x.rule.sugestao); }
      h += '<div class="issue lv-' + x.nivel + '"><div class="issue-h"><span>' + ic[x.nivel] + '</span><b>' + title + '</b><span class="tag">' + t('tp.' + x.tipo) + '</span><span class="tag lv">' + t('lv.' + x.nivel) + '</span></div>' +
        (x.trecho ? '<div class="small"><mark>' + E(x.trecho) + '</mark></div>' : '') +
        '<div class="muted small">' + desc + '</div>' + (sug ? '<div class="sug"><b>' + t('rv.suggest') + ':</b> ' + E(sug) + '</div>' : '') + '</div>';
    });
    $('rv-out').innerHTML = h;
    if (award) Game.award('revisoes');
  }

  // ---------- Prazos ----------
  function fmtDate(d) {
    var loc = S.lang === 'pt' ? 'pt-BR' : S.lang === 'es' ? 'es' : 'en-US';
    try { return d.toLocaleDateString(loc, { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return CCU.iso(d); }
  }
  function fmtShort(d) {
    var loc = S.lang === 'pt' ? 'pt-BR' : S.lang === 'es' ? 'es' : 'en-US';
    return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  function renderPrazos() {
    var list = CAT.prazos;
    if (!S.pz.id || (S.pz.id !== 'custom' && !list.some(function (p) { return p.id === S.pz.id; }))) S.pz.id = list.length ? list[0].id : 'custom';
    var M = list.filter(function (p) { return p.id === S.pz.id; })[0];
    var base = S.pz.base ? new Date(S.pz.base + 'T12:00:00') : new Date();
    var n = M ? M.dias : S.pz.n, uteis = M ? M.tipo !== 'corridos' : S.pz.uteis;
    var res = CCU.addBusinessDays(base, n, uteis, S.pz.fac);
    var faixa = n + ' ' + (uteis ? t('pz.uteis') : t('pz.corridos'));
    var frase = M && M.frase ? L(M.frase) : t('pz.customPhrase');
    frase = frase.replace('{0}', faixa).replace('{1}', fmtShort(res.data)).replace('{DATA}', fmtShort(res.data)).replace('{PRAZO}', faixa);
    var h = head('pz.title', 'pz.desc', '⏱️');
    h += '<div class="cols"><div class="panel"><div class="lbl">' + t('pz.method') + '</div><div class="mlist">';
    h += list.map(function (p) {
      return '<button class="mbtn' + (S.pz.id === p.id ? ' on' : '') + '" data-pz="' + E(p.id) + '"><span class="mi">' + (p.icone || '⏱️') + '</span><span><b>' + E(L(p.titulo)) + '</b><small>' + p.dias + ' ' + (p.tipo === 'corridos' ? t('pz.corridos') : t('pz.uteis')) + '</small></span></button>';
    }).join('');
    h += '<button class="mbtn' + (S.pz.id === 'custom' ? ' on' : '') + '" data-pz="custom"><span class="mi">🔢</span><span><b>' + t('pz.custom') + '</b><small>…</small></span></button></div></div>';
    h += '<div class="panel"><div class="row gap wrap"><label class="field"><span>' + t('pz.base') + '</span><input type="date" id="pz-base" value="' + CCU.iso(base) + '"></label>';
    if (!M) h += '<label class="field"><span>' + t('pz.days') + '</span><input type="number" id="pz-n" min="1" max="365" value="' + S.pz.n + '"></label>' +
      '<label class="field"><span>&nbsp;</span><select id="pz-t"><option value="u"' + (S.pz.uteis ? ' selected' : '') + '>' + t('pz.uteis') + '</option><option value="c"' + (!S.pz.uteis ? ' selected' : '') + '>' + t('pz.corridos') + '</option></select></label>';
    h += '</div><label class="check"><input type="checkbox" id="pz-fac"' + (S.pz.fac ? ' checked' : '') + '> ' + t('pz.fac') + '</label>';
    h += '<div class="result"><div class="muted small">' + t('pz.limit') + '</div><div class="big">' + E(fmtDate(res.data)) + '</div><div class="muted small">' + E(faixa) + ' · ' + E(fmtShort(base)) + ' → ' + E(fmtShort(res.data)) +
      (res.feriados.length ? ' · ' + t('pz.skip') + ': ' + res.feriados.map(function (f) { return E(f.nome) + ' (' + f.data.slice(8) + '/' + f.data.slice(5, 7) + ')'; }).join(', ') : '') + '</div>' +
      (M && M.nota ? '<div class="note">ℹ️ ' + E(L(M.nota)) + '</div>' : '') + '</div>';
    h += '<div class="lbl">' + t('pz.phrase') + '</div><p class="txt boxed">' + fmtText(frase) + '</p><button class="btn pri sm" data-copy="' + b64(frase) + '" data-kind="prazos">📋 ' + t('pz.copy') + '</button></div></div>';
    $('main').innerHTML = h;
    $('pz-base').onchange = function () { S.pz.base = this.value; renderPrazos(); };
    $('pz-fac').onchange = function () { S.pz.fac = this.checked; renderPrazos(); };
    if ($('pz-n')) { $('pz-n').onchange = function () { S.pz.n = Math.max(1, parseInt(this.value, 10) || 1); renderPrazos(); }; $('pz-t').onchange = function () { S.pz.uteis = this.value === 'u'; renderPrazos(); }; }
  }

  // ---------- Fechamento ----------
  function fechText() {
    var s = S.fech, out = [];
    if (s.resolvido === null || s.tom === null) return '';
    if (s.historico === true) out.push(t('fc.t.recontato'));
    if (s.perguntou === false) out.push(t('fc.t.perguntar'));
    if (s.resolvido) {
      if (s.prazo === false) out.push(t('fc.t.prazo'));
      out.push(s.tom === 'grave' ? t('fc.t.okGrave') : t('fc.t.okLeve'));
    } else {
      out.push(t('fc.t.pend'));
      out.push(s.tom === 'grave' ? t('fc.t.pendGrave') : t('fc.t.pendLeve'));
    }
    return out.join('\n\n');
  }
  function renderFechamento() {
    var q = function (k, opts) {
      return '<div class="q"><div>' + t('fc.q.' + k) + '</div><div class="seg">' + opts.map(function (o) {
        return '<button class="' + (S.fech[k] === o[0] ? 'on' : '') + '" data-fech="' + k + '" data-v="' + JSON.stringify(o[0]).replace(/"/g, '&quot;') + '">' + o[1] + '</button>';
      }).join('') + '</div></div>';
    };
    var yn = [[true, t('yes')], [false, t('no')]];
    var h = head('fc.title', 'fc.desc', '🎯') + '<div class="cols"><div class="panel">' +
      q('historico', yn) + q('resolvido', yn) + q('prazo', yn) + q('perguntou', yn) + q('tom', [['ok', t('fc.tom.ok')], ['grave', t('fc.tom.grave')]]) +
      '<button class="btn ghost sm" id="fc-reset">↺ ' + t('fc.reset') + '</button></div>';
    var txt = fechText();
    h += '<div class="panel"><div class="lbl">' + t('fc.result') + '</div>' + (txt ? '<p class="txt boxed">' + fmtText(txt) + '</p><button class="btn pri sm" data-copy="' + b64(txt) + '" data-kind="fechamentos">📋 ' + t('copy') + '</button>' : '<p class="muted">' + t('fc.pending') + '</p>') + '</div></div>';
    $('main').innerHTML = h;
    $('fc-reset').onclick = function () { S.fech = { historico: null, resolvido: null, prazo: null, perguntou: null, tom: null }; renderFechamento(); };
  }

  // ---------- Anotação ----------
  var AN_FIELDS = ['motivo', 'feito', 'prazo', 'prox'];
  function renderAnotacao() {
    var d = lsGet('ccu-anot', { canal: 'chat', status: 'res', sent: 'neu' });
    var sel = function (id, opts) {
      return '<select id="an2-' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (d[id] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
    };
    var h = head('an2.title', 'an2.desc', '📝') + '<div class="cols"><div class="panel">';
    h += '<div class="row gap wrap"><label class="field"><span>' + t('an2.canal') + '</span>' + sel('canal', [['chat', t('channel.chat')], ['email', t('channel.email')], ['telefone', t('channel.telefone')]]) + '</label>';
    h += '<label class="field"><span>' + t('an2.status') + '</span>' + sel('status', [['res', t('an2.st.res')], ['pend', t('an2.st.pend')], ['esc', t('an2.st.esc')]]) + '</label>';
    h += '<label class="field"><span>' + t('an2.sent') + '</span>' + sel('sent', [['ok', t('an2.sent.ok')], ['neu', t('an2.sent.neu')], ['ins', t('an2.sent.ins')]]) + '</label></div>';
    AN_FIELDS.forEach(function (f) {
      h += '<label class="field"><span>' + t('an2.' + f) + '</span><textarea rows="2" id="an2-' + f + '">' + E(d[f] || '') + '</textarea></label>';
    });
    h += '<button class="btn ghost sm" id="an2-clr">' + t('an2.clear') + '</button></div><div class="panel"><div class="lbl">' + t('an2.out') + '</div><pre class="txt boxed" id="an2-out"></pre><button class="btn pri sm" id="an2-copy">📋 ' + t('an2.copy') + '</button></div></div>';
    $('main').innerHTML = h;
    var upd = function () {
      var v = {};
      ['canal', 'status', 'sent'].concat(AN_FIELDS).forEach(function (k) { v[k] = $('an2-' + k).value; });
      lsSet('ccu-anot', v);
      var now = new Date();
      var stamp = CCU.iso(now) + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      var lines = ['[' + stamp + '] ' + t('channel.' + v.canal).toUpperCase() + ' · ' + t('an2.st.' + v.status).toUpperCase() + ' · ' + t('an2.sent') + ': ' + t('an2.sent.' + v.sent)];
      AN_FIELDS.forEach(function (k) { if (v[k].trim()) lines.push(t('an2.' + k) + ': ' + v[k].trim().replace(/\s+/g, ' ')); });
      if (S.agent.name) lines.push('— ' + S.agent.name);
      $('an2-out').textContent = lines.join('\n');
    };
    ['canal', 'status', 'sent'].concat(AN_FIELDS).forEach(function (k) { $('an2-' + k).addEventListener('input', upd); $('an2-' + k).addEventListener('change', upd); });
    $('an2-clr').onclick = function () { lsSet('ccu-anot', { canal: 'chat', status: 'res', sent: 'neu' }); renderAnotacao(); };
    $('an2-copy').onclick = function () { copy($('an2-out').textContent, this, 'anotacoes'); };
    upd();
  }

  // ---------- Telefone ----------
  function renderTelefone() {
    var h = head('tel.title', 'tel.desc', '📞');
    var trees = CAT.arvores;
    h += '<div class="lbl">' + t('tel.trees') + '</div>';
    if (!trees.length) h += '<p class="muted">' + t('tel.notrees') + '</p>';
    else {
      h += '<div class="chips">' + trees.map(function (a) {
        return '<button class="chip' + (S.tree.id === a.id ? ' on' : '') + '" data-tree="' + E(a.id) + '">' + (a.icone || '🧭') + ' ' + E(L(a.titulo)) + '</button>';
      }).join('') + '</div>';
      var A = trees.filter(function (a) { return a.id === S.tree.id; })[0];
      if (A) {
        var nodeId = S.tree.path[S.tree.path.length - 1];
        var N = A.nos[nodeId] || A.nos.inicio;
        h += '<div class="panel tree"><div class="crumbs muted small">' + E(L(A.descricao)) + '</div>';
        if (N.opcoes && N.opcoes.length) {
          h += '<h3>' + E(L(N.pergunta)) + '</h3><div class="opts">' + N.opcoes.map(function (o) {
            return '<button class="btn opt" data-next="' + E(o.proximo) + '">' + E(L(o.rotulo)) + '</button>';
          }).join('') + '</div>';
        } else {
          h += '<h3>✅ ' + E(L(N.titulo)) + '</h3>';
          if (N.passos) h += '<div class="lbl">' + t('tel.steps') + '</div><ol>' + N.passos.map(function (p) { return '<li>' + E(L(p)) + '</li>'; }).join('') + '</ol>';
          if (N.script) {
            var sc = L(N.script);
            h += '<div class="lbl">🗣️ ' + t('tel.say') + '</div><p class="txt boxed">' + fmtText(sc) + '</p><button class="btn pri sm" data-copy="' + b64(sc) + '" data-kind="copias">📋 ' + t('copy') + '</button>';
          }
        }
        h += '<div class="row gap" style="margin-top:14px">' + (S.tree.path.length > 1 ? '<button class="btn ghost sm" id="tr-back">← ' + t('tel.back') + '</button>' : '') + '<button class="btn ghost sm" id="tr-reset">↺ ' + t('tel.restart') + '</button></div></div>';
      }
    }
    var scripts = CAT.items.filter(function (i) { return i.canal === 'telefone'; });
    if (scripts.length) h += '<div class="lbl">' + t('tel.scripts') + '</div><div class="grid">' + scripts.map(function (i) { return card(i); }).join('') + '</div>';
    $('main').innerHTML = h;
    if ($('tr-back')) $('tr-back').onclick = function () { S.tree.path.pop(); renderTelefone(); };
    if ($('tr-reset')) $('tr-reset').onclick = function () { S.tree.path = ['inicio']; renderTelefone(); };
  }

  // ---------- Leis ----------
  function renderLeis(focus) {
    var h = head('lei.title', 'lei.desc', '⚖️');
    if (!CAT.leis.length) { $('main').innerHTML = h + '<p class="muted">' + t('lei.none') + '</p>'; return; }
    h += '<div class="toolbar"><input id="lq" class="search" type="search" placeholder="' + E(t('lei.ph')) + '"></div><div id="leis"></div>';
    $('main').innerHTML = h;
    var draw = function () {
      var q = $('lq').value;
      var f = CAT.leis.filter(function (l) { return !q.trim() || CCU.fuzzyMatch(l.artigo + ' ' + L(l.titulo) + ' ' + L(l.resumo) + ' ' + l.texto + ' ' + (l.palavras || []).join(' '), q); });
      $('leis').innerHTML = f.map(function (l) {
        return '<article class="card law' + (focus === l.id ? ' focus' : '') + '" id="law-' + E(l.id) + '"><div class="card-top"><span class="tag acc">' + E(l.artigo) + '</span><span class="tag soft right">' + E(l.lei) + '</span></div>' +
          '<h3>' + E(L(l.titulo)) + '</h3><div class="lbl">💡 ' + t('lei.plain') + '</div><p>' + E(L(l.resumo)) + '</p>' +
          '<details' + (focus === l.id ? ' open' : '') + '><summary>' + t('lei.official') + '</summary><pre class="law-text">' + E(l.texto) + '</pre><div class="small muted">' + t('lei.source') + ': <a href="' + E(l.fonte) + '" target="_blank" rel="noopener">' + E(l.fonte) + '</a></div></details></article>';
      }).join('') || '<div class="empty">🦉<p>' + t('empty') + '</p></div>';
    };
    $('lq').addEventListener('input', draw);
    draw();
    if (focus) { var el = $('law-' + focus); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  // ---------- Pacotes ----------
  function counts(p) {
    return t('pk.counts', (p.modelos || []).length, (p.revisor || []).length, (p.prazos || []).length, (p.arvores || []).length, (p.leis || []).length);
  }
  var PACK_TEMPLATE = {
    pack: 'minha-empresa', versao: '1.0.0', titulo: 'Minha Empresa', descricao: 'Conteúdo de atendimento da minha empresa', autor: 'Equipe de CX',
    categorias: [{ id: 'minha-cat', nome: { pt: 'Minha categoria', es: 'Mi categoría', en: 'My category' }, icone: '⭐' }],
    modelos: [{ id: 'me-001', categoria: 'minha-cat', canal: 'chat', titulo: { pt: 'Título do modelo' }, texto: { pt: '[Nome], aqui vai o texto. Use [VARIÁVEIS] entre colchetes para o atendente preencher.' }, tags: ['palavra-chave'] }],
    frases: [{ categoria: 'minha-cat', gatilhos: ['frase que o cliente costuma dizer'] }],
    sinonimos: { pt: { 'palavra': 'raiz' } },
    revisor: [{ id: 'me-r1', tipo: 'tom', nivel: 'medio', padrao: '\\bexpress[aã]o proibida\\b', flags: 'i', rotulo: { pt: 'Nome da regra' }, descricao: { pt: 'Por que evitar.' }, sugestao: { pt: 'Como dizer melhor.' } }],
    prazos: [{ id: 'me-p1', icone: '📦', titulo: { pt: 'Prazo de exemplo' }, dias: 5, tipo: 'uteis', frase: { pt: '[Nome], isso leva {0}, ou seja, até {1}.' }, nota: { pt: 'De onde vem esse prazo.' } }],
    arvores: [{ id: 'me-a1', titulo: { pt: 'Árvore de exemplo' }, icone: '🧭', descricao: { pt: 'Quando usar.' }, nos: {
      inicio: { pergunta: { pt: 'Pergunta inicial?' }, opcoes: [{ rotulo: { pt: 'Sim' }, proximo: 'fim' }] },
      fim: { titulo: { pt: 'Ação' }, passos: [{ pt: 'Passo 1' }], script: { pt: 'O que falar.' } } } }],
    leis: [], remover: []
  };
  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function renderPacotes() {
    var packs = allPacks();
    var h = head('pk.title', 'pk.desc', '📦') + '<div class="cols"><div class="panel"><div class="lbl">' + t('pk.installed') + ' (' + packs.length + ')</div>';
    h += packs.map(function (p) {
      var off = S.off.has(p.pack);
      return '<div class="pk' + (off ? ' off' : '') + '"><div class="grow"><b>' + E(L(p.titulo) || p.pack) + '</b> <span class="tag acc">' + E(p.pack) + (p.versao ? ' v' + E(p.versao) : '') + '</span> <span class="tag">' + (p._builtin ? t('pk.builtin') : t('pk.user')) + '</span>' + (off ? ' <span class="tag warn">' + t('pk.off') + '</span>' : '') +
        '<div class="small muted">' + E(L(p.descricao) || '') + '</div><div class="small muted">' + counts(p) + (p.autor ? ' · ' + E(p.autor) : '') + '</div></div>' +
        '<div class="col gap-s"><button class="btn ghost xs" data-pkt="' + E(p.pack) + '">' + (off ? t('pk.enable') : t('pk.disable')) + '</button>' +
        '<button class="btn ghost xs" data-pkx="' + E(p.pack) + '">' + t('pk.export') + '</button>' +
        (!p._builtin ? '<button class="btn ghost xs danger" data-pkr="' + E(p.pack) + '">' + t('pk.remove') + '</button>' : '') + '</div></div>';
    }).join('');
    h += '</div><div class="panel"><div class="lbl">' + t('pk.import') + '</div><textarea id="pk-in" class="mono" rows="10" placeholder="' + E(t('pk.ph')) + '"></textarea>' +
      '<div class="row gap wrap"><button class="btn pri" id="pk-go">📦 ' + t('pk.apply') + '</button><label class="btn ghost">📂 ' + t('pk.file') + '<input type="file" id="pk-file" accept=".json,application/json" hidden></label>' +
      '<button class="btn ghost" id="pk-tpl">⬇️ ' + t('pk.example') + '</button></div><div id="pk-msg"></div></div></div>';
    $('main').innerHTML = h;
    var ta = $('pk-in');
    var install = function () {
      var msg = $('pk-msg');
      var obj;
      try { obj = JSON.parse(ta.value); } catch (e) { msg.innerHTML = '<div class="alert bad">' + t('pk.err') + '<br>JSON: ' + E(e.message) + '</div>'; return; }
      var v = CCU.validatePack(obj);
      if (v.erros.length) { msg.innerHTML = '<div class="alert bad">' + t('pk.err') + '<ul>' + v.erros.map(function (x) { return '<li>' + E(x) + '</li>'; }).join('') + '</ul></div>'; return; }
      obj._instalado = Date.now();
      S.userPacks = S.userPacks.filter(function (p) { return p.pack !== obj.pack; }).concat([obj]);
      lsSet('ccu-packs', S.userPacks);
      rebuild();
      renderPacotes();
      $('pk-msg').innerHTML = '<div class="alert good">✓ ' + t('pk.ok', E(L(obj.titulo) || obj.pack), (obj.modelos || []).length, (obj.revisor || []).length, (obj.prazos || []).length, (obj.arvores || []).length, (obj.leis || []).length) + '</div>' +
        (v.avisos.length ? '<div class="alert warn">' + t('pk.warn') + ':<ul>' + v.avisos.map(function (x) { return '<li>' + E(x) + '</li>'; }).join('') + '</ul></div>' : '');
    };
    var readFile = function (f) { if (!f) return; var rd = new FileReader(); rd.onload = function () { ta.value = rd.result; install(); }; rd.readAsText(f); };
    $('pk-go').onclick = install;
    $('pk-file').onchange = function () { readFile(this.files[0]); };
    ta.addEventListener('dragover', function (e) { e.preventDefault(); });
    ta.addEventListener('drop', function (e) { e.preventDefault(); readFile(e.dataTransfer.files[0]); });
    $('pk-tpl').onclick = function () { download('pacote-modelo.json', JSON.stringify(PACK_TEMPLATE, null, 2)); };
  }

  // ---------- Coruja ----------
  function renderCoruja() {
    var g = Game.state, pr = Game.progress();
    var h = head('g.title', 'g.desc', '🦉');
    h += '<div class="cols"><div class="panel owl-card"><div class="owl-big">' + Game.avatar(150) + '</div><div class="grow">' +
      '<label class="field"><span>' + t('g.name') + '</span><span class="row gap"><input id="g-name" maxlength="18" value="' + E(g.name) + '"><button class="btn ghost sm" id="g-save">' + t('g.save') + '</button></span></label>' +
      '<div class="big">' + t('g.level') + ' ' + Game.level() + '</div><div class="bar lg"><span style="width:' + pr.pct + '%"></span></div><div class="muted small">' + pr.cur + ' / ' + pr.need + ' XP · ' + g.penas + ' 🪶 ' + t('g.penas') + (g.streak ? ' · 🔥 ' + g.streak + ' ' + t('g.streak') : '') + '</div></div></div>';
    h += '<div class="panel"><div class="lbl">' + t('g.stats') + '</div><div class="stats">' + Object.keys(g.stats).map(function (k) {
      return '<div class="stat"><b>' + g.stats[k] + '</b><small>' + t('st.' + k) + '</small></div>';
    }).join('') + '</div></div></div>';
    h += '<div class="lbl">' + t('g.shop') + '</div><div class="shop">' + Game.SKINS.map(function (s) {
      var own = g.owned.indexOf(s.k) >= 0, use = g.skin === s.k;
      var btn = use ? '<span class="tag acc">' + t('g.inuse') + '</span>' : own ? '<button class="btn ghost xs" data-skin="' + s.k + '">' + t('g.use') + '</button>' :
        s.ach ? '<span class="tag">🏆 ' + E((Game.ACH.filter(function (a) { return a.k === s.ach; })[0] || {}).t || '') + '</span>' :
          '<button class="btn pri xs" data-skin="' + s.k + '"' + (Game.level() < s.lvl ? ' disabled' : '') + '>' + (Game.level() < s.lvl ? t('g.lvlreq', s.lvl) : t('g.buy') + ' · ' + s.price + ' 🪶') + '</button>';
      return '<div class="skin' + (use ? ' on' : '') + '">' + Game.avatar(70, s.k) + '<b>' + E(s.t) + '</b>' + btn + '</div>';
    }).join('') + '</div>';
    h += '<div class="lbl">' + t('g.ach') + '</div><div class="achs">' + Game.ACH.map(function (a) {
      var got = !!g.ach[a.k];
      return '<div class="ach' + (got ? ' got' : '') + '"><span class="ic">' + a.ic + '</span><span><b>' + E(a.t) + '</b><small>' + E(a.d) + (a.pen ? ' · +' + a.pen + ' 🪶' : '') + '</small></span></div>';
    }).join('') + '</div><p><button class="btn ghost xs danger" id="g-reset">' + t('g.reset') + '</button></p>';
    $('main').innerHTML = h;
    $('g-save').onclick = function () { if (Game.setName($('g-name').value)) { toast('🦉 ' + t('cf.saved')); renderCoruja(); } else toast(t('g.badname'), 'red'); };
    $('g-reset').onclick = function () { if (confirm(t('g.reset.c'))) { Game.reset(); renderCoruja(); } };
  }

  // ---------- Ajustes ----------
  var THEMES = { claro: '☀️ Claro', escuro: '🌙 Escuro', sertao: '🌵 Sertão', oceano: '🌊 Oceano', contraste: '◐ Alto contraste' };
  function renderConfig() {
    var h = head('cf.title', null, '⚙️') + '<div class="cols"><div class="panel">';
    h += '<label class="field"><span>' + t('cf.name') + '</span><input id="cf-name" maxlength="40" value="' + E(S.agent.name) + '"></label>';
    h += '<div class="field"><span>' + t('cf.gender') + '</span><div class="seg">' + [['M', t('cf.g.m')], ['F', t('cf.g.f')], ['', t('cf.g.n')]].map(function (o) {
      return '<button class="' + (S.agent.gender === o[0] ? 'on' : '') + '" data-gender="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div></div>';
    h += '<div class="field"><span>' + t('cf.lang') + '</span><div class="seg">' + [['pt', 'Português'], ['es', 'Español'], ['en', 'English']].map(function (o) {
      return '<button class="' + (S.lang === o[0] ? 'on' : '') + '" data-lang="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div></div>';
    h += '<div class="field"><span>' + t('cf.theme') + '</span><div class="themes">' + Object.keys(THEMES).map(function (k) {
      return '<button class="theme-b th-' + k + (S.theme === k ? ' on' : '') + '" data-theme="' + k + '">' + THEMES[k] + '</button>';
    }).join('') + '</div></div></div>';
    h += '<div class="panel"><div class="lbl">' + t('cf.data') + '</div><p class="muted small">' + t('cf.data.d') + '</p><div class="row gap wrap">' +
      '<button class="btn ghost" id="cf-exp">⬇️ ' + t('cf.export') + '</button><label class="btn ghost">⬆️ ' + t('cf.importb') + '<input type="file" id="cf-imp" accept=".json" hidden></label>' +
      '<button class="btn ghost danger" id="cf-wipe">🗑️ ' + t('cf.wipe') + '</button></div></div></div>';
    $('main').innerHTML = h;
    $('cf-name').addEventListener('change', function () { S.agent.name = this.value.trim(); lsSet('ccu-agent', S.agent); toast('✓ ' + t('cf.saved')); });
    $('cf-exp').onclick = function () {
      var dump = {};
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf('ccu-') === 0) dump[k] = localStorage.getItem(k); }
      download('corujaocs-backup-' + CCU.iso(new Date()) + '.json', JSON.stringify(dump, null, 2));
    };
    $('cf-imp').onchange = function () {
      var f = this.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try { var o = JSON.parse(rd.result); Object.keys(o).forEach(function (k) { if (k.indexOf('ccu-') === 0) localStorage.setItem(k, o[k]); }); location.reload(); }
        catch (e) { toast('JSON: ' + E(e.message), 'red'); }
      };
      rd.readAsText(f);
    };
    $('cf-wipe').onclick = function () {
      if (!confirm(t('cf.wipe.c'))) return;
      Object.keys(localStorage).filter(function (k) { return k.indexOf('ccu-') === 0; }).forEach(function (k) { localStorage.removeItem(k); });
      location.reload();
    };
  }

  // ---------- boas-vindas ----------
  function welcome() {
    var bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal center"><div class="owl-big">' + Game.avatar(110) + '</div><h2>' + t('wl.title') + '</h2><p class="muted">' + t('wl.sub') + '</p>' +
      '<div class="seg center">' + [['pt', 'Português'], ['es', 'Español'], ['en', 'English']].map(function (o) { return '<button class="' + (S.lang === o[0] ? 'on' : '') + '" data-wl="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<label class="field"><span>' + t('wl.name') + '</span><input id="wl-name" maxlength="40" value="' + E(S.agent.name) + '"></label>' +
      '<div class="row gap"><button class="btn ghost" id="wl-skip">' + t('wl.skip') + '</button><button class="btn pri grow" id="wl-go">' + t('wl.go') + ' →</button></div></div>';
    document.body.appendChild(bg);
    bg.querySelectorAll('[data-wl]').forEach(function (b) {
      b.onclick = function () { var n = $('wl-name').value; setLang(b.dataset.wl); bg.remove(); S.agent.name = n; welcome(); };
    });
    var done = function (save) {
      if (save) { S.agent.name = $('wl-name').value.trim(); lsSet('ccu-agent', S.agent); }
      S.welcomed = true; lsSet('ccu-welcomed', true); bg.remove(); renderMain();
    };
    $('wl-go').onclick = function () { done(true); };
    $('wl-skip').onclick = function () { done(false); };
  }

  function setLang(l) {
    if (CCU.LANGS.indexOf(l) < 0) return;
    S.lang = l; lsSet('ccu-lang', l);
    document.documentElement.lang = l === 'pt' ? 'pt-BR' : l;
    S.cat = 'all';
    rebuild(); renderNav(); renderMain();
  }
  function setTheme(k) { S.theme = k; lsSet('ccu-theme', k); document.documentElement.dataset.theme = k; }

  function renderMain() {
    var r = { modelos: renderModelos, analisar: renderAnalisar, revisar: renderRevisar, prazos: renderPrazos, fechamento: renderFechamento,
      anotacao: renderAnotacao, telefone: renderTelefone, leis: renderLeis, pacotes: renderPacotes, coruja: renderCoruja, config: renderConfig };
    (r[S.tab] || renderModelos)();
  }

  // ---------- eventos (delegação) ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button, [data-tab]');
    if (!b) return;
    var d = b.dataset;
    if (d.tab) return go(d.tab);
    if (d.lang) return setLang(d.lang);
    if (d.copy) return copyWithVars(unb64(d.copy), b, d.kind, d.id);
    if (d.fav) { S.favs.has(d.fav) ? S.favs.delete(d.fav) : S.favs.add(d.fav); lsSet('ccu-favs', Array.from(S.favs)); b.classList.toggle('on'); b.textContent = S.favs.has(d.fav) ? '★' : '☆'; return; }
    if (d.view) { S.view = d.view; return renderModelos(); }
    if (d.canal) { S.canal = d.canal; return renderModelos(); }
    if (d.cat) { S.cat = d.cat; return renderModelos(); }
    if (d.pz) { S.pz.id = d.pz; return renderPrazos(); }
    if (d.fech) { S.fech[d.fech] = JSON.parse(d.v); return renderFechamento(); }
    if (d.tree) { S.tree = { id: d.tree, path: ['inicio'] }; return renderTelefone(); }
    if (d.next) {
      S.tree.path.push(d.next);
      var A = CAT.arvores.filter(function (a) { return a.id === S.tree.id; })[0];
      if (A && A.nos[d.next] && !(A.nos[d.next].opcoes || []).length) Game.award('arvores');
      return renderTelefone();
    }
    if (d.law) { S.tab = 'leis'; renderNav(); return renderLeis(d.law); }
    if (d.pkt) { S.off.has(d.pkt) ? S.off.delete(d.pkt) : S.off.add(d.pkt); lsSet('ccu-packs-off', Array.from(S.off)); rebuild(); return renderPacotes(); }
    if (d.pkx) { var p = allPacks().filter(function (x) { return x.pack === d.pkx; })[0]; if (p) { var c = Object.assign({}, p); delete c._builtin; delete c._instalado; download(p.pack + '.json', JSON.stringify(c, null, 2)); } return; }
    if (d.pkr) { if (confirm(t('pk.confirm', d.pkr))) { S.userPacks = S.userPacks.filter(function (x) { return x.pack !== d.pkr; }); lsSet('ccu-packs', S.userPacks); rebuild(); renderPacotes(); } return; }
    if (d.skin) { var r = Game.buy(d.skin); if (!r.ok && r.msg === 'money') toast(t('g.nomoney'), 'red'); renderCoruja(); return; }
    if (d.gender != null && b.closest('.seg')) { S.agent.gender = d.gender; lsSet('ccu-agent', S.agent); return renderConfig(); }
    if (d.theme) { setTheme(d.theme); return renderConfig(); }
    if (b.id === 'menu') document.body.classList.toggle('nav-open');
  });
  document.addEventListener('keydown', function (e) {
    var typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
    if (e.key === '/' && !typing) { e.preventDefault(); if (S.tab !== 'modelos') go('modelos'); $('q').focus(); }
    if (e.altKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); var tb = TABS[parseInt(e.key, 10) - 1]; if (tb) go(tb.k); }
  });

  // ---------- início ----------
  function boot() {
    Game.init();
    // parâmetros de URL (úteis para demo e prints): #aba&lang=en&theme=escuro&demo=1
    var hp = {};
    location.hash.replace(/^#/, '').split('&').forEach(function (kv, i) {
      var p = kv.split('=');
      if (i === 0 && p.length === 1 && p[0]) hp.tab = p[0]; else if (p[0]) hp[p[0]] = decodeURIComponent(p[1] || '1');
    });
    if (hp.lang && CCU.LANGS.indexOf(hp.lang) >= 0) { S.lang = hp.lang; }
    if (hp.theme && THEMES[hp.theme]) S.theme = hp.theme;
    if (hp.tab) S.tab = hp.tab;
    if (hp.demo) { S.welcomed = true; }
    document.documentElement.lang = S.lang === 'pt' ? 'pt-BR' : S.lang;
    document.documentElement.dataset.theme = S.theme;
    rebuild();
    renderNav();
    renderMain();
    if (hp.demo) demo(hp);
    if (Game.tampered) toast(t('g.tamper'), 'red');
    if (!S.welcomed) welcome();
  }
  /** Preenche telas com exemplos (usado nos prints do README). */
  function demo(hp) {
    if (!S.agent.name) S.agent.name = hp.nome || 'Ana';
    if (S.tab === 'analisar') { $('an-in').value = DEMO[S.lang]; runAnalyze(false); }
    if (S.tab === 'revisar') {
      var ex = { pt: 'Prezado cliente, infelizmente não é possível. Vou estar verificando com o setor responsável e você tem que aguardar, com certeza chega em breve!! Seu protocolo é [PROTOCOLO].',
        es: 'Estimado cliente, lamentablemente no es posible. Usted tiene que esperar, seguro llega pronto!! Su número es [PROTOCOLO].',
        en: 'Dear customer, unfortunately that is not possible. You have to wait, it will definitely arrive soon!! Your ticket is [TICKET].' };
      $('rv-in').value = ex[S.lang]; $('rv-in').dispatchEvent(new Event('input')); runReview(false);
    }
    if (S.tab === 'fechamento') { S.fech = { historico: true, resolvido: true, prazo: false, perguntou: false, tom: 'grave' }; renderFechamento(); }
    if (S.tab === 'telefone' && CAT.arvores.length) { S.tree = { id: CAT.arvores[0].id, path: ['inicio'] }; renderTelefone(); }
    if (S.tab === 'modelos' && hp.q) { S.search = hp.q; renderModelos(); }
    if (S.tab === 'prazos' && hp.pz) { S.pz.id = hp.pz; if (hp.base) S.pz.base = hp.base; renderPrazos(); }
    if (S.tab === 'anotacao') {
      $('an2-motivo').value = 'Pedido atrasado, rastreio parado há 5 dias';
      $('an2-feito').value = 'Abri investigação com a transportadora e informei o prazo de resposta';
      $('an2-prazo').value = 'Retorno até 05/12 (3 dias úteis)';
      $('an2-prox').value = 'Se não houver atualização até 05/12, reenviar o pedido sem custo';
      $('an2-status').value = 'pend'; $('an2-sent').value = 'ins';
      $('an2-motivo').dispatchEvent(new Event('input'));
    }
    if (S.tab === 'coruja') { var g = Game.state; if (!g.xp) { g.xp = 1460; g.penas = 380; g.name = 'Sabiá'; g.streak = 6; g.owned.push('mar', 'caju'); g.skin = 'mar'; g.stats = { copias: 214, analises: 41, revisoes: 33, prazos: 27, fechamentos: 30, anotacoes: 19, arvores: 8 }; Game.checkAch(); Game.save(); renderNav(); renderCoruja(); } }
  }
  window.addEventListener('hashchange', function () { location.reload(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
