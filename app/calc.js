// Regras de cálculo. Nada aqui mexe na tela nem grava dados, então dá para testar com `node --test`.

export const r2 = v => Math.round(v * 100) / 100 + 0;
const soma = l => r2(l.reduce((a, b) => a + b, 0));
const p2 = n => String(n).padStart(2, '0');

/* ---------- datas: sempre texto AAAA-MM-DD e AAAA-MM ---------- */
export const mesDe = d => d.slice(0, 7);
export function somaMeses(m, n) {
  const [a, b] = m.split('-').map(Number), t = a * 12 + b - 1 + n;
  return `${Math.floor(t / 12)}-${p2(t % 12 + 1)}`;
}
export const ultimoDia = m => { const [a, b] = m.split('-').map(Number); return new Date(a, b, 0).getDate(); };
export const dataEm = (m, dia) => `${m}-${p2(Math.min(dia, ultimoDia(m)))}`;
export function somaDias(d, n) {
  const [a, m, x] = d.split('-').map(Number), t = new Date(Date.UTC(a, m - 1, x + n));
  return t.toISOString().slice(0, 10);
}
export const difDias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const difMeses = (a, b) => { const [x, y] = a.split('-').map(Number), [z, w] = b.split('-').map(Number); return (z - x) * 12 + w - y; };

/* ---------- acesso ---------- */
export const todos = D => Object.values(D.months).flat();
export const conta = (D, id) => D.config.accounts.find(a => a.id === id);
export const cartao = (D, id) => D.config.cards.find(c => c.id === id);
export const contasDia = D => D.config.accounts.filter(a => a.kind === 'dia');
export const contasInv = D => D.config.accounts.filter(a => a.kind === 'inv');

/* ---------- saldo ---------- */
export function efeito(t, id) {
  if (t.type === 'exp') return !t.cardId && t.accountId === id ? -t.amount : 0;
  if (t.type === 'inc') return !t.cardId && t.accountId === id ? t.amount : 0;
  if (t.type === 'rend') return t.accountId === id ? t.amount : 0;
  return (t.toAccountId === id ? t.amount : 0) - (t.accountId === id ? t.amount : 0);
}
// `comp` marca o que já estava embutido no saldo informado (histórico importado, por exemplo):
// não muda o saldo de hoje, só o saldo de datas anteriores.
export function saldo(D, id, ate = '9999-12-31') {
  let s = conta(D, id).initial;
  const junta = (v, data, comp) => { if (comp) { if (data > ate) s -= v; } else if (data <= ate) s += v; };
  for (const t of todos(D)) if (t.paid) { const v = efeito(t, id); if (v) junta(v, t.date, t.comp); }
  for (const p of Object.values(D.config.invoicePaid)) if (p.accountId === id) junta(-p.amount, p.date, p.comp);
  return r2(s);
}
export const saldoDia = (D, ate) => soma(contasDia(D).map(a => saldo(D, a.id, ate)));
export const saldoInv = (D, ate) => soma(contasInv(D).map(a => saldo(D, a.id, ate)));

/* ---------- cartão ---------- */
export function chaveFatura(data, c) {
  let m = mesDe(data);
  if (+data.slice(8) >= Math.min(c.closeDay, ultimoDia(m))) m = somaMeses(m, 1);
  if (c.dueDay <= c.closeDay) m = somaMeses(m, 1);
  return m;
}
export const vencimento = (c, m) => dataEm(m, c.dueDay);
export const fechamento = (c, m) => dataEm(c.dueDay <= c.closeDay ? somaMeses(m, -1) : m, c.closeDay);
export const faturaDe = (t, c) => t.inv || chaveFatura(t.date, c);
const valorCartao = t => t.type === 'inc' ? -t.amount : t.amount;

