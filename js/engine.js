/*
 * CorujãoCS Universal · motor
 * Funções puras, sem DOM. Rodam no navegador e no Node (testes).
 * Licença MIT.
 */
(function (root) {
  'use strict';

  var LANGS = ['pt', 'es', 'en'];

  // ---------- texto ----------
  function stripAccents(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function normQ(s) {
    return stripAccents(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /** Lê um campo que pode ser texto simples ou {pt, es, en}. */
  function L(v, lang) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    return v[lang] || v.pt || v.en || v.es || '';
  }
  function hasLang(v, lang) {
    return v != null && (typeof v === 'string' ? lang === 'pt' : !!v[lang]);
  }

  // ---------- busca tolerante a erros ----------
  /** Distância de Levenshtein. */
  function lev(a, b) {
    if (!a) return (b || '').length;
    if (!b) return a.length;
    var m = a.length, n = b.length, prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j], cur[j - 1], prev[j - 1]);
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  /**
   * true se a busca "bate" com o texto, tolerando erros de digitação:
   * palavras de 4-6 letras aceitam 1 erro, 7+ aceitam 2.
   * Precisa acertar pelo menos 60% das palavras da busca.
   */
  function fuzzyMatch(haystack, needle) {
    var h = normQ(haystack), n = normQ(needle);
    if (!n) return true;
    if (h.indexOf(n) >= 0) return true;
    var words = n.split(' ').filter(function (w) { return w.length >= 3; });
    if (!words.length) return false;
    var hw = h.split(' ');
    var hits = 0;
    words.forEach(function (w) {
      if (h.indexOf(w) >= 0) { hits++; return; }
      var tol = w.length >= 7 ? 2 : w.length >= 4 ? 1 : 0;
      if (!tol) return;
      for (var i = 0; i < hw.length; i++) {
        var x = hw[i];
        if (Math.abs(x.length - w.length) > tol + 3) continue;
        // compara com a palavra inteira e com o prefixo do mesmo tamanho
        if (lev(w, x) <= tol || lev(w, x.substr(0, w.length)) <= tol) { hits++; return; }
      }
    });
    return hits >= Math.max(1, Math.ceil(words.length * 0.6));
  }

  // ---------- tokenização / stem ----------
  var STOP = {
    pt: 'a o as os de da do das dos em no na nos nas um uma uns umas para por com sem sob sobre entre ate apos e ou mas que se nao sim foi ser estar esta estao sao tem ter ha seu sua seus suas meu minha meus minhas este isso esse essa aqui ali la como quando onde porque pois entao tambem muito mais menos ja ainda so apenas bem oi ola voce voces pra pro vou tudo eu ele ela nos me te lhe dia boa bom tarde noite obrigado obrigada favor gostaria queria preciso',
    es: 'el la los las de del en un una unos unas para por con sin sobre entre hasta y o pero que si no fue ser estar esta estan son tiene tener hay su sus mi mis este esto ese esa aqui alli como cuando donde porque pues entonces tambien muy mas menos ya todavia solo bien hola usted ustedes yo me te le buenos buenas dias tardes noches gracias favor quisiera necesito',
    en: 'the a an of to in on at for by with without about between and or but that if not no yes was is are be been has have had there his her its my mine this that these those here how when where why because so then also very more less already still only just well hi hello you your i me we they it he she good morning afternoon evening thanks thank please would like need want'
  };
  var STOPSETS = {};
  LANGS.forEach(function (l) { STOPSETS[l] = new Set(STOP[l].split(' ')); });

  function lightStem(w, lang) {
    var rules = lang === 'en'
      ? [['ings', 6], ['ing', 5], ['ied', 5], ['ies', 5], ['ed', 4], ['es', 4], ['s', 3]]
      : lang === 'es'
        ? [['mente', 7], ['aciones', 8], ['acion', 6], ['ados', 6], ['adas', 6], ['ado', 5], ['ada', 5], ['idos', 6], ['idas', 6], ['ido', 5], ['ida', 5], ['ando', 6], ['iendo', 7], ['es', 4], ['s', 4]]
        : [['mente', 7], ['issimo', 7], ['issima', 7], ['acoes', 7], ['acao', 6], ['ados', 6], ['adas', 6], ['ado', 5], ['ada', 5], ['idos', 6], ['idas', 6], ['ido', 5], ['ida', 5], ['ndo', 6], ['res', 5], ['es', 4], ['s', 4]];
    for (var i = 0; i < rules.length; i++) {
      var suf = rules[i][0], min = rules[i][1];
      if (w.length > min && w.slice(-suf.length) === suf) return w.slice(0, -suf.length);
    }
    return w;
  }

  /**
   * Analisador: índice TF-IDF montado sobre os modelos instalados.
   * Tudo local, sem API.
   */
  function Analyzer(opts) {
    this.lang = opts.lang || 'pt';
    this.items = opts.items || [];            // [{id, categoria, titulo, texto, tags, papel}]
    this.synonyms = opts.synonyms || {};      // {palavra: raiz}
    this.phrases = opts.phrases || [];        // [{categoria, gatilhos:[...]}]
    this.metaCats = opts.metaCats || {};      // categorias que não "ganham" como tema
    this.stop = STOPSETS[this.lang] || STOPSETS.pt;
    this._tok = {};
    this.vocab = null;
    this._buildDF();
  }
  Analyzer.prototype.stem = function (w, useVocab) {
    var syn = this.synonyms;
    if (syn[w]) return syn[w];
    if (useVocab && this.vocab && w.length >= 4) {
      var best = null, bestD = 3, maxD = w.length >= 8 ? 2 : 1;
      for (var i = 0; i < this.vocab.length; i++) {
        var v = this.vocab[i];
        if (Math.abs(v.length - w.length) > 2) continue;
        var d = lev(w, v);
        if (d <= maxD && d < bestD) { bestD = d; best = v; }
      }
      if (best && best !== w) return syn[best] || lightStem(best, this.lang);
    }
    return lightStem(w, this.lang);
  };
  Analyzer.prototype.tokenize = function (s, useVocab) {
    var self = this;
    return stripAccents(s).toLowerCase().split(/[^a-z0-9]+/)
      .filter(function (w) { return w.length >= 3 && !self.stop.has(w); })
      .map(function (w) { return self.stem(w, useVocab); });
  };
  Analyzer.prototype.itemTokens = function (it) {
    if (this._tok[it.id]) return this._tok[it.id];
    var head = it.categoriaNome + ' ' + it.titulo + ' ' + (it.tags || []).join(' ');
    var o = { head: new Set(this.tokenize(head)), body: new Set(this.tokenize(it.texto)) };
    this._tok[it.id] = o;
    return o;
  };
  Analyzer.prototype._buildDF = function () {
    var self = this, df = {}, vocab = new Set();
    this.items.forEach(function (it) {
      var t = self.itemTokens(it), seen = {};
      t.head.forEach(function (w) { vocab.add(w); });
      [t.head, t.body].forEach(function (s) {
        s.forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } });
      });
    });
    this.df = df;
    this.N = this.items.length;
    this.vocab = Array.from(vocab);
  };
  Analyzer.prototype.idf = function (w) {
    return Math.log((this.N + 1) / ((this.df[w] || 0) + 1)) + 1;
  };
  Analyzer.prototype.phraseBoost = function (raw) {
    var hay = normQ(raw), out = {};
    this.phrases.forEach(function (p) {
      for (var i = 0; i < (p.gatilhos || []).length; i++) {
        if (hay.indexOf(normQ(p.gatilhos[i])) >= 0) { out[p.categoria] = (out[p.categoria] || 0) + 8; break; }
      }
    });
    return out;
  };
  Analyzer.prototype.score = function (q, it, boost) {
    var t = this.itemTokens(it), s = 0, hits = 0, self = this;
    q.forEach(function (w) {
      if (t.head.has(w)) { s += self.idf(w) * 2; hits++; }
      else if (t.body.has(w)) { s += self.idf(w); hits++; }
    });
    if (boost && boost[it.categoria]) s += boost[it.categoria];
    return { score: s, hits: hits };
  };
  /** Lê a conversa e devolve os modelos mais prováveis e o tema principal. */
  Analyzer.prototype.analyze = function (text) {
    var self = this;
    var q = Array.from(new Set(this.tokenize(text, true)));
    if (!q.length) return { matches: [], topCategory: null, tokens: [] };
    var boost = this.phraseBoost(text);
    var all = this.items.map(function (it) {
      var r = self.score(q, it, boost);
      return { item: it, score: r.score, hits: r.hits, boosted: !!boost[it.categoria] };
    }).filter(function (x) { return x.hits > 0 || x.boosted; });
    var confident = all.filter(function (x) { return x.hits >= 2 || q.length === 1 || x.boosted || x.score >= 6; });
    var nonMeta = confident.filter(function (x) { return !self.metaCats[x.item.categoria]; });
    var pool = nonMeta.length ? nonMeta : confident;
    pool.sort(function (a, b) {
      var ea = a.hits + (a.boosted ? 1 : 0), eb = b.hits + (b.boosted ? 1 : 0);
      return (eb - ea) || (b.score - a.score);
    });
    var matches = pool.slice(0, 6);
    return { matches: matches, topCategory: matches.length ? matches[0].item.categoria : null, tokens: q };
  };

  /** Detecta sinais de cliente irritado / risco de reclamação formal. */
  var MOOD = {
    pt: ['absurdo', 'pessimo', 'ridiculo', 'vergonha', 'descaso', 'palhacada', 'raiva', 'irritad', 'cansad', 'nunca mais', 'procon', 'reclame aqui', 'processar', 'advogado', 'justica', 'consumidor.gov', 'denunciar', 'ja liguei', 'de novo', 'terceira vez', 'toda vez'],
    es: ['absurdo', 'pesimo', 'ridiculo', 'verguenza', 'harto', 'harta', 'enojad', 'molest', 'nunca mas', 'denunciar', 'abogado', 'demanda', 'otra vez', 'tercera vez'],
    en: ['ridiculous', 'terrible', 'awful', 'unacceptable', 'angry', 'furious', 'fed up', 'never again', 'lawyer', 'sue', 'lawsuit', 'report you', 'again', 'third time', 'every time']
  };
  function moodSignals(text, lang) {
    var h = ' ' + normQ(text) + ' ';
    var list = MOOD[lang] || MOOD.pt;
    var found = list.filter(function (w) { return h.indexOf(w) >= 0; });
    var caps = (String(text).match(/\b[A-ZÁÉÍÓÚÃÕÇ]{4,}\b/g) || []).length;
    var bangs = (String(text).match(/!{2,}|\?{3,}/g) || []).length;
    var level = found.length * 2 + caps + bangs;
    return { words: found, caps: caps, bangs: bangs, level: level, upset: level >= 3 };
  }

  // ---------- variáveis em modelos ----------
  var VAR_RE = /\[([A-Za-zÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇáàâãéèêíìîóòôõúùûç][A-Za-zÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇáàâãéèêíìîóòôõúùûç0-9 _/-]{0,40})\]/g;
  var AGENT_VARS = ['SEU NOME', 'TU NOMBRE', 'YOUR NAME'];
  /** Lista as variáveis [ASSIM] de um texto, sem repetir e sem as do atendente. */
  function detectVars(text) {
    var out = [], m;
    VAR_RE.lastIndex = 0;
    while ((m = VAR_RE.exec(text)) !== null) {
      var v = m[1].trim();
      if (AGENT_VARS.indexOf(v.toUpperCase()) >= 0) continue;
      if (out.indexOf(v) < 0) out.push(v);
    }
    return out;
  }
  function fillVars(text, values) {
    var r = text;
    Object.keys(values || {}).forEach(function (k) {
      var v = values[k];
      if (v != null && String(v).trim() !== '') r = r.split('[' + k + ']').join(String(v).trim());
    });
    return r;
  }
  /** Troca [SEU NOME] pelo nome do atendente e ajusta "obrigado/obrigada". */
  function personalize(text, agent) {
    agent = agent || {};
    var r = String(text);
    if (agent.name) {
      AGENT_VARS.forEach(function (v) { r = r.split('[' + v + ']').join(agent.name); });
    }
    if (agent.gender === 'F') {
      r = r.replace(/\bObrigado\b/g, 'Obrigada').replace(/\bobrigado\b/g, 'obrigada')
        .replace(/\bBem-vindo\b/g, 'Bem-vinda').replace(/\bbem-vindo\b/g, 'bem-vinda');
    } else if (agent.gender === 'M') {
      r = r.replace(/\bObrigada\b/g, 'Obrigado').replace(/\bobrigada\b/g, 'obrigado');
    }
    return r;
  }

  // ---------- revisar antes de enviar ----------
  /** Checagens que não dependem de pack (estrutura do texto). */
  function structuralChecks(text, lang) {
    var out = [];
    var t = String(text);
    var vars = [];
    VAR_RE.lastIndex = 0;
    var m;
    while ((m = VAR_RE.exec(t)) !== null) vars.push(m[0]);
    if (vars.length) out.push({ id: 'core-vars', nivel: 'critico', tipo: 'estrutura', key: 'rv.vars', extra: vars.join(', ') });
    var caps = (t.match(/\b[A-ZÁÉÍÓÚÃÕÇ]{5,}\b/g) || []).filter(function (w) { return !/^(CPF|CNPJ|LGPD|PROCON|SAC|CEP|PIX|URL|HTTP)/.test(w); });
    if (caps.length >= 2) out.push({ id: 'core-caps', nivel: 'medio', tipo: 'tom', key: 'rv.caps', extra: caps.slice(0, 4).join(', ') });
    if (/!{2,}/.test(t)) out.push({ id: 'core-bangs', nivel: 'baixo', tipo: 'tom', key: 'rv.bangs' });
    if (t.length > 700) out.push({ id: 'core-long', nivel: 'medio', tipo: 'clareza', key: 'rv.long', extra: String(t.length) });
    var sentences = t.split(/[.!?]\s/).filter(function (s) { return s.split(/\s+/).length > 45; });
    if (sentences.length) out.push({ id: 'core-sentence', nivel: 'baixo', tipo: 'clareza', key: 'rv.sentence' });
    if (/ {2,}/.test(t) || /\s[,.;:!?]/.test(t)) out.push({ id: 'core-space', nivel: 'baixo', tipo: 'portugues', key: 'rv.space' });
    return out;
  }
  /** Compila regras vindas de packs ({padrao, flags}) para RegExp. */
  function compileRules(list) {
    var out = [];
    (list || []).forEach(function (r) {
      if (!r || !r.id || !r.padrao) return;
      try {
        out.push({
          id: r.id, nivel: r.nivel || 'medio', tipo: r.tipo || 'tom', idiomas: r.idiomas || null,
          re: new RegExp(r.padrao, r.flags || 'i'), rotulo: r.rotulo, descricao: r.descricao, sugestao: r.sugestao,
          origem: r._pack || ''
        });
      } catch (e) { /* regra inválida é ignorada */ }
    });
    return out;
  }
  function review(text, rules, lang) {
    var t = String(text || '');
    var tn = stripAccents(t);
    var found = structuralChecks(t, lang);
    (rules || []).forEach(function (r) {
      if (r.idiomas && r.idiomas.indexOf(lang) < 0) return;
      r.re.lastIndex = 0;
      var m = r.re.exec(t);
      if (!m) { r.re.lastIndex = 0; m = r.re.exec(tn); }
      if (m) found.push({ id: r.id, nivel: r.nivel, tipo: r.tipo, rule: r, trecho: m[0] });
    });
    var peso = { critico: 30, alto: 18, medio: 9, baixo: 4 };
    var nota = 100;
    found.forEach(function (f) { nota -= peso[f.nivel] || 5; });
    var ordem = { critico: 0, alto: 1, medio: 2, baixo: 3 };
    found.sort(function (a, b) { return ordem[a.nivel] - ordem[b.nivel]; });
    return { issues: found, nota: Math.max(0, nota) };
  }

  // ---------- prazos em dias úteis ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  /** Domingo de Páscoa (algoritmo gregoriano anônimo). */
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day, 12);
  }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  /**
   * Feriados nacionais do Brasil no ano.
   * comFacultativos: inclui Carnaval e Corpus Christi (dias sem expediente bancário).
   */
  function holidaysBR(y, comFacultativos) {
    var fixed = [['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'],
      ['09-07', 'Independência'], ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'],
      ['11-15', 'Proclamação da República'], ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['12-25', 'Natal']];
    var out = {};
    fixed.forEach(function (f) { out[y + '-' + f[0]] = f[1]; });
    var p = easter(y);
    out[iso(addDays(p, -2))] = 'Sexta-feira Santa';
    if (comFacultativos !== false) {
      out[iso(addDays(p, -48))] = 'Carnaval';
      out[iso(addDays(p, -47))] = 'Carnaval';
      out[iso(addDays(p, 60))] = 'Corpus Christi';
    }
    return out;
  }
  var _hCache = {};
  function holidayName(d, comFacultativos) {
    var key = d.getFullYear() + '|' + (comFacultativos !== false);
    if (!_hCache[key]) _hCache[key] = holidaysBR(d.getFullYear(), comFacultativos);
    return _hCache[key][iso(d)] || null;
  }
  function isBusinessDay(d, comFacultativos) {
    var w = d.getDay();
    return w !== 0 && w !== 6 && !holidayName(d, comFacultativos);
  }
  /**
   * Soma n dias a partir de base (o dia da base não conta).
   * uteis=true pula sábados, domingos e feriados.
   * Devolve {data, feriados:[{data, nome}]} com os feriados pulados.
   */
  function addBusinessDays(base, n, uteis, comFacultativos) {
    var x = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12);
    var c = 0, skipped = [];
    while (c < n) {
      x = addDays(x, 1);
      var hn = holidayName(x, comFacultativos);
      if (hn && x.getDay() !== 0 && x.getDay() !== 6) skipped.push({ data: iso(x), nome: hn });
      if (!uteis || isBusinessDay(x, comFacultativos)) c++;
    }
    if (!uteis) skipped = [];
    return { data: x, feriados: skipped };
  }

  // ---------- pacotes de conteúdo ----------
  var PACK_LISTS = ['categorias', 'modelos', 'frases', 'revisor', 'prazos', 'arvores', 'leis', 'remover'];
  /** Valida um pacote. Devolve lista de erros (vazia = ok) e avisos. */
  function validatePack(obj) {
    var erros = [], avisos = [];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { erros: ['O arquivo não é um objeto JSON.'], avisos: [] };
    if (!obj.pack || typeof obj.pack !== 'string') erros.push('Campo obrigatório "pack" ausente (identificador único, ex.: "minha-loja").');
    else if (!/^[a-z0-9][a-z0-9._-]{1,48}$/.test(obj.pack)) erros.push('"pack" deve ter só letras minúsculas, números, ponto, hífen ou _ (2 a 49 caracteres).');
    if (!obj.titulo) avisos.push('Sem "titulo": o nome exibido será o id do pacote.');
    PACK_LISTS.forEach(function (k) {
      if (obj[k] != null && !Array.isArray(obj[k])) erros.push('"' + k + '" deve ser uma lista.');
    });
    var any = PACK_LISTS.some(function (k) { return Array.isArray(obj[k]) && obj[k].length; }) ||
      (obj.sinonimos && typeof obj.sinonimos === 'object');
    if (!any) erros.push('O pacote não tem conteúdo (modelos, revisor, prazos, arvores, leis...).');
    var ids = {};
    (obj.modelos || []).forEach(function (m, i) {
      var where = 'modelos[' + i + ']';
      if (!m || !m.id) { erros.push(where + ': falta "id".'); return; }
      if (ids[m.id]) erros.push(where + ': id repetido "' + m.id + '".');
      ids[m.id] = 1;
      if (!m.texto) erros.push(where + ' (' + m.id + '): falta "texto".');
      if (!m.categoria) avisos.push(where + ' (' + m.id + '): sem "categoria", vai para "Outros".');
    });
    (obj.revisor || []).forEach(function (r, i) {
      if (!r || !r.id || !r.padrao) { erros.push('revisor[' + i + ']: precisa de "id" e "padrao".'); return; }
      try { new RegExp(r.padrao, r.flags || 'i'); } catch (e) { erros.push('revisor[' + i + '] (' + r.id + '): expressão inválida.'); }
    });
    (obj.prazos || []).forEach(function (p, i) {
      if (!p || !p.id || !(p.dias >= 0)) erros.push('prazos[' + i + ']: precisa de "id" e "dias".');
    });
    (obj.arvores || []).forEach(function (a, i) {
      if (!a || !a.id || !a.nos || !a.nos.inicio) { erros.push('arvores[' + i + ']: precisa de "id" e "nos.inicio".'); return; }
      Object.keys(a.nos).forEach(function (k) {
        (a.nos[k].opcoes || []).forEach(function (o) {
          if (o.proximo && !a.nos[o.proximo]) erros.push('arvores[' + i + '] (' + a.id + '): nó "' + o.proximo + '" não existe.');
        });
      });
    });
    return { erros: erros, avisos: avisos };
  }

  /** Junta vários pacotes num catálogo só. Pacotes posteriores sobrescrevem ids iguais. */
  function mergePacks(packs) {
    var cat = { categorias: {}, modelos: {}, frases: [], revisor: {}, prazos: {}, arvores: {}, leis: {}, sinonimos: {} };
    var order = { categorias: [], modelos: [], revisor: [], prazos: [], arvores: [], leis: [] };
    (packs || []).forEach(function (pk) {
      if (!pk || pk._desativado) return;
      ['categorias', 'modelos', 'revisor', 'prazos', 'arvores', 'leis'].forEach(function (k) {
        (pk[k] || []).forEach(function (x) {
          if (!x || !x.id) return;
          var c = Object.assign({}, x, { _pack: pk.pack });
          if (!cat[k][x.id]) order[k].push(x.id);
          cat[k][x.id] = c;
        });
      });
      (pk.frases || []).forEach(function (f) { cat.frases.push(f); });
      var syn = pk.sinonimos || {};
      Object.keys(syn).forEach(function (lang) {
        cat.sinonimos[lang] = Object.assign(cat.sinonimos[lang] || {}, syn[lang]);
      });
      (pk.remover || []).forEach(function (id) {
        ['modelos', 'revisor', 'prazos', 'arvores', 'leis'].forEach(function (k) { delete cat[k][id]; });
      });
    });
    var out = { frases: cat.frases, sinonimos: cat.sinonimos };
    ['categorias', 'modelos', 'revisor', 'prazos', 'arvores', 'leis'].forEach(function (k) {
      out[k] = order[k].filter(function (id) { return cat[k][id]; }).map(function (id) { return cat[k][id]; });
    });
    return out;
  }

  // ---------- assinatura simples (anti-edição casual do save do jogo) ----------
  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  }

  var api = {
    LANGS: LANGS, stripAccents: stripAccents, normQ: normQ, esc: esc, L: L, hasLang: hasLang,
    lev: lev, fuzzyMatch: fuzzyMatch, lightStem: lightStem, Analyzer: Analyzer, moodSignals: moodSignals,
    detectVars: detectVars, fillVars: fillVars, personalize: personalize,
    structuralChecks: structuralChecks, compileRules: compileRules, review: review,
    iso: iso, easter: easter, holidaysBR: holidaysBR, holidayName: holidayName, isBusinessDay: isBusinessDay,
    addBusinessDays: addBusinessDays, validatePack: validatePack, mergePacks: mergePacks, hash: hash
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CCU = api;
})(typeof window !== 'undefined' ? window : this);
