// Leitura dos CSV do Nubank (fatura e extrato) e conferência com o que já foi lançado à mão.
import { r2, mesDe, somaMeses, difDias, todos, cartao, conta, contasInv, faturaDe, vencimento, dataEm, valorPlano, txPlano } from './calc.js';

export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function lerCSV(texto) {
  texto = texto.replace(/^\ufeff/, '');
  const cab = texto.split('\n', 1)[0], sep = (cab.match(/;/g) || []).length > (cab.match(/,/g) || []).length ? ';' : ',';
  const out = []; let l = [], c = '', q = false;
  for (let i = 0; i < texto.length; i++) {
    const x = texto[i];
    if (q) { if (x === '"') { if (texto[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === sep) { l.push(c); c = ''; }
    else if (x === '\n') { l.push(c.replace(/\r$/, '')); out.push(l); l = []; c = ''; }
    else c += x;
  }
  if (c || l.length) { l.push(c.replace(/\r$/, '')); out.push(l); }
  return out.filter(r => r.some(v => v.trim()));
}
export function numero(s) {
  s = String(s || '').replace(/[R$\s]/g, '');
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return s === '' ? NaN : Number(s);
}
export function tipoArquivo(cab) {
  const c = cab.map(norm);
  if (['date', 'title', 'amount'].every(x => c.includes(x))) return 'fatura';
  if (['data', 'valor', 'descricao'].every(x => c.includes(x))) return 'extrato';
  return null;
}
export function mesDaFatura(nome) {
  let m = nome.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}`;
  m = nome.match(/(\d{2})[-_](\d{2})[-_](\d{4})/); return m ? `${m[3]}-${m[2]}` : null;
}
const RP = /\s*-?\s*parcela\s+(\d{1,2})\/(\d{1,2})\s*$/i;
export const lerParcela = t => { const m = t.match(RP); return m && +m[1] >= 1 && +m[2] > 1 && +m[1] <= +m[2] ? { n: +m[1], de: +m[2] } : null; };
const limpa = t => t.replace(RP, '').replace(/\s{2,}/g, ' ').trim();
export const chaveNome = t => norm(limpa(t || '')).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const slug = t => chaveNome(t).replace(/ /g, '-').slice(0, 24) || 'x';

// Palavra no nome do estabelecimento → categoria padrão
const REGRAS = [
  ['mercado', /mercado(?!.?livre|.?pago)|supermerc|atacad|assai|carrefour|hortifruti|sacolao|pao de acucar|sams club|oxxo/],
  ['restaurante', /ifood|ifd|rappi|restaur|lanch|pizza|burger|padaria|cafe|sushi|churras|mc ?donald|bar |acai|confeitaria/],
  ['transporte', /uber|99 ?app|99 ?pop|posto|combust|estaciona|sem parar|pedagio|metro|shell|ipiranga|autopass|veloe/],
  ['assinatura', /netflix|spotify|prime|disney|hbo|max|youtube|google|apple|icloud|openai|claude|anthropic|chatgpt|microsoft|globoplay|notion/],
  ['saude', /drog|farmac|raia|hospital|clinica|laborat|odonto|dentista|academia|smart ?fit|wellhub|gympass/],
  ['casa', /enel|cpfl|sabesp|comgas|energia|condom|aluguel|imobil|leroy|telha|claro|vivo|tim |internet|madeira/],
  ['compras', /amazon|mercado.?livre|mercadolivre|shopee|magalu|magazine|aliexpress|shein|renner|kabum|pichau|terabyte/],
  ['lazer', /steam|playstation|xbox|cinema|ingresso|sympla|faceit|riot|show|hotel|airbnb|booking|latam|azul|gol /],
  ['educacao', /curso|udemy|alura|coursera|livraria|escola|faculdade|facens/]
];
export function sugereCategoria(D, nome, entra) {
  const k = chaveNome(nome), kind = entra ? 'inc' : 'exp';
  const iguais = todos(D).filter(t => t.catId && (chaveNome(t.banco) === k || chaveNome(t.desc) === k) && (t.type === 'inc') === entra);
  if (k && iguais.length) return iguais.sort((a, b) => b.created - a.created)[0].catId;
  const tem = id => D.config.categories.some(c => c.id === id && c.kind === kind && !c.archived);
  if (entra) { if (/salario|folha/.test(k) && tem('salario')) return 'salario'; return tem('outrasrec') ? 'outrasrec' : D.config.categories.find(c => c.kind === 'inc')?.id || null; }
  for (const [id, re] of REGRAS) if (re.test(k + ' ') && tem(id)) return id;
  return tem('outros') ? 'outros' : D.config.categories.find(c => c.kind === 'exp')?.id || null;
}

function lerExtrato(desc) {
  const p = desc.split(' - ').map(x => x.trim()), n = norm(desc);
  if (/^pagamento (de|da) fatura/.test(n)) return { que: 'fatura' };
  if (/^(aplicacao|dinheiro guardado|resgate|dinheiro resgatado)/.test(n) || /caixinha/.test(n)) return { que: 'caixinha' };
  if (/^(transferencia|pix|pagamento de boleto|compra no debito|debito automatico)/.test(n) && p[1]) return { que: 'mov', nome: p[1] };
  return { que: 'mov', nome: p[0] };
}

/* Monta a prévia. Cada linha recebe um estado:
   novo      vai virar lançamento
   conferido bate com algo já lançado; só recebe a marca do banco
   repetido  já tinha sido importado
   ignorado  não é gasto nem receita */
export function preparar(D, nome, texto, destino, uid) {
  const linhas = lerCSV(texto), tipo = linhas.length && tipoArquivo(linhas[0]);
  if (!tipo) throw new Error('Não reconheci as colunas. Use a fatura (date, title, amount) ou o extrato (Data, Valor, Identificador, Descrição) exportados do Nubank em CSV.');
  const cab = linhas[0].map(norm), ix = n => cab.indexOf(n), rows = [];
  const base = todos(D), imps = new Set(base.map(t => t.imp).filter(Boolean)), usados = new Set(), cont = {}, planoUsado = new Set();
  for (const p of Object.values(D.config.invoicePaid)) for (const i of p.imps || []) imps.add(i);
  const vez = k => (cont[k] = (cont[k] || 0) + 1);

  const casaPlano = (data, valor, nomeB, entra, filtro) => {
    for (const l of D.config.plan) {
      if ((l.kind === 'in') !== entra || l.kind === 'inv' || !filtro(l)) continue;
      for (const m of [mesDe(data), somaMeses(mesDe(data), -1), somaMeses(mesDe(data), 1)]) {
        const v = valorPlano(l, m), k = l.id + m;
        if (!(v > 0) || planoUsado.has(k) || txPlano(D, l.id, m)) continue;
        const dif = Math.abs(v - valor) / v, d = Math.abs(difDias(dataEm(m, l.day), data)), a = chaveNome(l.name), b = chaveNome(nomeB);
        const nomeBate = a.length > 3 && b.length > 3 && (b.includes(a) || a.includes(b));
        if ((nomeBate && dif <= .3 && d <= 12) || (dif <= .005 && d <= 4)) { planoUsado.add(k); return { planId: l.id, planMonth: m, desc: l.name, catId: l.catId }; }
      }
    }
    return null;
  };

  if (tipo === 'fatura') {
    const c = cartao(D, destino.cardId), inv = destino.inv, corte = conta(D, c.accountId).since;
    const antiga = vencimento(c, inv) <= corte;
    const dados = linhas.slice(1).map(r => ({ d: (r[ix('date')] || '').trim(), t: (r[ix('title')] || '').trim(), v: numero(r[ix('amount')]) }))
      .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && isFinite(x.v));
    for (const x of dados) {
      const val = r2(Math.abs(x.v)), k = `f|${c.id}|${x.d}|${chaveNome(x.t)}|${lerParcela(x.t)?.n || 0}|${x.v}`, imp = `${k}|${vez(k)}`;
      const row = { imp, d: x.d, banco: x.t, desc: limpa(x.t) || x.t, v: val, entra: x.v < 0 };
      rows.push(row);
      if (x.v < 0 && /pagamento (recebido|em )/i.test(x.t)) { row.est = 'ignorado'; row.motivo = 'Pagamento da fatura anterior'; continue; }
      if (imps.has(imp)) { row.est = 'repetido'; continue; }
      const p = x.v > 0 && lerParcela(x.t);
      const livre = t => !t.imp && !usados.has(t.id) && t.cardId === c.id && (t.type === 'inc') === x.v < 0;
      if (p) {
        row.inst = `${p.n}/${p.de}`;
        const acha = base.filter(t => livre(t) && t.inst === row.inst && faturaDe(t, c) === inv && Math.abs(t.amount - val) <= Math.max(.05, val * .01));
        const t = acha.find(t => chaveNome(t.banco || t.desc) === chaveNome(x.t)) || acha[0];
        if (t) { usados.add(t.id); Object.assign(row, { est: 'conferido', alvo: t.id, desc: t.desc }); continue; }
        row.group = `p-${slug(x.t)}-${uid()}`;
      } else {
        const t = base.filter(t => livre(t) && !t.inst && Math.abs(t.amount - val) < .005 && Math.abs(difDias(t.date, x.d)) <= 4)
          .sort((a, b) => Math.abs(difDias(a.date, x.d)) - Math.abs(difDias(b.date, x.d)))[0];
        if (t) { usados.add(t.id); Object.assign(row, { est: 'conferido', alvo: t.id, desc: t.desc }); continue; }
        if (x.v > 0) Object.assign(row, casaPlano(x.d, val, x.t, false, l => l.cardId === c.id));
      }
      row.est = 'novo'; row.catId ||= sugereCategoria(D, x.t, false);
    }
    return { tipo, nome, rows, cardId: c.id, inv, antiga, corte };
  }

  const a = conta(D, destino.accountId), guard = conta(D, destino.invId) || contasInv(D).find(x => !x.archived);
  for (const r of linhas.slice(1)) {
    const m = (r[ix('data')] || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/), v = numero(r[ix('valor')]), desc = (r[ix('descricao')] || '').trim(), ident = (r[ix('identificador')] || '').trim();
    if (!m || !isFinite(v) || !v) continue;
    const d = `${m[3]}-${m[2]}-${m[1]}`, val = r2(Math.abs(v)), e = lerExtrato(desc);
    // o mesmo identificador pode aparecer em um par de ida e volta, por isso o valor entra na marca
    const k = `e|${a.id}|${ident || d + chaveNome(desc)}|${v}`, imp = `${k}|${vez(k)}`;
    const row = { imp, d, banco: desc.slice(0, 120), desc: e.nome || desc, v: val, entra: v > 0, comp: d <= a.since };
    rows.push(row);
    if (imps.has(imp)) { row.est = 'repetido'; continue; }
    const livre = t => !t.imp && !usados.has(t.id) && !t.cardId && Math.abs(t.amount - val) < .005 && Math.abs(difDias(t.date, d)) <= 4;
    if (e.que === 'fatura') {
      const cs = D.config.cards.filter(c => c.accountId === a.id);
      if (!cs.length) { row.est = 'ignorado'; row.motivo = 'Pagamento de fatura (nenhum cartão ligado a esta conta)'; continue; }
      let best = null;
      for (const c of cs) for (const mm of [somaMeses(mesDe(d), -1), mesDe(d), somaMeses(mesDe(d), 1)]) {
        const q = Math.abs(difDias(vencimento(c, mm), d)); if (!best || q < best.q) best = { c, mm, q };
      }
      const p = D.config.invoicePaid[`${best.c.id}|${best.mm}`];
      row.fatura = `${best.c.id}|${best.mm}`; row.desc = `Fatura ${best.c.name}`;
      row.est = p && !(p.imps || []).length && Math.abs(p.amount - val) < .005 ? 'conferido' : 'novo';
      continue;
    }
    if (e.que === 'caixinha') {
      if (!guard) { row.est = 'ignorado'; row.motivo = 'Caixinha (cadastre uma conta de investimento para registrar)'; continue; }
      row.guard = guard.id; row.desc = v < 0 ? `Guardado em ${guard.name}` : `Resgate de ${guard.name}`;
      const t = base.find(t => t.type === 'tr' && livre(t) && (v < 0 ? t.accountId : t.toAccountId) === a.id);
      if (t) { usados.add(t.id); Object.assign(row, { est: 'conferido', alvo: t.id, desc: t.desc }); } else row.est = 'novo';
      continue;
    }
    const t = base.find(t => livre(t) && (t.type === 'tr' ? (v < 0 ? t.accountId : t.toAccountId) === a.id : t.accountId === a.id && t.type === (v > 0 ? 'inc' : 'exp')));
    if (t) { usados.add(t.id); Object.assign(row, { est: 'conferido', alvo: t.id, desc: t.desc }); continue; }
    Object.assign(row, casaPlano(d, val, e.nome, v > 0, l => l.accountId === a.id && !l.cardId));
    row.est = 'novo'; row.catId ||= sugereCategoria(D, e.nome, v > 0);
  }
  return { tipo, nome, rows, accountId: a.id, corte: a.since };
}

// Grava a prévia. Devolve quantos entraram e quantos foram conferidos.
export function aplicar(D, P, uid, guardaTx) {
  let novos = 0, conf = 0; const agora = Date.now();
  const porId = new Map(todos(D).map(t => [t.id, t]));
  for (const r of P.rows) {
    if (r.fora || !['novo', 'conferido'].includes(r.est)) continue;
    if (r.fatura) {
      const p = D.config.invoicePaid[r.fatura];
      if (r.est === 'conferido') { p.imps = [...(p.imps || []), r.imp]; conf++; continue; }
      // `auto`: fatura antiga quitada na importação, sem pagamento real por trás
      if (p && !p.auto) { p.amount = r2(p.amount + r.v); (p.imps ||= []).push(r.imp); }
      else D.config.invoicePaid[r.fatura] = { accountId: P.accountId, date: r.d, amount: r.v, comp: !!r.comp, imps: [r.imp] };
      novos++; continue;
    }
    if (r.est === 'conferido') {
      const t = porId.get(r.alvo); t.imp = r.imp; t.banco = r.banco.slice(0, 120); if (!t.paid) t.paid = true;
      if (P.inv) t.inv = P.inv;
      conf++; continue;
    }
    novos++;
    const b = { notes: '', paid: true, created: agora + novos, desc: r.desc.slice(0, 120), banco: r.banco.slice(0, 120), imp: r.imp };
    if (r.planId) { b.planId = r.planId; b.planMonth = r.planMonth; }
    if (P.tipo === 'fatura') {
      const t = { ...b, id: uid(), type: r.entra ? 'inc' : 'exp', amount: r.v, date: r.d, catId: r.catId, accountId: null, cardId: P.cardId, inv: P.inv };
      if (r.inst) {
        const [n, de] = r.inst.split('/').map(Number); t.group = r.group; t.inst = r.inst;
        // a data do CSV pode ser a da compra; cada parcela fica no mês da própria fatura
        const m0 = somaMeses(P.inv, mesDe(r.d) < somaMeses(P.inv, -1) ? -1 : difM(P.inv, mesDe(r.d))), dia = +r.d.slice(8);
        t.date = dataEm(m0, dia);
        for (let k = n + 1; k <= de; k++) {
          const f = { ...t, id: uid(), inst: `${k}/${de}`, date: dataEm(somaMeses(m0, k - n), dia), inv: somaMeses(P.inv, k - n), created: b.created };
          delete f.imp; guardaTx(D, f);
        }
      }
      guardaTx(D, t);
    } else {
      const t = { ...b, id: uid(), amount: r.v, date: r.d, cardId: null, catId: null, accountId: P.accountId, type: r.entra ? 'inc' : 'exp' };
      if (r.comp) t.comp = true;
      if (r.guard) Object.assign(t, { type: 'tr', accountId: r.entra ? r.guard : P.accountId, toAccountId: r.entra ? P.accountId : r.guard });
      else t.catId = r.catId;
      guardaTx(D, t);
    }
  }
  // fatura que venceu antes de o saldo ser informado já foi paga: não vira conta atrasada
  if (P.tipo === 'fatura' && P.antiga) {
    const c = cartao(D, P.cardId), k = `${P.cardId}|${P.inv}`, p = D.config.invoicePaid[k];
    const total = r2(todos(D).filter(t => t.cardId === c.id && faturaDe(t, c) === P.inv && t.paid).reduce((s, t) => s + (t.type === 'inc' ? -t.amount : t.amount), 0));
    if ((!p || p.auto) && total > 0) D.config.invoicePaid[k] = { accountId: c.accountId, date: vencimento(c, P.inv), amount: total, comp: true, auto: true, imps: [] };
  }
  return { novos, conf };
}
const difM = (a, b) => { const [x, y] = a.split('-').map(Number), [z, w] = b.split('-').map(Number); return (z - x) * 12 + w - y; };