export function fatura(D, c, m, hoje) {
  const itens = todos(D).filter(t => t.cardId === c.id && faturaDe(t, c) === m);
  const pago = D.config.invoicePaid[`${c.id}|${m}`] || null;
  return {
    itens, pago, total: soma(itens.filter(t => t.paid).map(valorCartao)),
    vence: vencimento(c, m), fecha: fechamento(c, m),
    situacao: pago ? 'paga' : hoje >= fechamento(c, m) ? 'fechada' : 'aberta'
  };
}
export function limiteUsado(D, c) {
  return soma(todos(D).filter(t => t.cardId === c.id && t.paid && !D.config.invoicePaid[`${c.id}|${faturaDe(t, c)}`]).map(valorCartao));
}
export const faturaAtual = (c, hoje) => chaveFatura(hoje, c);
export function faturasAbertas(D, c) {
  return [...new Set(todos(D).filter(t => t.cardId === c.id && t.paid).map(t => faturaDe(t, c)))]
    .filter(m => !D.config.invoicePaid[`${c.id}|${m}`]).sort();
}

export function parcelas(total, n) {
  const c = Math.round(total * 100), b = Math.floor(c / n), r = c - b * n;
  return Array.from({ length: n }, (_, i) => (b + (i < r ? 1 : 0)) / 100);
}

/* ---------- planejamento ---------- */
// O valor digitado em um mês vale dali em diante, até outro valor aparecer.
export function valorPlano(l, m) {
  let k = null;
  for (const x of Object.keys(l.vals)) if (x <= m && (k === null || x > k)) k = x;
  return k === null ? 0 : l.vals[k];
}
export const txPlano = (D, id, m) => todos(D).find(t => t.planId === id && t.planMonth === m);
export const mediana = l => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b), i = s.length >> 1; return r2(s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2); };
export const media = l => l.length ? r2(l.reduce((a, b) => a + b, 0) / l.length) : 0;

const variavel = itens => soma(itens.filter(t => t.paid && !t.inst && !t.planId).map(valorCartao));

// Gasto do dia a dia no cartão: mediana (ou média) das últimas faturas fechadas, sem parcelas nem fixos.
export function gastoTipico(D, c, hoje) {
  const usadas = [];
  for (let m = somaMeses(faturaAtual(c, hoje), -1), i = 0; i < 24 && usadas.length < D.config.estN; i++, m = somaMeses(m, -1)) {
    const v = variavel(fatura(D, c, m, hoje).itens);
    if (v > 0) usadas.push({ m, v });
  }
  return { usadas, v: (D.config.estMode === 'media' ? media : mediana)(usadas.map(x => x.v)) };
}
export function estimaFatura(D, c, m, hoje, tip = gastoTipico(D, c, hoje)) {
  const f = fatura(D, c, m, hoje), pagos = f.itens.filter(t => t.paid);
  const parc = soma(pagos.filter(t => t.inst).map(valorCartao));
  let fix = soma(pagos.filter(t => !t.inst && t.planId).map(valorCartao));
  const lancado = variavel(f.itens), fechada = f.situacao !== 'aberta';
  if (!fechada) for (const l of D.config.plan) if (l.cardId === c.id)
    for (let k = somaMeses(m, -2); k <= m; k = somaMeses(k, 1))
      if (chaveFatura(dataEm(k, l.day), c) === m && !txPlano(D, l.id, k)?.paid) fix += valorPlano(l, k);
  fix = r2(fix);
  const dia = fechada ? lancado : Math.max(lancado, tip.v);
  return { ...f, parc, fix, dia: r2(dia), lancado, estimada: r2(parc + fix + dia) };
}
export function valorFatura(D, c, m, hoje, tip) {
  const e = estimaFatura(D, c, m, hoje, tip), man = D.config.planInv[`${c.id}|${m}`];
  const v = e.pago ? e.pago.amount : e.situacao === 'fechada' && man == null ? e.total : man ?? e.estimada;
  return { ...e, v: r2(Math.max(0, v)), manual: !e.pago && man != null };
}

