import * as K from './calc.js';
import * as T from './telas.js';
import * as Csv from './csv.js';
import * as Drive from './drive.js';
import { demo } from './demo.js';

const VERSAO = '1.0.0';
const DEMO = new URLSearchParams(location.search).has('demo') || !!window.BOLSO_DEMO;
const { esc } = T, $ = s => document.querySelector(s);
const p2 = n => String(n).padStart(2, '0');
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pref = { get: k => { try { return localStorage.getItem('bolso-' + k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem('bolso-' + k, v) : localStorage.removeItem('bolso-' + k); } catch { } } };
const semF = () => ({ tipo: [], rep: [], onde: [], cat: [], fatura: null });

const S = {
  D: null, aba: 'inicio', hoje: hoje(), mes: K.mesDe(hoje()), F: semF(), busca: '', buscaTudo: false, card: null, sel: {}, pendTudo: false,
  oculto: pref.get('oculto') === '1', nome: DEMO ? '' : pref.get('nome').split(' ')[0], tema: pref.get('tema') || 'escuro', conectou: pref.get('drive') === '1', driveOk: Drive.configurado() && !DEMO, versao: VERSAO,
  sync: {}, pendente: false, rev: 0, ocupado: false, erro: '',
  nF: () => S.F.tipo.length + S.F.rep.length + S.F.onde.length + S.F.cat.length + (S.F.fatura ? 1 : 0),
  estadoSync() {
    if (DEMO) return { classe: '', texto: 'Demonstração com dados fictícios. Nada é gravado.' };
    if (S.ocupado) return { classe: 'gira', texto: 'Sincronizando com o Drive' };
    if (S.erro) return { classe: 'aten', texto: S.erro };
    if (!S.driveOk) return { classe: 'fora', texto: 'Drive não configurado. Os dados estão salvos só neste aparelho.' };
    if (!S.conectou) return { classe: 'fora', texto: 'Drive desconectado. Os dados estão salvos só neste aparelho.' };
    if (S.pendente) return { classe: 'aten', texto: 'Há alterações para enviar ao Drive. Toque em sincronizar.' };
    return { classe: 'ok', texto: 'Tudo salvo no Drive.' };
  }
};

/* ---------- desenho ---------- */
function render() {
  S.hoje = hoje();
  document.body.classList.toggle('oculto', S.oculto);
  document.body.classList.toggle('sem', !S.D);
  document.documentElement.dataset.tema = S.tema;
  $('#topo').innerHTML = T.topo(S); $('#abas').innerHTML = T.abas(S);
  $('#tela').innerHTML = (DEMO ? '<p class="faixa">Dados fictícios. Nada é gravado.</p>' : '') + (S.D ? T[S.aba](S) : T.boasVindas(S));
}
function rota() {
  const a = location.hash.slice(1), ok = ['inicio', 'planejar', 'lanc', 'mais', 'cartoes', 'limites', 'investir', 'relatorios', 'ajustes'];
  const nova = ok.includes(a) ? a : 'inicio';
  if (nova !== S.aba) { S.aba = nova; S.sel = {}; if (nova === 'lanc' && !S.vindo) { S.F = semF(); S.busca = ''; } S.vindo = false; scrollTo(0, 0); }
  render();
}
const vai = a => { if (location.hash === '#' + a || (a === S.aba)) render(); else { S.vindo = true; location.hash = a; } };
let tAviso;
function aviso(msg, desfazer) {
  const a = $('#aviso'); a.innerHTML = `<span>${esc(msg)}</span>${desfazer ? '<button data-act="desfazer">Desfazer</button>' : ''}`; a.classList.add('vis');
  S.volta = desfazer || null; clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('vis'), desfazer ? 7000 : 3500);
}

