/* CorujãoCS Universal · gamificação (coruja, XP, penas, loja, conquistas) */
(function () {
  'use strict';
  var SALT = 'ccu-owl-v1';
  var KEY = 'ccu-game';
  var DAILY_CAP = 40;       // ações que dão XP por dia
  var COOLDOWN = 3000;      // ms entre duas ações premiadas

  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function yesterday() { var d = new Date(); d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  function blank() {
    return { v: 1, name: '', xp: 0, penas: 0, skin: 'classica', owned: ['classica'], ach: {}, streak: 0, lastDay: '',
      day: '', dayCount: 0, last: 0,
      stats: { copias: 0, analises: 0, revisoes: 0, prazos: 0, fechamentos: 0, anotacoes: 0, arvores: 0 } };
  }
  function sign(o) { var c = JSON.parse(JSON.stringify(o)); delete c.sig; return CCU.hash(JSON.stringify(c) + SALT); }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      var o = JSON.parse(raw);
      if (!o || o.v !== 1) return blank();
      if (o.sig !== sign(o)) { Game.tampered = true; return blank(); }
      o.stats = Object.assign(blank().stats, o.stats || {});
      return o;
    } catch (e) { return blank(); }
  }

  // XP necessário por nível: cresce devagar (100, 160, 220...)
  var LEVELS = [0];
  for (var n = 1; n < 50; n++) LEVELS.push(LEVELS[n - 1] + 100 + (n - 1) * 60);

  var SKINS = [
    { k: 'classica', t: 'Clássica', price: 0, lvl: 1, body: '#8b5e3c', belly: '#e9cfa6', eye: '#f5c518' },
    { k: 'mandacaru', t: 'Mandacaru', price: 120, lvl: 1, body: '#2f7d4f', belly: '#b8e2c4', eye: '#ffe066' },
    { k: 'mar', t: 'Mar de Fortim', price: 120, lvl: 1, body: '#1f6fb2', belly: '#a9d6f5', eye: '#ffe8a3' },
    { k: 'caju', t: 'Caju', price: 150, lvl: 2, body: '#d9480f', belly: '#ffd8a8', eye: '#fff3bf' },
    { k: 'jangada', t: 'Jangada', price: 150, lvl: 2, body: '#c2255c', belly: '#fcc2d7', eye: '#fff9db' },
    { k: 'noite', t: 'Noite de plantão', price: 220, lvl: 4, body: '#343a40', belly: '#adb5bd', eye: '#74c0fc' },
    { k: 'uva', t: 'Uva', price: 220, lvl: 4, body: '#6741d9', belly: '#d0bfff', eye: '#ffe066' },
    { k: 'areia', t: 'Duna', price: 300, lvl: 6, body: '#c49a6c', belly: '#fff4e6', eye: '#2b8a3e' },
    { k: 'aurora', t: 'Aurora', price: 600, lvl: 10, body: '#4c6ef5', belly: '#e5dbff', eye: '#fcc419', grad: ['#4c6ef5', '#e64980'] },
    { k: 'ouro', t: 'Ouro', price: 0, lvl: 1, body: '#e8a317', belly: '#fff3bf', eye: '#1b1b1b', grad: ['#f59f00', '#ffd43b'], ach: 'mestre' },
    { k: 'cristal', t: 'Cristal', price: 0, lvl: 1, body: '#66d9e8', belly: '#e3fafc', eye: '#1864ab', grad: ['#3bc9db', '#e3fafc'], ach: 'revisor' }
  ];

  var ACH = [
    { k: 'primeira', ic: '🐣', t: 'Primeira resposta', d: 'Copiou o primeiro modelo', test: function (g) { return g.stats.copias >= 1; }, pen: 20 },
    { k: 'cem', ic: '💬', t: 'Centena', d: '100 modelos copiados', test: function (g) { return g.stats.copias >= 100; }, pen: 100 },
    { k: 'leitora', ic: '🔎', t: 'Olho de coruja', d: '25 conversas analisadas', test: function (g) { return g.stats.analises >= 25; }, pen: 60 },
    { k: 'revisor', ic: '✅', t: 'Pente-fino', d: '50 revisões antes de enviar · libera a coruja Cristal', test: function (g) { return g.stats.revisoes >= 50; }, pen: 0, skin: 'cristal' },
    { k: 'pontual', ic: '⏱️', t: 'Relógio em dia', d: '30 prazos calculados', test: function (g) { return g.stats.prazos >= 30; }, pen: 80 },
    { k: 'fecha', ic: '🎯', t: 'Ponto final', d: '30 fechamentos montados', test: function (g) { return g.stats.fechamentos >= 30; }, pen: 80 },
    { k: 'escriba', ic: '📝', t: 'Caderno em dia', d: '25 anotações geradas', test: function (g) { return g.stats.anotacoes >= 25; }, pen: 80 },
    { k: 'trilha', ic: '🧭', t: 'Bússola', d: '10 árvores de telefone concluídas', test: function (g) { return g.stats.arvores >= 10; }, pen: 60 },
    { k: 'semana', ic: '🔥', t: 'Sete noites', d: '7 dias seguidos usando', test: function (g) { return g.streak >= 7; }, pen: 100 },
    { k: 'nv10', ic: '⭐', t: 'Voo alto', d: 'Chegou ao nível 10', test: function (g) { return level(g) >= 10; }, pen: 120 },
    { k: 'mestre', ic: '👑', t: 'Coruja mestra', d: 'Nível 20 · libera a coruja Ouro', test: function (g) { return level(g) >= 20; }, pen: 0, skin: 'ouro' }
  ];
  var BAD = ['merda', 'porra', 'caralho', 'puta', 'buceta', 'viado', 'fdp', 'bosta', 'cacete', 'arrombad', 'desgraca', 'fuck', 'shit', 'bitch', 'mierda'];

  function level(g) { var l = 1; for (var i = 1; i < LEVELS.length; i++) if (g.xp >= LEVELS[i]) l = i + 1; return Math.min(l, 50); }
  function progress(g) {
    var l = level(g);
    if (l >= 50) return { cur: 1, need: 1, pct: 100 };
    var base = LEVELS[l - 1], next = LEVELS[l];
    return { cur: g.xp - base, need: next - base, pct: Math.round((g.xp - base) / (next - base) * 100) };
  }

  var XP = { copias: [2, 1], analises: [4, 2], revisoes: [4, 2], prazos: [3, 1], fechamentos: [5, 2], anotacoes: [5, 2], arvores: [6, 3] };

  var Game = {
    state: null, SKINS: SKINS, ACH: ACH, LEVELS: LEVELS, tampered: false, onChange: null, toast: null,
    init: function () { this.state = load(); },
    save: function () { this.state.sig = sign(this.state); try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) {} if (this.onChange) this.onChange(); },
    level: function () { return level(this.state); },
    progress: function () { return progress(this.state); },
    skin: function () { var s = this.state.skin; return SKINS.filter(function (x) { return x.k === s; })[0] || SKINS[0]; },
    /** Registra uma ação. Dá XP com limite diário e intervalo mínimo (sem farm). */
    award: function (kind) {
      var g = this.state, now = Date.now(), d = today();
      g.stats[kind] = (g.stats[kind] || 0) + 1;
      if (g.lastDay !== d) { g.streak = g.lastDay === yesterday() ? (g.streak || 0) + 1 : 1; g.lastDay = d; }
      if (g.day !== d) { g.day = d; g.dayCount = 0; }
      var gave = null;
      if (g.dayCount < DAILY_CAP && now - (g.last || 0) >= COOLDOWN) {
        var r = XP[kind] || [1, 1], l0 = level(g);
        g.xp += r[0]; g.penas += r[1]; g.dayCount++; g.last = now;
        gave = { xp: r[0], pen: r[1], up: level(g) > l0 ? level(g) : 0 };
      }
      var newAch = this.checkAch();
      this.save();
      if (this.toast) {
        if (gave && gave.up) this.toast('lvl', gave.up);
        else if (gave && (g.stats[kind] === 1 || g.stats[kind] % 10 === 0)) this.toast('xp', gave);
        newAch.forEach(function (a) { Game.toast('ach', a); });
      }
      return gave;
    },
    checkAch: function () {
      var g = this.state, got = [];
      ACH.forEach(function (a) {
        if (!g.ach[a.k] && a.test(g)) {
          g.ach[a.k] = Date.now();
          if (a.pen) g.penas += a.pen;
          if (a.skin && g.owned.indexOf(a.skin) < 0) g.owned.push(a.skin);
          got.push(a);
        }
      });
      return got;
    },
    buy: function (k) {
      var g = this.state, s = SKINS.filter(function (x) { return x.k === k; })[0];
      if (!s) return { ok: false };
      if (g.owned.indexOf(k) >= 0) { g.skin = k; this.save(); return { ok: true }; }
      if (s.ach) return { ok: false, msg: 'ach' };
      if (level(g) < s.lvl) return { ok: false, msg: 'lvl' };
      if (g.penas < s.price) return { ok: false, msg: 'money' };
      g.penas -= s.price; g.owned.push(k); g.skin = k; this.save();
      return { ok: true };
    },
    setName: function (n) {
      n = String(n || '').trim().slice(0, 18);
      var low = CCU.normQ(n).replace(/ /g, '');
      for (var i = 0; i < BAD.length; i++) if (low.indexOf(BAD[i]) >= 0) return false;
      this.state.name = n; this.save(); return true;
    },
    reset: function () { this.state = blank(); this.save(); },
    /** Desenho da coruja em SVG (original deste projeto). */
    avatar: function (size, skinKey) {
      var s = skinKey ? (SKINS.filter(function (x) { return x.k === skinKey; })[0] || SKINS[0]) : this.skin();
      var id = 'o' + Math.random().toString(36).slice(2, 7);
      var body = s.grad ? 'url(#' + id + ')' : s.body;
      var h = '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true">';
      if (s.grad) h += '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + s.grad[0] + '"/><stop offset="1" stop-color="' + s.grad[1] + '"/></linearGradient></defs>';
      h += '<path d="M26 34 L20 12 L40 26 Z" fill="' + body + '"/><path d="M74 34 L80 12 L60 26 Z" fill="' + body + '"/>';
      h += '<ellipse cx="50" cy="58" rx="31" ry="35" fill="' + body + '"/>';
      h += '<ellipse cx="21" cy="62" rx="7" ry="19" fill="' + body + '" opacity=".8"/><ellipse cx="79" cy="62" rx="7" ry="19" fill="' + body + '" opacity=".8"/>';
      h += '<ellipse cx="50" cy="70" rx="19" ry="21" fill="' + s.belly + '"/>';
      h += '<path d="M40 66 q3 3 6 0 M54 66 q3 3 6 0 M47 76 q3 3 6 0" stroke="' + s.body + '" stroke-width="1.6" fill="none" opacity=".45"/>';
      h += '<circle cx="37" cy="44" r="13" fill="#fff"/><circle cx="63" cy="44" r="13" fill="#fff"/>';
      h += '<circle cx="37" cy="45" r="8" fill="' + s.eye + '"/><circle cx="63" cy="45" r="8" fill="' + s.eye + '"/>';
      h += '<circle cx="38" cy="46" r="4" fill="#1b1b1b"/><circle cx="62" cy="46" r="4" fill="#1b1b1b"/>';
      h += '<circle cx="40" cy="43" r="1.6" fill="#fff"/><circle cx="64" cy="43" r="1.6" fill="#fff"/>';
      h += '<path d="M46 54 L54 54 L50 62 Z" fill="#f08c00"/>';
      h += '<path d="M38 92 l-3 5 M42 92 l0 5 M58 92 l0 5 M62 92 l3 5" stroke="#f08c00" stroke-width="2.4" stroke-linecap="round"/>';
      h += '</svg>';
      return h;
    }
  };
  window.Game = Game;
})();