// Efeito de um lançamento no total das contas do dia a dia.
function efeitoDia(D, t) {
  if (t.type !== 'tr') { const a = !t.cardId && conta(D, t.accountId); return a && a.kind === 'dia' ? efeito(t, a.id) : 0; }
  const d = id => conta(D, id)?.kind === 'dia';
  return (d(t.toAccountId) ? t.amount : 0) - (d(t.accountId) ? t.amount : 0);
}
const avulsoConta = (D, m) => soma((D.months[m] || []).filter(t => !t.planId && t.type === 'exp').map(t => efeitoDia(D, t)));
export function gastoTipicoConta(D, hoje) {
  const l = [];
  for (let i = 1; i <= D.config.estN; i++) { const v = -avulsoConta(D, somaMeses(mesDe(hoje), -i)); if (v > 0) l.push(v); }
  return (D.config.estMode === 'media' ? media : mediana)(l);
}

// Meses encadeados: cada mês começa com o saldo em que o anterior terminou.
export function projecao(D, primeiro, n, hoje) {
  const atual = mesDe(hoje), out = [], tips = {};
  for (const c of D.config.cards) tips[c.id] = gastoTipico(D, c, hoje);
  const tipConta = D.config.estConta ? gastoTipicoConta(D, hoje) : 0;
  let abre = null;
  const fim = somaMeses(primeiro, n - 1);
  for (let m = primeiro < atual ? primeiro : atual; m <= fim; m = somaMeses(m, 1)) {
    if (abre === null || m <= atual) abre = saldoDia(D, somaDias(m + '-01', -1));
    const futuro = m >= atual, linhas = [];
    for (const l of D.config.plan) {
      const t = txPlano(D, l.id, m), v = t ? t.amount : valorPlano(l, m), feito = !!t?.paid;
      // venceu antes de o saldo ser informado: já está dentro dele
      const ja = !t && !l.cardId && dataEm(m, l.day) <= conta(D, l.accountId).since;
      // só soma no mês em que o dinheiro de fato se mexe
      const conta_ = l.cardId || ja ? 0 : t ? (mesDe(t.date) === m && (feito || futuro) ? v : 0) : futuro ? v : 0;
      linhas.push({ l, t, v, feito, soma: conta_, ja, proprio: l.vals[m] != null, dia: l.day });
    }
    const faturas = D.config.cards.map(c => {
      const f = valorFatura(D, c, m, hoje, tips[c.id]);
      const ja = !f.pago && f.vence <= conta(D, c.accountId).since;
      return { c, ...f, ja, soma: ja ? 0 : f.pago ? (mesDe(f.pago.date) === m ? f.v : 0) : futuro ? f.v : 0 };
    });
    let outros = 0, outrosGasto = 0;
    for (const t of D.months[m] || []) {
      if (t.planId && t.planMonth === m) continue;
      if (!t.paid && !futuro) continue;
      const e = efeitoDia(D, t); outros += e;
      if (t.type === 'exp' && !t.planId) outrosGasto -= e;
    }
    for (const [k, p] of Object.entries(D.config.invoicePaid))
      if (mesDe(p.date) === m && k.split('|')[1] !== m && conta(D, p.accountId)?.kind === 'dia') outros -= p.amount;
    if (futuro && tipConta > outrosGasto) outros -= tipConta - outrosGasto;
    outros = r2(outros);
    const entra = soma(linhas.filter(x => x.l.kind === 'in').map(x => x.soma));
    const sai = r2(soma(linhas.filter(x => x.l.kind !== 'in').map(x => x.soma)) + soma(faturas.map(f => f.soma)));
    const sobra = r2(entra - sai + outros), fecha = r2(abre + sobra);
    if (m >= primeiro) out.push({ m, abre, linhas, faturas, outros, entra, sai, sobra, fecha });
    abre = fecha;
  }
  return out;
}