/* ---------- gravação no aparelho ---------- */
const canal = !DEMO && 'BroadcastChannel' in window ? new BroadcastChannel('bolso') : null;
let bd;
const abreBd = () => bd ||= new Promise((ok, no) => { const r = indexedDB.open('bolso', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function kv(modo, f) { const b = await abreBd(); return new Promise((ok, no) => { const t = b.transaction('kv', modo), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); }
let tGrava, tSync;
async function grava() {
  clearTimeout(tGrava); tGrava = null;
  if (DEMO) return;
  try {
    await kv('readwrite', o => { S.D ? o.put(S.D, 'data') : o.delete('data'); return o.put({ ...S.sync, pendente: S.pendente }, 'sync'); });
    canal?.postMessage('mudou');
  } catch { aviso('Não consegui gravar neste aparelho. Baixe um backup em Ajustes.'); }
}
function marca() {
  S.D.savedAt = new Date().toISOString(); S.D.appVersion = VERSAO; S.pendente = true; S.rev++;
  clearTimeout(tGrava); tGrava = setTimeout(grava, 200);
  clearTimeout(tSync); tSync = setTimeout(() => sincroniza(true), 2500);
}
// Toda alteração passa por aqui. Com `msg`, aparece o aviso com Desfazer.
function muda(f, msg) {
  const antes = msg && structuredClone(S.D); f(S.D); marca(); render();
  if (msg) aviso(msg, () => { S.D = antes; marca(); render(); aviso('Desfeito'); });
}

/* ---------- Drive ---------- */
async function sincroniza(auto) {
  if (DEMO || !S.driveOk || S.ocupado || (auto && (!Drive.temToken() || $('#painel').open))) return;
  S.ocupado = true; S.erro = '';
  try {
    if (!Drive.temToken()) await Drive.entrar(S.conectou); // precisa vir logo após o toque
    render();
    const r = await Drive.sincronizar({
      dados: () => S.D, sync: S.sync, rev: () => S.rev, pendente: () => S.pendente, hoje,
      texto: () => JSON.stringify(S.D), padrao: () => { S.D = K.padrao(hoje()); },
      enviou: rev => { if (rev === S.rev) S.pendente = false; }, baixou: D => { S.D = D; S.pendente = false; }, conflito
    });
    S.conectou = true; pref.set('drive', '1');
    if (!S.nome) { const n = await Drive.nome().catch(() => ''); pref.set('nome', n); S.nome = n.split(' ')[0]; }
    await grava();
    if (!auto && r === 'ok') aviso('Sincronizado com o Drive');
  } catch (e) { S.erro = e.message; if (!auto) aviso(e.message); }
  S.ocupado = false;
  if (!$('#tela').contains(document.activeElement) || !auto) render(); else $('#topo').innerHTML = T.topo(S);
  if (S.pendente && !S.erro && Drive.temToken()) { clearTimeout(tSync); tSync = setTimeout(() => sincroniza(true), 2500); }
}
const quando = s => s ? new Date(s).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'data desconhecida';
const conflito = D => pergunta('Este aparelho e o Drive têm versões diferentes', `<p>Neste aparelho: alterada em ${quando(S.D.savedAt)}, ${K.todos(S.D).length} lançamentos.</p><p>No Drive: alterada em ${quando(D.savedAt)}, ${K.todos(D).length} lançamentos.</p><p>A versão que você não escolher fica guardada na pasta Cópias do Drive.</p>`, [['aparelho', 'Manter a deste aparelho'], ['drive', 'Usar a do Drive']]);

/* ---------- painéis ---------- */
function painel(titulo, corpo, envia, extra = '') {
  const d = $('#painel');
  d.innerHTML = `<form novalidate><header><h2 id="painel-t">${esc(titulo)}</h2><button type="button" class="fechar" data-act="fecha" aria-label="Fechar">${T.ic('x')}</button></header><div class="corpo">${corpo}</div>${envia ? `<p class="erro" role="alert"></p><footer>${extra}<button class="bt forte">Salvar</button></footer>` : extra ? `<footer>${extra}</footer>` : ''}</form>`;
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const r = envia?.(Object.fromEntries(new FormData(e.target)), e.target); if (typeof r === 'string') d.querySelector('.erro').textContent = r; else if (r !== false) d.close(); };
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
const fecha = () => $('#painel').close();
function pergunta(titulo, corpo, ops) {
  return new Promise(ok => {
    const d = $('#pergunta'); let r = null;
    d.innerHTML = `<h2 id="pergunta-t">${esc(titulo)}</h2>${corpo}<div class="ops">${ops.map(([v, t, c]) => `<button class="bt ${c || ''}" value="${v}">${esc(t)}</button>`).join('')}<button class="bt nu" value="">Cancelar</button></div>`;
    d.onclick = e => { const b = e.target.closest('button'); if (b) { r = b.value || null; d.close(); } };
    d.onclose = () => ok(r); d.showModal();
  });
}
const conf = (t, c, b) => pergunta(t, `<p>${c}</p>`, [['sim', b, 'perigo']]);

/* ---------- campos ---------- */
const dinheiro = v => { const n = parseInt(String(v || '').replace(/\D/g, '') || '0', 10); return K.r2(n / 100); };
const cDin = (n, r, v, o = '') => `<label class="cp">${r}<input class="din" name="${n}" inputmode="numeric" data-din value="${v ? T.numBR(v) : ''}" placeholder="0,00" autocomplete="off" ${o}></label>`;
const cTx = (n, r, v, o = '') => `<label class="cp">${r}<input name="${n}" value="${esc(v ?? '')}" autocomplete="off" ${o}></label>`;
const cSel = (n, r, ops, v, o = '') => `<label class="cp">${r}<select name="${n}" ${o}>${ops.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
const cSim = (n, r, v) => `<label class="liga"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}> ${r}</label>`;
const opDia = usa => K.contasDia(S.D).filter(a => !a.archived || a.id === usa).map(a => [a.id, a.name]);
const opTodas = usa => S.D.config.accounts.filter(a => !a.archived || a.id === usa).map(a => [a.id, a.name]);
const opCat = (kind, usa) => S.D.config.categories.filter(c => c.kind === kind && (!c.archived || c.id === usa)).map(c => [c.id, `${c.icon} ${c.name}`]);
const opOnde = usa => [...opDia(usa).map(([a, b]) => ['a:' + a, b]), ...S.D.config.cards.map(c => ['c:' + c.id, `💳 ${c.name}`])];
const lerOnde = v => v?.startsWith('c:') ? { cardId: v.slice(2), accountId: null } : { cardId: null, accountId: v?.slice(2) || null };
const txDe = id => K.todos(S.D).find(t => t.id === id);
const numDia = v => { const n = parseInt(v, 10); return n >= 1 && n <= 31 ? n : 0; };

/* ---------- lançamento ---------- */
function formTx(f) {
  const D = S.D, novo = !f.id, cartao = f.onde?.startsWith('c:');
  const tipos = f.type === 'rend' ? '' : `<div class="tipos" role="group" aria-label="Tipo">${[['exp', 'Despesa'], ['inc', 'Receita'], ['tr', 'Transferência']].map(([a, b]) => `<button type="button" data-act="tipoTx" data-v="${a}" aria-pressed="${f.type === a}">${b}</button>`).join('')}</div>`;
  const onde = f.type === 'tr' ? `<div class="par">${cSel('de', 'Sai de', opTodas(f.accountId), f.accountId)}${cSel('para', 'Entra em', opTodas(f.toAccountId), f.toAccountId)}</div>`
    : f.type === 'rend' ? cSel('de', 'Investimento', K.contasInv(D).map(a => [a.id, a.name]), f.accountId)
      : `<div class="par">${cSel('catId', 'Categoria', [...(f.catId ? [] : [['', 'Escolha']]), ...opCat(f.type, f.catId)], f.catId || '')}${cSel('onde', f.type === 'inc' ? 'Entra em' : 'Pago com', opOnde(f.accountId).map(([a, b]) => [a, f.type === 'inc' && a[0] === 'c' ? b + ' (estorno)' : b]), f.onde, 'data-re')}</div>`;
  const rep = novo && ['exp', 'inc'].includes(f.type) ? `<details class="maisop" ${f.rep || f.notes ? 'open' : ''}><summary>Repetir, parcelar ou observação</summary>
    ${cSel('rep', 'Repetição', [['', 'Só desta vez'], ['fixo', 'Todo mês (entra no plano)'], ...(f.type === 'exp' ? [['parc', 'Parcelado']] : [])], f.rep || '', 'data-re')}${f.rep === 'parc' ? cTx('vezes', 'Número de parcelas (o valor acima é o total)', f.vezes || 2, 'type="number" min="2" max="72" inputmode="numeric"') : ''}${cTx('notes', 'Observação', f.notes)}</details>` : cTx('notes', 'Observação', f.notes);
  painel(novo ? 'Novo lançamento' : f.type === 'rend' ? 'Rendimento' : 'Editar lançamento', `${tipos}
    <label class="valor"><span>R$</span><input name="amount" data-din inputmode="numeric" value="${f.amount ? T.numBR(Math.abs(f.amount)) : ''}" placeholder="0,00" aria-label="Valor" autocomplete="off" ${novo && !f.semFoco ? 'autofocus' : ''}></label>
    ${f.type === 'rend' ? cSim('perda', 'Foi uma perda', f.amount < 0) : ''}
    ${cTx('desc', 'Descrição', f.desc, novo && f.type !== 'tr' ? 'data-sug maxlength="120"' : 'maxlength="120"')}<div id="sug"></div>
    ${onde}${cTx('date', 'Data', f.date, 'type="date"')}
    ${f.type === 'rend' || cartao ? '' : cSim('paid', f.type === 'inc' ? 'Já recebi' : f.type === 'tr' ? 'Já transferi' : 'Já paguei', f.paid)}
    ${rep}${f.inst ? `<p class="dica">Parcela ${f.inst}. Ao salvar, você escolhe se muda só esta ou as próximas também.</p>` : ''}${f.banco ? `<p class="dica">No banco: ${esc(f.banco)}</p>` : ''}`,
    d => salvaTx(f, d), novo ? '' : '<button type="button" class="bt perigo" data-act="exclui">Excluir</button>');
  S.form = f;
}
function lerForm() {
  const f = S.form, d = Object.fromEntries(new FormData($('#painel form')));
  Object.assign(f, { amount: dinheiro(d.amount) * (d.perda ? -1 : 1), desc: d.desc, date: d.date, notes: d.notes, semFoco: true });
  if (d.catId !== undefined) f.catId = d.catId || null;
  if (d.onde) f.onde = d.onde;
  if (d.de) f.accountId = d.de; if (d.para) f.toAccountId = d.para;
  if (d.rep !== undefined) f.rep = d.rep; if (d.vezes) f.vezes = +d.vezes;
  if ($('#painel [name=paid]')) f.paid = !!d.paid;
  return f;
}
function novoTx(o = {}) {
  const data = S.mes === K.mesDe(S.hoje) ? S.hoje : S.mes + '-01', dia = opDia();
  const card = S.aba === 'cartoes' && (S.card || S.D.config.cards[0]?.id);
  if (!dia.length) return aviso('Cadastre uma conta em Ajustes antes de lançar.');
  formTx({ type: 'exp', amount: 0, desc: '', date: data, catId: null, accountId: dia[0][0], toAccountId: opTodas().find(a => a[0] !== dia[0][0])?.[0], onde: card ? 'c:' + card : pref.get('onde') && opOnde().some(x => x[0] === pref.get('onde')) ? pref.get('onde') : 'a:' + dia[0][0], paid: data <= S.hoje, notes: '', rep: '', ...o });
}
function salvaTx(f) {
  lerForm();
  if (!f.amount) return 'Digite o valor.';
  if (!/^\d{4}-\d\d-\d\d$/.test(f.date)) return 'Escolha a data.';
  if (['exp', 'inc'].includes(f.type) && !f.catId) return 'Escolha a categoria.';
  if (f.type === 'tr' && (!f.toAccountId || f.accountId === f.toAccountId)) return 'Escolha duas contas diferentes.';
  const o = ['exp', 'inc'].includes(f.type) ? lerOnde(f.onde) : { cardId: null, accountId: f.accountId };
  const nomeCat = S.D.config.categories.find(c => c.id === f.catId)?.name;
  const base = { type: f.type, amount: f.amount, desc: f.desc.trim() || (f.type === 'tr' ? 'Transferência' : f.type === 'rend' ? 'Rendimento' : nomeCat), notes: f.notes || '', date: f.date, catId: ['exp', 'inc'].includes(f.type) ? f.catId : null, ...o, paid: o.cardId || f.type === 'rend' ? true : f.paid };
  if (f.type === 'tr') base.toAccountId = f.toAccountId;
  if (!f.id) {
    if (o.cardId || o.accountId) pref.set('onde', f.onde);
    if (f.rep === 'parc') {
      const n = Math.round(f.vezes); if (!(n >= 2 && n <= 72)) return 'Use de 2 a 72 parcelas.';
      const g = uid(), dia = +f.date.slice(8), m0 = K.mesDe(f.date);
      muda(D => K.parcelas(base.amount, n).forEach((v, i) => K.guardaTx(D, { ...base, id: uid(), amount: v, date: K.dataEm(K.somaMeses(m0, i), dia), group: g, inst: `${i + 1}/${n}`, paid: o.cardId ? true : i === 0 && base.paid, created: Date.now() + i })), `${n} parcelas lançadas`);
    } else if (f.rep === 'fixo') {
      const l = uid(), m = K.mesDe(f.date);
      muda(D => {
        D.config.plan.push({ id: l, name: base.desc, kind: f.type === 'inc' ? 'in' : 'out', day: +f.date.slice(8), catId: f.catId, accountId: o.accountId, cardId: o.cardId, toAccountId: null, vals: { [m]: base.amount } });
        if (base.paid) K.guardaTx(D, { ...base, id: uid(), planId: l, planMonth: m, created: Date.now() });
      }, 'Entrou no plano, todo mês');
    } else muda(D => K.guardaTx(D, { ...base, id: uid(), created: Date.now() }), 'Lançamento salvo');
    return;
  }
  const velho = txDe(f.id);
  const aplica = (t, so) => {
    const n = { ...t, ...base, date: so ? base.date : t.date, notes: so ? base.notes : t.notes, paid: so || o.cardId ? base.paid : t.paid };
    // a fatura fixada só vale enquanto a data e o cartão forem os mesmos
    if (n.inv && (n.cardId !== t.cardId || n.date !== t.date)) delete n.inv;
    if (n.type !== 'tr') delete n.toAccountId;
    return n;
  };
  if (velho.group && velho.inst) {
    escopo(velho, 'Mudar').then(l => { if (!l) return; muda(D => l.forEach(t => K.guardaTx(D, aplica(t, t.id === velho.id))), l.length > 1 ? `${l.length} parcelas alteradas` : 'Parcela alterada'); fecha(); });
    return false;
  }
  muda(D => K.guardaTx(D, aplica(velho, true)), 'Lançamento salvo');
}
async function escopo(t, verbo) {
  const g = K.todos(S.D).filter(x => x.group === t.group), n = parseInt(t.inst), prox = g.filter(x => parseInt(x.inst) >= n);
  const r = await pergunta(`${verbo} quais parcelas?`, '', [['uma', `Só a ${t.inst}`], ...(prox.length > 1 && prox.length < g.length ? [['prox', `Esta e as próximas (${prox.length})`]] : []), ['todas', `Todas (${g.length})`]]);
  return r === 'uma' ? [t] : r === 'prox' ? prox : r ? g : null;
}

/* ---------- plano ---------- */
function tick(id, m) {
  const l = S.D.config.plan.find(x => x.id === id), t = K.txPlano(S.D, id, m);
  if (t && t.paid) return muda(D => { const x = txDe(t.id); if (x.imp) { delete x.planId; delete x.planMonth; } else K.tiraTx(D, x.id); }, `${l.name}: desmarcado`);
  if (t) return muda(() => { txDe(t.id).paid = true; }, `${l.name}: marcado`);
  const v = K.valorPlano(l, m), vence = K.dataEm(m, l.day), ja = l.accountId && !l.cardId && vence <= K.conta(S.D, l.accountId).since;
  if (!v) return;
  const n = { id: uid(), type: l.kind === 'in' ? 'inc' : l.kind === 'inv' ? 'tr' : 'exp', amount: v, desc: l.name, notes: '', date: ja || l.cardId || vence <= S.hoje ? vence : S.hoje, catId: l.kind === 'inv' ? null : l.catId, accountId: l.cardId ? null : l.accountId, cardId: l.cardId || null, paid: true, planId: id, planMonth: m, created: Date.now() };
  if (l.kind === 'inv') n.toAccountId = l.toAccountId;
  if (ja) n.comp = true; // já estava dentro do saldo informado
  muda(D => K.guardaTx(D, n), `${l.name}: ${l.kind === 'in' ? 'recebido' : 'pago'}`);
}
function formPlano(l, kind) {
  const novo = !l; l ||= { kind, name: '', day: 5, vals: {}, accountId: opDia()[0]?.[0], cardId: null, catId: null, toAccountId: null };
  const inv = K.contasInv(S.D).map(a => [a.id, a.name]);
  if (l.kind === 'inv' && !inv.length) { aviso('Cadastre primeiro o investimento que vai receber o dinheiro.'); return formConta(null, 'inv'); }
  const v = K.valorPlano(l, S.mes), nomeM = T.mesLongo(S.mes).toLowerCase();
  painel(novo ? { in: 'Nova entrada', out: 'Nova conta fixa', inv: 'Guardar todo mês' }[l.kind] : l.name, `
    ${cTx('name', 'Nome', l.name, `maxlength="60" placeholder="${{ in: 'Salário', out: 'Aluguel', inv: 'Reserva' }[l.kind]}" ${novo ? 'autofocus' : ''}`)}
    <div class="par">${cDin('v', `Valor a partir de ${nomeM}`, v)}${cTx('day', 'Dia do vencimento', l.day, 'type="number" min="1" max="31" inputmode="numeric"')}</div>
    ${l.kind === 'inv' ? `<div class="par">${cSel('onde', 'Sai de', opDia(l.accountId).map(([a, b]) => ['a:' + a, b]), 'a:' + l.accountId)}${cSel('to', 'Vai para', inv, l.toAccountId || inv[0][0])}</div>`
      : `<div class="par">${cSel('catId', 'Categoria', opCat(l.kind === 'in' ? 'inc' : 'exp', l.catId), l.catId)}${cSel('onde', l.kind === 'in' ? 'Entra em' : 'Pago com', l.kind === 'in' ? opDia(l.accountId).map(([a, b]) => ['a:' + a, b]) : opOnde(l.accountId), l.cardId ? 'c:' + l.cardId : 'a:' + l.accountId)}</div>`}
    ${novo ? '' : `<p class="dica">Os valores de outros meses se ajustam direto na tabela.</p>`}`, d => {
    const x = dinheiro(d.v), day = numDia(d.day), o = lerOnde(d.onde);
    if (!d.name.trim()) return 'Dê um nome.'; if (!day) return 'O dia vai de 1 a 31.'; if (novo && !x) return 'Digite o valor.';
    muda(D => {
      const n = { ...l, name: d.name.trim(), day, catId: d.catId || null, toAccountId: d.to || null, ...o, vals: { ...l.vals } };
      if (novo) { n.id = uid(); n.vals = { [S.mes]: x }; D.config.plan.push(n); }
      else { if (x !== v) n.vals[S.mes] = x; D.config.plan = D.config.plan.map(y => y.id === n.id ? n : y); }
    }, 'Plano atualizado');
  }, novo ? '' : `<button type="button" class="bt perigo" data-act="tiraPlano" data-id="${l.id}">Remover</button>`);
}
const lerCel = s => { s = s.trim(); if (!s) return null; const v = Csv.numero(/^[\d.]+$/.test(s) && /\.\d{3}(\D|$)/.test(s) ? s.replace(/\./g, '') : s); return isFinite(v) ? K.r2(Math.abs(v)) : NaN; };
function celPlano(el) {
  const v = lerCel(el.value), { plano: id, m } = el.dataset;
  if (Number.isNaN(v)) { aviso('Digite só o número, como 1850 ou 109,90.'); return render(); }
  muda(D => {
    const l = D.config.plan.find(x => x.id === id), t = K.txPlano(D, id, m);
    if (t) { if (v) t.amount = v; return; } // já pago: corrige só o que foi pago neste mês
    delete l.vals[m];
    if (v !== null && v !== K.valorPlano(l, m)) l.vals[m] = v;
  });
}
function celFatura(el) {
  const v = lerCel(el.value), k = `${el.dataset.fatura}|${el.dataset.m}`;
  if (Number.isNaN(v)) { aviso('Digite só o número, como 1850 ou 109,90.'); return render(); }
  muda(D => { if (v === null) delete D.config.planInv[k]; else D.config.planInv[k] = v; });
}

/* ---------- cadastros ---------- */
const emUso = (campo, id) => K.todos(S.D).some(t => campo.some(c => t[c] === id)) || S.D.config.plan.some(l => campo.some(c => l[c] === id));
const cLogo = x => `<label class="cp">Logo (opcional)<input type="file" name="arq" accept="image/*"></label>${x?.logo ? cSim('semLogo', 'Remover a logo atual', false) : ''}`;
async function lerLogo(form, atual) {
  const a = form.arq?.files[0]; if (!a) return form.semLogo?.checked ? null : atual || null;
  const b = await createImageBitmap(a), c = document.createElement('canvas'), n = Math.min(b.width, b.height); c.width = c.height = 160;
  c.getContext('2d').drawImage(b, (b.width - n) / 2, (b.height - n) / 2, n, n, 0, 0, 160, 160); return c.toDataURL('image/webp', .85).startsWith('data:image/webp') ? c.toDataURL('image/webp', .85) : c.toDataURL('image/png');
}
function formConta(a, kind) {
  const novo = !a; a ||= { name: '', kind: kind || 'dia', icon: kind === 'inv' ? '🛟' : '🏦', initial: 0 };
  const s = novo ? 0 : K.saldo(S.D, a.id, S.hoje);
  painel(novo ? (a.kind === 'inv' ? 'Novo investimento' : 'Nova conta') : a.name, `<div class="par p1">${cTx('icon', 'Ícone', a.icon, 'maxlength="8"')}${cTx('name', 'Nome', a.name, 'maxlength="40"')}</div>
    ${novo ? cSel('kind', 'Tipo', [['dia', 'Dia a dia (conta, carteira, vale)'], ['inv', 'Investimento ou reserva']], a.kind) : ''}
    ${cDin('s', 'Saldo hoje', Math.abs(s))}${cSim('neg', 'O saldo está negativo', s < 0)}
    <p class="dica">Ao mudar o saldo, tudo o que venceu ou foi importado até hoje passa a ser considerado parte dele. Daqui em diante, o app calcula sozinho.</p>
    ${a.kind === 'inv' ? `<div class="par">${cDin('goal', 'Meta (opcional)', a.goal)}${cTx('goalDate', 'Prazo (opcional)', a.goalDate, 'type="month"')}</div>` : ''}${cLogo(a)}
    ${novo ? '' : cSim('arch', 'Arquivar (some das listas, mantém o histórico)', a.archived)}`, (d, form) => {
    if (!d.name.trim()) return 'Dê um nome à conta.';
    const alvo = dinheiro(d.s) * (d.neg ? -1 : 1);
    lerLogo(form, a.logo).then(logo => muda(D => {
      const n = { ...a, name: d.name.trim(), icon: d.icon.trim() || '🏦', logo, archived: !!d.arch };
      if (a.kind === 'inv' && d.goal !== undefined) { n.goal = dinheiro(d.goal) || null; n.goalDate = /^\d{4}-\d\d$/.test(d.goalDate) ? d.goalDate : null; }
      if (novo) { Object.assign(n, { id: uid(), kind: d.kind, initial: alvo, since: S.hoje }); D.config.accounts.push(n); }
      else { if (alvo !== s) { n.initial = K.r2(a.initial + alvo - s); n.since = S.hoje; } D.config.accounts = D.config.accounts.map(x => x.id === a.id ? n : x); }
    }, 'Conta salva')).catch(() => aviso('Não consegui ler essa imagem.'));
  }, novo ? '' : `<button type="button" class="bt perigo" data-act="tiraConta" data-id="${a.id}">Excluir</button>`);
}
function formCartao(c) {
  const novo = !c; c ||= { name: '', limit: 0, closeDay: '', dueDay: '', accountId: opDia()[0]?.[0], color: '#ff7a1a' };
  painel(novo ? 'Novo cartão' : c.name, `<div class="par p1"><label class="cp">Cor<input type="color" name="color" value="${c.color || '#ff7a1a'}"></label>${cTx('name', 'Nome', c.name, 'maxlength="40" placeholder="Nubank"')}</div>${cDin('limit', 'Limite', c.limit)}
    <div class="par">${cTx('closeDay', 'Dia do fechamento', c.closeDay, 'type="number" min="1" max="31" inputmode="numeric"')}${cTx('dueDay', 'Dia do vencimento', c.dueDay, 'type="number" min="1" max="31" inputmode="numeric"')}</div>
    ${cSel('accountId', 'Conta que paga a fatura', opDia(c.accountId), c.accountId)}${cLogo(c)}<p class="dica">No Nubank a fatura costuma fechar 7 dias antes do vencimento. Compra feita no dia do fechamento já entra na fatura seguinte.</p>`, (d, form) => {
    const closeDay = numDia(d.closeDay), dueDay = numDia(d.dueDay);
    if (!d.name.trim()) return 'Dê um nome ao cartão.'; if (!closeDay || !dueDay) return 'Informe os dias de fechamento e vencimento, de 1 a 31.'; if (!d.accountId) return 'Cadastre antes a conta que paga a fatura.';
    lerLogo(form, c.logo).then(logo => muda(D => {
      const n = { ...c, id: c.id || uid(), name: d.name.trim(), limit: dinheiro(d.limit), closeDay, dueDay, accountId: d.accountId, color: d.color, logo };
      if (novo) D.config.cards.push(n);
      else {
        // compras de faturas já pagas ficam onde estão, mesmo que os dias mudem
        for (const t of K.todos(D)) if (t.cardId === c.id && !t.inv && D.config.invoicePaid[`${c.id}|${K.faturaDe(t, c)}`]) t.inv = K.faturaDe(t, c);
        D.config.cards = D.config.cards.map(x => x.id === c.id ? n : x);
      }
    }, 'Cartão salvo')).catch(() => aviso('Não consegui ler essa imagem.'));
  }, novo ? '' : `<button type="button" class="bt perigo" data-act="tiraCartao" data-id="${c.id}">Excluir</button>`);
}
function formCat(c) {
  const novo = !c; c ||= { name: '', icon: '🏷️', kind: 'exp' };
  painel(novo ? 'Nova categoria' : c.name, `<div class="par p1">${cTx('icon', 'Emoji', c.icon, 'maxlength="8"')}${cTx('name', 'Nome', c.name, 'maxlength="40"')}</div>${novo ? cSel('kind', 'Tipo', [['exp', 'Despesa'], ['inc', 'Receita']], 'exp') : cSim('arch', 'Arquivar', c.archived)}`, d => {
    if (!d.name.trim()) return 'Dê um nome à categoria.';
    muda(D => { const n = { ...c, id: c.id || uid(), kind: d.kind || c.kind, name: d.name.trim(), icon: d.icon.trim() || '•', archived: !!d.arch }; if (novo) D.config.categories.push(n); else D.config.categories = D.config.categories.map(x => x.id === c.id ? n : x); }, 'Categoria salva');
  }, novo ? '' : `<button type="button" class="bt perigo" data-act="tiraCat" data-id="${c.id}">Excluir</button>`);
}
function formLimite(id) {
  const C = S.D.config, g = C.budgetGroups.find(x => x.id === id), sel = g ? g.catIds : id ? [id] : [], v = g ? g.limit : C.budgets[id] || 0;
  const preso = new Set([...C.budgetGroups.filter(x => x !== g).flatMap(x => x.catIds), ...Object.keys(C.budgets).filter(x => x !== id)]);
  const livres = C.categories.filter(c => c.kind === 'exp' && !c.archived && !preso.has(c.id));
  if (!livres.length) return aviso('Todas as categorias já têm limite. Toque em um deles para mudar.');
  painel(id ? 'Editar limite' : 'Novo limite', `${cDin('v', 'Teto por mês', v)}<fieldset class="cats"><legend>Categorias (marque mais de uma para somar)</legend>${livres.map(c => `<label class="chip"><input type="checkbox" name="cats" value="${c.id}" ${sel.includes(c.id) ? 'checked' : ''}>${esc(c.icon)} ${esc(c.name)}</label>`).join('')}</fieldset>${cTx('name', 'Nome, se somar várias', g?.name || '', 'maxlength="40" placeholder="Lazer e compras"')}`, (d, form) => {
    const cats = new FormData(form).getAll('cats'), x = dinheiro(d.v);
    if (!x) return 'Digite o teto.'; if (!cats.length) return 'Marque pelo menos uma categoria.';
    muda(D => {
      delete D.config.budgets[id]; D.config.budgetGroups = D.config.budgetGroups.filter(y => y.id !== id);
      if (cats.length === 1) D.config.budgets[cats[0]] = x;
      else D.config.budgetGroups.push({ id: g?.id || uid(), name: d.name.trim() || cats.map(k => D.config.categories.find(c => c.id === k).name).join(' + ').slice(0, 40), catIds: cats, limit: x });
    }, 'Limite salvo');
  }, id ? `<button type="button" class="bt perigo" data-act="tiraLimite" data-id="${id}">Remover</button>` : '');
}
function formFatura(id, m) {
  const c = K.cartao(S.D, id), f = K.fatura(S.D, c, m, S.hoje);
  if (f.pago || !(f.total > 0)) return;
  painel(`Pagar fatura ${c.name}`, `${cDin('v', 'Valor', f.total)}<div class="par">${cTx('date', 'Data', S.hoje, 'type="date"')}${cSel('conta', 'Conta', opDia(c.accountId), c.accountId)}</div>`, d => {
    const v = dinheiro(d.v); if (!v) return 'Digite o valor.'; if (!d.date) return 'Escolha a data.';
    muda(D => { D.config.invoicePaid[`${id}|${m}`] = { accountId: d.conta, date: d.date, amount: v }; }, 'Fatura paga');
  });
}
function atualizaInv() {
  const cs = K.contasInv(S.D).filter(a => !a.archived);
  painel('Atualizar saldos', `<p class="dica">Digite o saldo que o banco mostra hoje. A diferença entra como rendimento.</p>${cs.map(a => cDin('s-' + a.id, esc(a.name), K.saldo(S.D, a.id, S.hoje))).join('')}`, d => {
    let n = 0;
    muda(D => { for (const a of cs) { const r = K.r2(dinheiro(d['s-' + a.id]) - K.saldo(D, a.id, S.hoje)); if (r) { n++; K.guardaTx(D, { id: uid(), type: 'rend', amount: r, desc: 'Rendimento', notes: '', date: S.hoje, catId: null, accountId: a.id, cardId: null, paid: true, created: Date.now() }); } } }, 'Saldos atualizados');
  });
}
function filtros() {
  const F = S.F, g = (n, t, ops) => ops.length ? `<fieldset class="cats"><legend>${t}</legend>${ops.map(([v, r]) => `<label class="chip"><input type="checkbox" name="${n}" value="${v}" ${F[n].includes(v) ? 'checked' : ''}>${esc(r)}</label>`).join('')}</fieldset>` : '';
  painel('Filtros', g('tipo', 'Tipo', [['exp', 'Despesas'], ['inc', 'Receitas'], ['tr', 'Transferências'], ['rend', 'Rendimentos']]) + g('rep', 'Repetição', [['fixo', 'Fixos'], ['parc', 'Parcelados'], ['avulso', 'Avulsos']]) + g('onde', 'Contas e cartões', [...opTodas(), ...S.D.config.cards.map(c => [c.id, c.name])]) + g('cat', 'Categorias', S.D.config.categories.map(c => [c.id, `${c.icon} ${c.name}`])), (d, form) => {
    const fd = new FormData(form); S.F = { ...semF(), tipo: fd.getAll('tipo'), rep: fd.getAll('rep'), onde: fd.getAll('onde'), cat: fd.getAll('cat') }; render();
  }, '<button type="button" class="bt" data-act="limpaF">Limpar</button>');
  $('#painel footer .forte').textContent = 'Aplicar';
}

/* ---------- arquivos ---------- */
const escolhe = (accept, multi) => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multi; i.onchange = () => ok([...i.files]); i.click(); });
function baixa(nome, texto, tipo) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([texto], { type: tipo })); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
async function importar() { S.fila = await escolhe('.csv,text/csv', true); proximoCsv(); }
async function proximoCsv() {
  const a = S.fila.shift(); if (!a) return;
  const texto = await a.text(), l = Csv.lerCSV(texto), tipo = l.length && Csv.tipoArquivo(l[0]), D = S.D;
  if (!tipo) { aviso(`${a.name}: não reconheci as colunas. Use o CSV de fatura ou de extrato do Nubank.`); return S.fila.length && proximoCsv(); }
  if (tipo === 'fatura') {
    if (!D.config.cards.length) { S.fila = []; aviso('Cadastre o cartão antes de importar a fatura.'); return formCartao(); }
    const inv = Csv.mesDaFatura(a.name) || S.mes;
    painel('Importar fatura', `<p class="dica">${esc(a.name)}</p>${cSel('card', 'Cartão', D.config.cards.map(c => [c.id, c.name]), S.card || D.config.cards[0].id)}${cTx('inv', 'Mês em que a fatura vence', inv, 'type="month"')}`, d => { if (!d.inv) return 'Escolha o mês.'; previa(a.name, texto, { cardId: d.card, inv: d.inv }); return false; });
  } else {
    const inv = K.contasInv(D).map(x => [x.id, x.name]);
    painel('Importar extrato', `<p class="dica">${esc(a.name)}</p>${cSel('conta', 'Conta', opDia(), opDia()[0]?.[0])}${inv.length ? cSel('guard', 'Caixinhas e aplicações vão para', inv, inv[0][0]) : '<p class="dica">Sem investimento cadastrado, as movimentações de Caixinha ficam de fora.</p>'}`, d => { previa(a.name, texto, { accountId: d.conta, invId: d.guard }); return false; });
  }
  $('#painel footer .forte').textContent = 'Conferir';
}
function previa(nome, texto, destino) {
  const P = Csv.preparar(S.D, nome, texto, destino, uid), n = e => P.rows.filter(r => r.est === e).length, novos = P.rows.filter(r => r.est === 'novo');
  const comp = P.rows.filter(r => r.comp && ['novo', 'conferido'].includes(r.est)).length, op = { exp: opCat('exp'), inc: opCat('inc') };
  const lin = (r, i) => `<div class="imp"><label><input type="checkbox" data-imp="${i}" checked aria-label="Importar ${esc(r.desc)}"><span class="tx"><b>${esc(r.desc)}${r.inst ? ` <i>${r.inst}</i>` : ''}</b><small>${T.dataCurta(r.d)}${r.planId ? ', do plano' : ''}</small></span><span class="v ${r.entra ? 'pos' : ''}">${r.entra ? '+' : ''}${T.reais(r.v)}</span></label>${r.fatura || r.guard ? '' : `<select data-impcat="${i}" aria-label="Categoria de ${esc(r.desc)}">${op[r.entra && P.tipo === 'extrato' ? 'inc' : 'exp'].map(([a, b]) => `<option value="${a}" ${a === r.catId ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`}</div>`;
  painel('Conferir importação', `<dl class="conta-mes"><div><dt>Novos</dt><dd>${novos.length}</dd></div><div><dt>Batem com o que você já lançou</dt><dd>${n('conferido')}</dd></div><div><dt>Já importados antes</dt><dd>${n('repetido')}</dd></div><div><dt>Não são gasto</dt><dd>${n('ignorado')}</dd></div></dl>
    ${comp ? `<p class="dica">${comp} são de ${T.dataCurta(P.corte)} ou antes, data em que você informou o saldo. Entram no histórico sem mudar o saldo de hoje.</p>` : ''}${P.antiga ? '<p class="dica">Esta fatura venceu antes de você informar o saldo da conta, então entra como já paga.</p>' : ''}
    ${novos.some(r => r.inst) ? '<p class="dica">As parcelas que faltam entram nas próximas faturas.</p>' : ''}
    ${P.rows.map((r, i) => r.est === 'novo' ? lin(r, i) : '').join('')}`, (d, form) => {
    if (!novos.length && !n('conferido')) { setTimeout(proximoCsv); return; }
    form.querySelectorAll('[data-imp]').forEach(c => { if (!c.checked) P.rows[c.dataset.imp].fora = true; });
    form.querySelectorAll('[data-impcat]').forEach(c => { P.rows[c.dataset.impcat].catId = c.value; });
    let r; const antes = structuredClone(S.D); r = Csv.aplicar(S.D, P, uid, K.guardaTx); marca();
    if (P.inv) { S.mes = P.inv; S.card = P.cardId; }
    render(); aviso(`${r.novos} importados, ${r.conf} conferidos`, () => { S.D = antes; marca(); render(); aviso('Importação desfeita'); });
    if (S.fila.length) setTimeout(proximoCsv);
  });
  $('#painel footer .forte').textContent = novos.length || n('conferido') ? 'Importar' : 'Fechar';
}
async function restaurar() {
  const [a] = await escolhe('.json,application/json'); if (!a) return;
  try {
    const D = K.confere(JSON.parse(await a.text()));
    if (S.D && !await conf('Trocar tudo pelo backup?', `O backup tem ${K.todos(D).length} lançamentos e foi salvo em ${quando(D.savedAt)}. Os dados atuais deste aparelho serão substituídos.`, 'Trocar')) return;
    const antes = S.D; S.D = D; marca(); render(); aviso(D.recusados ? `Backup restaurado. ${D.recusados} itens inválidos ficaram de fora.` : 'Backup restaurado', antes && (() => { S.D = antes; marca(); render(); }));
  } catch (e) { aviso(e instanceof SyntaxError ? 'Este arquivo não é um backup válido.' : e.message); }
}
function exportaCsv() {
  const D = S.D, seg = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const nome = { exp: 'Despesa', inc: 'Receita', tr: 'Transferência', rend: 'Rendimento' };
  const l = K.todos(D).sort((a, b) => a.date < b.date ? -1 : 1).map(t => [t.date, nome[t.type], seg(t.desc), String(t.amount).replace('.', ','), seg(D.config.categories.find(c => c.id === t.catId)?.name), seg(t.cardId ? K.cartao(D, t.cardId)?.name : K.conta(D, t.accountId)?.name), seg(K.conta(D, t.toAccountId)?.name), t.inst || '', t.cardId ? K.faturaDe(t, K.cartao(D, t.cardId)) : '', t.paid ? 'sim' : 'não', seg(t.notes)].join(';'));
  baixa(`bolso-lancamentos-${S.hoje}.csv`, '\ufeff' + ['Data;Tipo;Descrição;Valor;Categoria;Conta ou cartão;Destino;Parcela;Fatura;Pago;Observação', ...l].join('\r\n'), 'text/csv');
}

/* ---------- toques ---------- */
const A = {
  mes: e => { const n = +e.dataset.n; S.mes = n ? K.somaMeses(S.mes, n) : K.mesDe(S.hoje); S.sel = {}; render(); },
  novo: () => novoTx(), edit: e => { const t = txDe(e.dataset.id); formTx({ ...t, onde: t.cardId ? 'c:' + t.cardId : 'a:' + t.accountId }); },
  tipoTx: e => { const f = lerForm(); if (f.type !== e.dataset.v) { f.type = e.dataset.v; f.catId = null; f.rep = ''; } formTx(f); },
  sugere: e => { const t = txDe(e.dataset.id), f = lerForm(); Object.assign(f, { desc: t.desc, catId: t.catId, onde: t.cardId ? 'c:' + t.cardId : 'a:' + t.accountId, type: t.type }); if (!f.amount) f.amount = t.amount; formTx(f); },
  exclui: async () => {
    const t = txDe(S.form.id); let l = [t];
    if (t.group && t.inst) { l = await escopo(t, 'Excluir'); if (!l) return; }
    fecha(); muda(D => l.forEach(x => K.tiraTx(D, x.id)), l.length > 1 ? `${l.length} parcelas excluídas` : 'Lançamento excluído');
  },
  pagarTx: e => muda(() => { const t = txDe(e.dataset.id); t.paid = true; if (t.date > S.hoje) { const n = { ...t, date: S.hoje }; K.guardaTx(S.D, n); } }, 'Marcado como pago'),
  quitar: e => { const { tipo, id, m } = e.dataset; if (tipo === 'plano') tick(id, m); else if (tipo === 'tx') A.pagarTx(e); else formFatura(id, m); },
  tick: e => tick(e.dataset.id, e.dataset.m),
  edPlano: e => formPlano(S.D.config.plan.find(l => l.id === e.dataset.id), e.dataset.kind),
  tiraPlano: async e => {
    const id = e.dataset.id, l = S.D.config.plan.find(x => x.id === id), usado = K.todos(S.D).some(t => t.planId === id);
    const r = usado ? await pergunta(`Remover ${l.name}?`, '<p>O que já foi pago continua nos lançamentos.</p>', [['fim', `Encerrar em ${T.mesLongo(S.mes).toLowerCase()}, mantendo o histórico`], ['tudo', 'Remover a linha inteira', 'perigo']]) : 'tudo';
    if (!r) return; fecha();
    muda(D => {
      if (r === 'fim') { const x = D.config.plan.find(y => y.id === id); for (const k of Object.keys(x.vals)) if (k >= S.mes) delete x.vals[k]; x.vals[S.mes] = 0; return; }
      D.config.plan = D.config.plan.filter(x => x.id !== id); for (const t of K.todos(D)) if (t.planId === id) { delete t.planId; delete t.planMonth; }
    }, r === 'fim' ? 'Encerrado' : 'Removido do plano');
  },
  verConta: e => { S.F = { ...semF(), onde: [e.dataset.id] }; vai('lanc'); }, verCat: e => { S.F = { ...semF(), cat: [e.dataset.id] }; vai('lanc'); },
  verCartao: e => { S.card = e.dataset.id; if (e.dataset.m) S.mes = e.dataset.m; vai('cartoes'); }, card: e => { S.card = e.dataset.id; render(); },
  reabrir: async e => { if (await conf('Reabrir a fatura?', 'O pagamento sai do saldo da conta e a fatura volta a ficar em aberto.', 'Reabrir')) muda(D => { delete D.config.invoicePaid[`${e.dataset.id}|${S.mes}`]; }, 'Fatura reaberta'); },
  edConta: e => formConta(K.conta(S.D, e.dataset.id), e.dataset.kind), edCartao: e => formCartao(K.cartao(S.D, e.dataset.id)), edCat: e => formCat(S.D.config.categories.find(c => c.id === e.dataset.id)), edLimite: e => formLimite(e.dataset.id),
  tiraConta: e => { const id = e.dataset.id; if (emUso(['accountId', 'toAccountId'], id) || S.D.config.cards.some(c => c.accountId === id) || Object.values(S.D.config.invoicePaid).some(p => p.accountId === id)) return aviso('Esta conta está em uso. Marque Arquivar para tirá-la das listas.'); fecha(); muda(D => { D.config.accounts = D.config.accounts.filter(a => a.id !== id); }, 'Conta excluída'); },
  tiraCartao: e => { const id = e.dataset.id; if (emUso(['cardId'], id)) return aviso('Este cartão tem compras ou fixos ligados a ele e não pode ser excluído.'); fecha(); muda(D => { D.config.cards = D.config.cards.filter(a => a.id !== id); for (const o of [D.config.invoicePaid, D.config.planInv]) for (const k of Object.keys(o)) if (k.startsWith(id + '|')) delete o[k]; }, 'Cartão excluído'); },
  tiraCat: e => { const id = e.dataset.id; if (emUso(['catId'], id) || S.D.config.budgets[id] || S.D.config.budgetGroups.some(g => g.catIds.includes(id))) return aviso('Esta categoria está em uso. Marque Arquivar para tirá-la das listas.'); fecha(); muda(D => { D.config.categories = D.config.categories.filter(a => a.id !== id); }, 'Categoria excluída'); },
  tiraLimite: e => { fecha(); muda(D => { delete D.config.budgets[e.dataset.id]; D.config.budgetGroups = D.config.budgetGroups.filter(g => g.id !== e.dataset.id); }, 'Limite removido'); },
  aportar: () => novoTx({ type: 'tr', desc: 'Aporte', toAccountId: K.contasInv(S.D)[0].id }), resgatar: () => novoTx({ type: 'tr', desc: 'Resgate', accountId: K.contasInv(S.D)[0].id, toAccountId: opDia()[0]?.[0] }), atualizaInv,
  ler: e => { S.sel[e.dataset.g] = +e.dataset.i; const y = scrollY; render(); scrollTo(0, y); },
  filtros, limpaF: () => { S.F = semF(); S.busca = ''; fecha(); render(); },
  pendTudo: () => { S.pendTudo = !S.pendTudo; render(); }, ocultar: () => { S.oculto = !S.oculto; pref.set('oculto', S.oculto ? '1' : ''); render(); },
  fecha, desfazer: () => { const f = S.volta; S.volta = null; $('#aviso').classList.remove('vis'); f?.(); },
  comecar: () => { S.D = K.padrao(hoje()); marca(); render(); navigator.storage?.persist?.(); },
  sync: () => S.driveOk ? sincroniza(false) : aviso(S.estadoSync().texto), desconectar: () => { Drive.sair(); S.conectou = false; S.sync = {}; S.pendente = true; pref.set('drive', ''); grava(); render(); },
  importar, restaurar, csv: exportaCsv, backup: () => { S.D.savedAt ||= new Date().toISOString(); baixa(`bolso-backup-${S.hoje}.json`, JSON.stringify(S.D), 'application/json'); },
  apagar: async () => {
    if (!await conf('Apagar os dados deste aparelho?', S.conectou ? `${S.pendente ? 'Há alterações que ainda não foram para o Drive e serão perdidas. ' : ''}O arquivo no Drive continua lá.` : 'Você não está conectado ao Drive. Sem um backup baixado, não há como recuperar.', 'Apagar')) return;
    Drive.sair(); S.D = null; S.sync = {}; S.pendente = false; S.conectou = false; S.nome = ''; ['drive', 'nome', 'onde'].forEach(k => pref.set(k, '')); clearTimeout(tSync); await grava(); vai('inicio');
  },
  procurar: async () => { const r = await navigator.serviceWorker?.getRegistration(); if (!r) return aviso('Disponível no app publicado.'); await r.update().catch(() => {}); if (!r.waiting && !r.installing) aviso('Você já está na versão mais recente.'); },
  atualizar: () => { S.trocando = true; S.espera?.postMessage('trocar'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) A[b.dataset.act]?.(b); else if (e.target.id === 'painel') fecha(); });
document.addEventListener('input', e => {
  const el = e.target;
  if ('din' in el.dataset) { const v = dinheiro(el.value.slice(0, 16)); el.value = v || /0/.test(el.value) ? T.numBR(v) : ''; }
  if (el.id === 'busca') { S.busca = el.value; $('#listaTx').innerHTML = T.listaTx(S); $('#buscaTudoL').hidden = !S.busca; }
  if ('sug' in el.dataset) {
    const q = Csv.norm(el.value), v = new Set();
    const l = q.length < 2 ? [] : K.todos(S.D).filter(t => t.type === S.form.type && !t.inst && Csv.norm(t.desc).includes(q)).sort((a, b) => b.created - a.created).filter(t => !v.has(Csv.norm(t.desc)) && v.add(Csv.norm(t.desc))).slice(0, 5);
    $('#sug').innerHTML = l.map(t => `<button type="button" class="chip" data-act="sugere" data-id="${t.id}">${esc(t.desc)}<small>${T.reais(t.amount)}</small></button>`).join('');
  }
});
document.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if (d.plano) celPlano(el); else if (d.fatura) celFatura(el);
  else if (d.cfg) muda(D => { D.config[d.cfg] = el.type === 'checkbox' ? el.checked : ['estN', 'soonDays'].includes(d.cfg) ? +el.value : el.value; });
  else if (el.id === 'tema') { S.tema = el.value; pref.set('tema', S.tema); render(); }
  else if (el.id === 'buscaTudo') { S.buscaTudo = el.checked; $('#listaTx').innerHTML = T.listaTx(S); }
  else if ('re' in d && $('#painel').open) formTx(lerForm());
});
document.addEventListener('focusin', e => { if (e.target.matches('.cel')) e.target.select(); });
document.addEventListener('keydown', e => {
  if (e.target.matches('.cel') && ['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault(); const l = [...document.querySelectorAll(`.cel[data-m="${e.target.dataset.m}"]`)], i = l.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1), el = l[i], s = el && (el.dataset.plano ? `[data-plano="${el.dataset.plano}"]` : `[data-fatura="${el.dataset.fatura}"]`);
    e.target.blur(); if (s) document.querySelector(`.cel${s}[data-m="${e.target.dataset.m}"]`)?.focus();
  } else if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && S.D && !e.target.matches('input,select,textarea') && !document.querySelector('dialog[open]')) { e.preventDefault(); novoTx(); }
});

/* ---------- início ---------- */
addEventListener('hashchange', rota);
addEventListener('online', () => sincroniza(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (tGrava) grava(); return; }
  if (S.hoje !== hoje() && !$('#painel').open) render();
  sincroniza(true); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
});
addEventListener('pagehide', () => tGrava && grava());
canal?.addEventListener('message', async () => { if (!tGrava) { await carrega(); if (!$('#painel').open) render(); } });
async function carrega() {
  const [d, s] = [await kv('readonly', o => o.get('data')), await kv('readonly', o => o.get('sync'))];
  S.D = d ? K.confere(d) : null; const { pendente, ...r } = s || {}; S.sync = r; S.pendente = !!pendente;
}
function registraSw() {
  if (!('serviceWorker' in navigator) || DEMO || !location.protocol.startsWith('http')) return;
  const avisa = w => { S.espera = w; const a = $('#aviso'); clearTimeout(tAviso); a.innerHTML = '<span>Nova versão disponível</span><button data-act="atualizar">Atualizar</button>'; a.classList.add('vis'); };
  navigator.serviceWorker.addEventListener('controllerchange', async () => { if (S.trocando) { if (tGrava) await grava(); location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => {
    if (r.waiting && navigator.serviceWorker.controller) avisa(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) avisa(w); }); });
    setInterval(() => r.update().catch(() => {}), 18e5);
  }).catch(() => {});
}
(async () => {
  if (self !== top && !DEMO) { document.body.textContent = 'O Bolso não abre dentro de outra página.'; return; }
  try { if (DEMO) S.D = K.confere(demo(S.hoje)); else await carrega(); }
  catch (e) { $('#tela').innerHTML = `<div class="vazio"><p>Não consegui abrir os dados deste aparelho. ${esc(e.message)}</p></div>`; return; }
  rota(); registraSw(); if (S.driveOk) Drive.preparar();
})();