/* ---------- pendências ---------- */
export function pendencias(D, hoje) {
  const ate = somaDias(hoje, D.config.soonDays), at = mesDe(hoje), l = [];
  for (const p of D.config.plan) if (!p.cardId) for (const m of [somaMeses(at, -1), at, somaMeses(at, 1)]) {
    const v = valorPlano(p, m), d = dataEm(m, p.day);
    if (v > 0 && d <= ate && d > conta(D, p.accountId).since && !txPlano(D, p.id, m)) l.push({ tipo: 'plano', id: p.id, m, nome: p.name, v, d, entra: p.kind === 'in', catId: p.catId });
  }
  for (const t of todos(D)) if (!t.paid && !t.cardId && t.date <= ate) l.push({ tipo: 'tx', id: t.id, nome: t.desc, v: t.amount, d: t.date, entra: t.type === 'inc', catId: t.catId });
  for (const c of D.config.cards) for (const m of faturasAbertas(D, c)) {
    const f = fatura(D, c, m, hoje);
    if (f.vence <= ate && f.vence > conta(D, c.accountId).since && f.total > 0) l.push({ tipo: 'fatura', id: c.id, m, nome: `Fatura ${c.name}`, v: f.total, d: f.vence, entra: false });
  }
  return l.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}

/* ---------- gastos por categoria ---------- */
// modo: 'parcela' (data de cada parcela), 'compra' (tudo no mês da compra) ou 'fatura' (mês do vencimento)
export function gastos(D, m, modo = 'parcela') {
  const por = {};
  for (const t of todos(D)) {
    if (!t.paid || !(t.type === 'exp' || (t.type === 'inc' && t.cardId))) continue;
    let k = mesDe(t.date);
    if (t.cardId && modo === 'fatura') k = faturaDe(t, cartao(D, t.cardId));
    if (t.cardId && modo === 'compra' && t.inst) k = somaMeses(k, 1 - parseInt(t.inst));
    if (k === m) por[t.catId] = r2((por[t.catId] || 0) + (t.type === 'inc' ? -t.amount : t.amount));
  }
  return por;
}
export const receitas = (D, m) => soma((D.months[m] || []).filter(t => t.type === 'inc' && !t.cardId && t.paid).map(t => t.amount));

export function limites(D, m, hoje) {
  const g = gastos(D, m), dias = ultimoDia(m), at = mesDe(hoje);
  const ritmo = m < at ? 1 : m > at ? 0 : +hoje.slice(8) / dias;
  const faz = (id, nome, icon, cats, lim) => {
    const usado = Math.max(0, soma(cats.map(c => g[c] || 0))), p = lim ? usado / lim : 0;
    return { id, nome, icon, cats, lim, usado, p, ritmo, sit: usado > lim ? 'estourou' : p - ritmo > .05 ? 'acima' : 'ok' };
  };
  const nosGrupos = new Set(D.config.budgetGroups.flatMap(x => x.catIds)), l = [];
  for (const x of D.config.budgetGroups) l.push(faz(x.id, x.name, D.config.categories.find(c => c.id === x.catIds[0])?.icon || '•', x.catIds, x.limit));
  for (const c of D.config.categories) if (D.config.budgets[c.id] && !nosGrupos.has(c.id)) l.push(faz(c.id, c.name, c.icon, [c.id], D.config.budgets[c.id]));
  return l;
}

/* ---------- investimentos ---------- */
export function movInv(D, m) {
  const inv = id => conta(D, id)?.kind === 'inv', r = { aporte: 0, resgate: 0, rend: 0, itens: [] };
  for (const t of D.months[m] || []) {
    if (!t.paid) continue;
    if (t.type === 'rend') { r.rend += t.amount; r.itens.push(t); }
    if (t.type === 'tr' && inv(t.toAccountId) !== inv(t.accountId)) { r[inv(t.toAccountId) ? 'aporte' : 'resgate'] += t.amount; r.itens.push(t); }
  }
  for (const k of ['aporte', 'resgate', 'rend']) r[k] = r2(r[k]);
  return r;
}

/* ---------- alteração dos lançamentos ---------- */
export function guardaTx(D, t) { tiraTx(D, t.id); (D.months[mesDe(t.date)] ||= []).push(t); }
export function tiraTx(D, id) {
  for (const m of Object.keys(D.months)) {
    D.months[m] = D.months[m].filter(t => t.id !== id);
    if (!D.months[m].length) delete D.months[m];
  }
}

/* ---------- conferência de dados vindos de fora ---------- */
const RID = /^[\w.-]{1,60}$/, RD = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, RM = /^\d{4}-(0[1-9]|1[0-2])$/;
const okId = v => typeof v === 'string' && RID.test(v) && v !== '__proto__' && v !== 'constructor' && v !== 'prototype';
const okData = d => RD.test(d) && +d.slice(8) <= ultimoDia(d.slice(0, 7));
const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? r2(v) : d;
const diaMes = v => Math.min(31, Math.max(1, Math.round(num(v, 1))));
const icone = v => typeof v === 'string' && v.length <= 12 && !/[<>&"'\w]/.test(v) ? v : '•';
const cor = v => /^#[0-9a-f]{6}$/i.test(v) ? v : null;
const logo = v => typeof v === 'string' && v.length < 2e5 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;
const lista = (v, f) => (Array.isArray(v) ? v : []).filter(x => x && okId(x.id)).map(f).filter(Boolean);

export function confere(x) {
  if (!x || typeof x !== 'object' || x.app !== 'bolso' || !x.config || !x.months) throw new Error('Este arquivo não é um backup deste app.');
  if (x.schema !== 1) throw new Error('Este backup foi feito por uma versão mais nova do app. Atualize e tente de novo.');
  const c = x.config, C = {
    version: 1,
    accounts: lista(c.accounts, a => ({ id: a.id, name: txt(a.name, 40) || 'Conta', kind: a.kind === 'inv' ? 'inv' : 'dia', initial: num(a.initial), since: okData(a.since) ? a.since : '2000-01-01', icon: icone(a.icon), logo: logo(a.logo), goal: num(a.goal) || null, goalDate: RM.test(a.goalDate) ? a.goalDate : null, archived: !!a.archived })),
    categories: lista(c.categories, a => ({ id: a.id, name: txt(a.name, 40) || 'Categoria', kind: a.kind === 'inc' ? 'inc' : 'exp', icon: icone(a.icon), archived: !!a.archived }))
  };
  const ac = new Set(C.accounts.map(a => a.id)), ct = new Set(C.categories.map(a => a.id));
  C.cards = lista(c.cards, a => ac.has(a.accountId) ? { id: a.id, name: txt(a.name, 40) || 'Cartão', limit: num(a.limit), closeDay: diaMes(a.closeDay), dueDay: diaMes(a.dueDay), accountId: a.accountId, color: cor(a.color), logo: logo(a.logo) } : null);
  const cd = new Set(C.cards.map(a => a.id));
  C.budgets = Object.fromEntries(Object.entries(c.budgets || {}).filter(([k, v]) => ct.has(k) && num(v) > 0).map(([k, v]) => [k, num(v)]));
  C.budgetGroups = lista(c.budgetGroups, b => ({ id: b.id, name: txt(b.name, 40) || 'Limite', catIds: (Array.isArray(b.catIds) ? b.catIds : []).filter(k => ct.has(k)), limit: num(b.limit) })).filter(b => b.catIds.length);
  const chaveF = k => { const [a, m, z] = k.split('|'); return cd.has(a) && RM.test(m) && z === undefined; };
  C.invoicePaid = Object.fromEntries(Object.entries(c.invoicePaid || {}).filter(([k, v]) => chaveF(k) && v && okData(v.date) && ac.has(v.accountId))
    .map(([k, v]) => [k, { accountId: v.accountId, date: v.date, amount: num(v.amount), comp: !!v.comp, auto: !!v.auto, imps: (Array.isArray(v.imps) ? v.imps : []).filter(i => typeof i === 'string').map(i => i.slice(0, 200)) }]));
  C.plan = lista(c.plan, l => ({
    id: l.id, name: txt(l.name, 60) || 'Sem nome', kind: ['in', 'inv'].includes(l.kind) ? l.kind : 'out', day: diaMes(l.day), catId: ct.has(l.catId) ? l.catId : null,
    accountId: ac.has(l.accountId) ? l.accountId : null, cardId: cd.has(l.cardId) ? l.cardId : null, toAccountId: ac.has(l.toAccountId) ? l.toAccountId : null,
    vals: Object.fromEntries(Object.entries(l.vals || {}).filter(([k]) => RM.test(k)).map(([k, v]) => [k, num(v)]))
  })).filter(l => l.accountId || l.cardId);
  C.planInv = Object.fromEntries(Object.entries(c.planInv || {}).filter(([k]) => chaveF(k)).map(([k, v]) => [k, num(v)]));
  C.cardDateMode = ['compra', 'parcela', 'fatura'].includes(c.cardDateMode) ? c.cardDateMode : 'compra';
  C.soonDays = Math.min(31, Math.max(0, Math.round(num(c.soonDays, 7))));
  C.estMode = c.estMode === 'media' ? 'media' : 'mediana';
  C.estN = Math.min(12, Math.max(1, Math.round(num(c.estN, 6))));
  C.estConta = !!c.estConta;
  const D = { app: 'bolso', schema: 1, savedAt: txt(x.savedAt, 30), config: C, months: {} }, vistos = new Set();
  let fora = 0;
  for (const t of Object.values(x.months).flat()) {
    const tipo = ['exp', 'inc', 'tr', 'rend'].includes(t?.type) ? t.type : null, v = num(t?.amount, NaN);
    const lugar = t && (cd.has(t.cardId) || ac.has(t.accountId));
    if (!tipo || !okId(t.id) || vistos.has(t.id) || !okData(t.date) || !isFinite(v) || !lugar || (tipo === 'tr' && !(ac.has(t.toAccountId) && ac.has(t.accountId)))) { fora++; continue; }
    vistos.add(t.id);
    const naConta = tipo === 'tr' || tipo === 'rend' || !cd.has(t.cardId);
    if (naConta && !ac.has(t.accountId)) { fora++; continue; }
    const n = { id: t.id, type: tipo, amount: tipo === 'rend' ? v : Math.abs(v), desc: txt(t.desc, 120), notes: txt(t.notes, 500), date: t.date, catId: ct.has(t.catId) ? t.catId : null, accountId: naConta ? t.accountId : null, cardId: naConta ? null : t.cardId, paid: t.paid !== false, created: num(t.created) };
    if (tipo === 'tr') n.toAccountId = t.toAccountId;
    if (okId(t.group)) n.group = t.group;
    if (/^\d{1,2}\/\d{1,2}$/.test(t.inst)) n.inst = t.inst;
    if (RM.test(t.inv)) n.inv = t.inv;
    if (t.comp) n.comp = true;
    if (typeof t.imp === 'string') n.imp = t.imp.slice(0, 200);
    if (typeof t.banco === 'string') n.banco = t.banco.slice(0, 120);
    if (C.plan.some(l => l.id === t.planId) && RM.test(t.planMonth)) { n.planId = t.planId; n.planMonth = t.planMonth; }
    (D.months[mesDe(n.date)] ||= []).push(n);
  }
  Object.defineProperty(D, 'recusados', { value: fora, enumerable: false });
  return D;
}

// Texto com as chaves em ordem, para comparar duas versões dos dados.
export function canonico(v) {
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
export const mesmoConteudo = (a, b) => {
  const f = D => canonico({ config: D.config, t: todos(D).sort((x, y) => x.id < y.id ? -1 : 1) });
  return f(a) === f(b);
};

/* ---------- dados iniciais ---------- */
export function padrao(hoje) {
  const c = (id, name, icon, kind = 'exp') => ({ id, name, kind, icon });
  return confere({
    app: 'bolso', schema: 1, savedAt: '', months: {}, config: {
      accounts: [{ id: 'conta', name: 'Nubank', kind: 'dia', initial: 0, since: hoje, icon: '🏦' }], cards: [],
      categories: [c('mercado', 'Mercado', '🛒'), c('restaurante', 'Restaurantes', '🍔'), c('casa', 'Casa', '🏠'), c('transporte', 'Transporte', '🚗'), c('saude', 'Saúde', '💊'), c('lazer', 'Lazer', '🎉'), c('compras', 'Compras', '🛍️'), c('assinatura', 'Assinaturas', '📺'), c('educacao', 'Educação', '📚'), c('outros', 'Outros', '📦'),
        c('salario', 'Salário', '💼', 'inc'), c('outrasrec', 'Outras receitas', '💰', 'inc')]
    }
  });
}
