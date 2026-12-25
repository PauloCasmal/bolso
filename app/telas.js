// Monta o HTML de cada tela. Todo texto digitado passa por esc().
import * as K from './calc.js';
import { norm } from './csv.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
export const numBR = v => nf.format(v);
export const reais = v => (v < 0 ? '−' : '') + 'R$ ' + nf.format(Math.abs(v));
export const curto = v => (Math.round(v) < 0 ? '−' : '') + n0.format(Math.abs(Math.round(v)));
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], MESL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'], SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const mesCurto = m => MES[+m.slice(5) - 1], mesLongo = m => MESL[+m.slice(5) - 1] + (m.slice(0, 4) === String(new Date().getFullYear()) ? '' : ' ' + m.slice(0, 4));
export const dataCurta = d => `${+d.slice(8)} ${mesCurto(d.slice(0, 7))}`;
const semana = d => SEM[new Date(d + 'T12:00').getDay()];
const pct = p => n0.format(p * 100) + '%';

const I = {
  inicio: '<path d="M4 8a3 3 0 0 1 3-3h10v3"/><rect x="4" y="8" width="17" height="12" rx="3"/><path d="M21 12h-4a2 2 0 0 0 0 4h4"/>',
  planejar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M9 10v10M8 3v3M16 3v3"/>',
  lanc: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  mais: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  cartoes: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3"/>',
  limites: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12V6M12 12l4 3"/>',
  investir: '<path d="M4 17l5-5 4 3 7-8M15 7h5v5"/>',
  relatorios: '<rect x="3.5" y="4" width="9" height="16" rx="2"/><rect x="15" y="4" width="5.5" height="7" rx="2"/><rect x="15" y="14" width="5.5" height="6" rx="2"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  novo: '<path d="M12 5v14M5 12h14"/>', esq: '<path d="M15 5l-7 7 7 7"/>', dir: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  sync: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5"/>', olho: '<path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', fechado: '<path d="M3 10c2.500 3.300 5.500 5 9 5s6.500-1.700 9-5M7 14l-1.500 2.500M17 14l1.500 2.500M12 15v3"/>',
  importar: '<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500M4 19h16"/>', filtro: '<path d="M4 6h16M7 12h10M10 18h4"/>', lapis: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>'
};
export const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
export const ABAS = [['inicio', 'Início'], ['planejar', 'Planejar'], ['lanc', 'Lançamentos'], ['cartoes', 'Cartões'], ['limites', 'Limites'], ['investir', 'Investir'], ['relatorios', 'Relatórios'], ['ajustes', 'Ajustes']];

const cat = (D, id) => D.config.categories.find(c => c.id === id) || { name: 'Sem categoria', icon: '•' };
export const selo = x => x.logo ? `<img class="selo" src="${esc(x.logo)}" alt="">` : `<span class="selo"${x.color ? ` style="background:${esc(x.color)}"` : ''}>${x.color ? '' : esc(x.icon || '•')}</span>`;
const vazio = (t, b = '') => `<div class="vazio"><p>${t}</p>${b}</div>`;
const bt = (act, t, o = '') => `<button ${o.includes('class=') ? '' : 'class="bt"'} data-act="${act}" ${o}>${t}</button>`;
const secao = (t, extra = '') => `<div class="secao"><h2>${t}</h2>${extra}</div>`;

/* ---------- moldura ---------- */
export function topo(S) {
  const comMes = !['ajustes', 'mais'].includes(S.aba) && S.D, st = S.estadoSync();
  return `<a class="marca" href="#inicio" aria-label="Bolso, ir para o início"><img src="logo.svg" alt="" width="36" height="36"><b>Bolso</b></a>
  ${comMes ? `<div class="mes"><button data-act="mes" data-n="-1" aria-label="Mês anterior">${ic('esq')}</button><button data-act="mes" data-n="0" title="Voltar ao mês atual"><b>${mesLongo(S.mes)}</b></button><button data-act="mes" data-n="1" aria-label="Próximo mês">${ic('dir')}</button></div>` : '<span></span>'}
  ${S.D ? `<button class="sync ${st.classe}" data-act="sync" aria-label="${esc(st.texto)}" title="${esc(st.texto)}">${ic('sync')}</button>` : '<span></span>'}`;
}
export function abas(S) {
  if (!S.D) return '';
  const extra = ['cartoes', 'limites', 'investir', 'relatorios', 'ajustes'];
  const um = (id, n, cl = '') => `<a href="#${id}" class="${cl}" ${S.aba === id || (id === 'mais' && extra.includes(S.aba)) ? 'aria-current="page"' : ''}>${ic(id)}<span>${n}</span></a>`;
  return um('inicio', 'Início') + um('planejar', 'Planejar') + `<button class="novo" data-act="novo" aria-label="Novo lançamento">${ic('novo')}<span>Novo</span></button>` + um('lanc', 'Lançamentos') + um('mais', 'Mais', 'so-cel') + ABAS.slice(3).map(([a, b]) => um(a, b, 'so-pc')).join('');
}

export function boasVindas(S) {
  return `<div class="bemvindo"><img src="icon-512.png" alt="" width="132" height="132"><h1>Seu dinheiro, no seu bolso</h1>
  <p>Contas, cartões e o plano dos próximos meses. Os dados ficam só neste aparelho e no seu Google Drive.</p>
  <button class="bt forte" data-act="comecar">Começar do zero</button>
  ${S.driveOk ? bt('sync', 'Conectar ao Google Drive') : ''}${bt('restaurar', 'Restaurar um backup')}<a class="bt nu" href="?demo">Ver com dados fictícios</a></div>`;
}

/* ---------- início ---------- */
export function inicio(S) {
  const { D, hoje } = S, at = K.mesDe(hoje), P = K.projecao(D, S.mes, 1, hoje)[0], cont = K.contasDia(D).filter(a => !a.archived), inv = K.contasInv(D).filter(a => !a.archived);
  const disp = K.saldoDia(D, hoje), pend = K.pendencias(D, hoje), h = new Date().getHours();
  const atual = S.mes === at, passado = S.mes < at;
  const itemConta = a => `<button class="item" data-act="verConta" data-id="${a.id}">${selo(a)}<span class="tx"><b>${esc(a.name)}</b></span><span class="v">${reais(K.saldo(D, a.id, hoje))}</span></button>`;
  const mostra = S.pendTudo ? pend : pend.slice(0, 6);
  return `<section class="carteira"><div class="dentro"><p>${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${S.nome ? ', ' + esc(S.nome) : ''}. Disponível nas contas:</p>
    <strong class="grande">${reais(disp)}</strong>
    <p>${passado ? `${mesLongo(S.mes)} terminou com` : `Previsto para o fim de ${MESL[+S.mes.slice(5) - 1].toLowerCase()}:`} <b>${reais(P.fecha)}</b></p></div>
    <button class="fecho" data-act="ocultar" aria-pressed="${S.oculto}" aria-label="${S.oculto ? 'Mostrar valores' : 'Esconder valores'}">${ic(S.oculto ? 'fechado' : 'olho')}</button></section>
  ${!K.todos(D).length && !D.config.plan.length ? `<section class="passos"><h2>Para começar</h2><ol><li><button data-act="edConta" data-id="${cont[0]?.id || ''}">Informe o saldo de hoje da sua conta</button></li><li><button data-act="edCartao">Cadastre seu cartão</button></li><li><button data-act="importar">Importe as faturas do Nubank</button></li><li><a href="#planejar">Monte o plano com as contas fixas</a></li></ol></section>` : ''}
  <div class="duas"><div>
  ${secao('A pagar e receber', `<span class="nota">próximos ${D.config.soonDays} dias</span>`)}
  ${pend.length ? `<div class="lista">${mostra.map(p => {
    const atraso = p.d < hoje, eh = p.d === hoje;
    return `<div class="item pend"><button class="chk" data-act="quitar" data-tipo="${p.tipo}" data-id="${p.id}" data-m="${p.m || ''}" aria-label="Marcar ${esc(p.nome)} como ${p.entra ? 'recebido' : 'pago'}">${ic('ok')}</button><span class="tx"><b>${esc(p.nome)}</b><small class="${atraso ? 'neg' : eh ? 'alerta' : ''}">${atraso ? 'venceu em ' + dataCurta(p.d) : eh ? 'hoje' : semana(p.d) + ', ' + dataCurta(p.d)}</small></span><span class="v ${p.entra ? 'pos' : ''}">${p.entra ? '+' : ''}${reais(p.v)}</span></div>`;
  }).join('')}</div>${pend.length > 6 ? bt('pendTudo', S.pendTudo ? 'Mostrar menos' : `Mostrar mais ${pend.length - 6}`, 'class="bt nu"') : ''}` : vazio('Nada vence nos próximos dias.')}
  ${secao(atual ? 'Este mês' : mesLongo(S.mes), '<a class="nota" href="#planejar">ver o plano</a>')}
  <dl class="conta-mes"><div><dt>Entradas</dt><dd>${reais(P.entra)}</dd></div><div><dt>Saídas</dt><dd class="neg">${reais(P.sai)}</dd></div>${P.outros ? `<div><dt>Fora do plano</dt><dd class="${P.outros < 0 ? 'neg' : ''}">${reais(P.outros)}</dd></div>` : ''}<div class="tot"><dt>Sobra</dt><dd class="${P.sobra < 0 ? 'neg' : 'pos'}">${reais(P.sobra)}</dd></div></dl>
  </div><div>
  ${secao('Cartões', D.config.cards.length ? '<a class="nota" href="#cartoes">ver faturas</a>' : '')}
  ${D.config.cards.length ? `<div class="lista">${D.config.cards.map(c => { const m = K.faturaAtual(c, hoje), f = K.fatura(D, c, m, hoje), u = K.limiteUsado(D, c); return `<button class="item" data-act="verCartao" data-id="${c.id}" data-m="${m}">${selo(c)}<span class="tx"><b>${esc(c.name)}</b><small>vence ${dataCurta(f.vence)}, ${reais(Math.max(0, c.limit - u))} livres</small></span><span class="v">${reais(f.total)}</span></button>`; }).join('')}</div>` : vazio('Nenhum cartão cadastrado.', bt('edCartao', 'Cadastrar cartão'))}
  ${secao('Contas', bt('edConta', 'Nova conta', 'class="nota"'))}<div class="lista">${cont.map(itemConta).join('')}</div>
  ${inv.length ? secao('Investimentos', `<span class="nota">patrimônio ${reais(K.r2(disp + K.saldoInv(D, hoje)))}</span>`) + `<div class="lista">${inv.map(itemConta).join('')}</div>` : ''}
  </div></div>`;
}

/* ---------- planejar ---------- */
export function planejar(S) {
  const { D, hoje } = S, P = K.projecao(D, S.mes, 3, hoje), ms = P.map(p => p.m), at = K.mesDe(hoje);
  const tds = f => P.map((p, i) => `<td class="${p.m === at ? 'agora' : ''}">${f(p, i)}</td>`).join('');
  const linha = idx => {
    const l = P[0].linhas[idx].l, t0 = P[0].linhas[idx], sai = l.kind !== 'in';
    return `<tr class="${sai ? 'sai' : ''}"><th scope="row"><div class="rot">${l.cardId && P[0].m > at ? '<span class="chk"></span>' : `<button class="chk ${t0.feito ? 'sim' : t0.ja && t0.v ? 'ja' : ''}" data-act="tick" data-id="${l.id}" data-m="${ms[0]}" aria-pressed="${t0.feito}" aria-label="${esc(l.name)}: ${sai ? 'pago' : 'recebido'} em ${mesCurto(ms[0])}" ${t0.v ? '' : 'disabled'}>${ic('ok')}</button>`}<button class="nome" data-act="edPlano" data-id="${l.id}"><b>${esc(l.name)}</b><small>dia ${l.day}${l.kind === 'inv' ? ', guardar' : ''}</small></button></div></th>${tds(p => {
      const x = p.linhas[idx];
      return `<input inputmode="decimal" class="cel ${x.proprio || x.t ? '' : 'herda'} ${x.feito || (x.ja && x.v) ? 'feito' : ''}" data-plano="${l.id}" data-m="${p.m}" value="${x.v ? curtoEx(x.v) : ''}" placeholder="0" aria-label="${esc(l.name)}, ${mesCurto(p.m)}">`;
    })}</tr>`;
  };
  const linFat = i => {
    const f0 = P[0].faturas[i], c = f0.c;
    return `<tr class="sai"><th scope="row"><div class="rot"><button class="chk ${f0.pago ? 'sim' : f0.ja && f0.v ? 'ja' : ''}" data-act="quitar" data-tipo="fatura" data-id="${c.id}" data-m="${ms[0]}" aria-label="Fatura ${esc(c.name)} paga" ${f0.pago || !f0.total ? 'disabled' : ''}>${ic('ok')}</button><button class="nome" data-act="verCartao" data-id="${c.id}" data-m="${ms[0]}"><b>Fatura ${esc(c.name)}</b><small>dia ${c.dueDay}</small></button></div></th>${tds(p => {
      const f = p.faturas[i], est = !f.pago && !f.manual && f.situacao === 'aberta';
      return `<input inputmode="decimal" class="cel ${est ? 'herda est' : ''} ${f.pago || (f.ja && f.v) ? 'feito' : ''}" data-fatura="${c.id}" data-m="${p.m}" value="${f.v ? curtoEx(f.v) : ''}" placeholder="0" ${f.pago ? 'readonly' : ''} aria-label="Fatura ${esc(c.name)}, ${mesCurto(p.m)}${est ? ', estimada' : ''}">`;
    })}</tr>`;
  };
  const L = D.config.plan.map((l, i) => ({ d: l.day, i, l, k: l.kind === 'in' ? 0 : 1 }));
  const corpo = [...L.filter(x => !x.l.cardId), ...D.config.cards.map((c, i) => ({ d: c.dueDay, fat: i, k: 1 })).filter(x => P.some(p => p.faturas[x.fat].v))].sort((a, b) => a.d - b.d || a.k - b.k);
  const noCartao = L.filter(x => x.l.cardId).sort((a, b) => a.d - b.d);
  const tot = (t, f, cl = '') => `<tr class="tot ${cl}"><th scope="row">${t}</th>${tds(f)}</tr>`;
  const val = v => `<span class="${v < 0 ? 'neg' : ''}">${curto(v)}</span>`;
  const outros = P.some(p => p.outros) ? tot('Fora do plano', p => val(p.outros), 'leve') : '';
  return `<div class="cab"><h1>Planejar</h1><div class="acoes">${bt('edPlano', '+ Entrada', 'data-kind="in"')}${bt('edPlano', '+ Conta fixa', 'data-kind="out"')}${bt('edPlano', '+ Guardar', 'data-kind="inv"')}</div></div>
  ${corpo.length ? '' : vazio('Comece pelas entradas (salário) e pelas contas que se repetem todo mês. O saldo dos próximos meses aparece sozinho.')}
  <div class="rola"><table class="plano"><thead><tr><th scope="col">Descrição</th>${P.map(p => `<th scope="col" class="${p.m === at ? 'agora' : ''}">${mesCurto(p.m)}${p.m.slice(0, 4) !== ms[0].slice(0, 4) ? ' ' + p.m.slice(2, 4) : ''}</th>`).join('')}</tr></thead>
  <tbody>${tot('Saldo no início', p => val(p.abre), 'leve')}${corpo.map(x => x.fat != null ? linFat(x.fat) : linha(x.i)).join('')}${outros}</tbody>
  <tbody class="res">${tot('Entradas', p => curto(p.entra))}${tot('Saídas', p => `<span class="neg">${curto(p.sai)}</span>`)}${tot('Sobra do mês', p => `<span class="${p.sobra < 0 ? 'neg' : 'pos'}">${curto(p.sobra)}</span>`)}${tot('Saldo no fim', p => val(p.fecha), 'fim')}</tbody>
  ${noCartao.length ? `<tbody class="nocartao"><tr class="grupo"><th colspan="4">Fixos no cartão, já somados na fatura</th></tr>${noCartao.map(x => linha(x.i)).join('')}</tbody>` : ''}</table></div>
  <p class="dica">O valor digitado vale dali em diante. Mude em um mês mais à frente para reajustar, ou digite 0 no mês em que a conta acaba. Os mais apagados são repetições. O ✓ marca ${mesLongo(ms[0]).toLowerCase()} como pago e já cria o lançamento.</p>
  ${D.config.cards.length ? `<details class="est"><summary>Como a fatura é estimada</summary>${P.map(p => p.faturas.filter(f => f.v).map(f => `<h3>${esc(f.c.name)}, ${mesCurto(p.m)}</h3>${f.pago ? `<p>Paga: ${reais(f.v)}</p>` : `<dl><div><dt>Parcelas já contratadas</dt><dd>${reais(f.parc)}</dd></div><div><dt>Fixos no cartão</dt><dd>${reais(f.fix)}</dd></div><div><dt>${f.situacao === 'aberta' ? `Dia a dia (${reais(f.lancado)} até agora)` : 'Compras do dia a dia'}</dt><dd>${reais(f.dia)}</dd></div>${f.manual ? `<div><dt>Você digitou</dt><dd>${reais(f.v)}</dd></div>` : ''}</dl>`}`).join('')).join('')}
    <div class="campos"><label>Dia a dia calculado pela <select data-cfg="estMode"><option value="mediana" ${D.config.estMode === 'mediana' ? 'selected' : ''}>mediana</option><option value="media" ${D.config.estMode === 'media' ? 'selected' : ''}>média</option></select></label>
    <label>das últimas <select data-cfg="estN">${[3, 6, 12].map(n => `<option ${D.config.estN === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <label class="liga"><input type="checkbox" data-cfg="estConta" ${D.config.estConta ? 'checked' : ''}> Prever também gastos avulsos por Pix e débito</label>
    <p class="dica">Para voltar à estimativa depois de digitar um valor na fatura, apague o que está na célula.</p></details>` : ''}`;
}
export const curtoEx = v => Number.isInteger(v) ? n0.format(v) : nf.format(v);

/* ---------- lançamentos ---------- */
export function linhaTx(S, t) {
  const { D } = S, c = t.cardId && K.cartao(D, t.cardId), a = K.conta(D, t.accountId), b = t.type === 'tr' && K.conta(D, t.toAccountId), k = cat(D, t.catId);
  const inv = x => x?.kind === 'inv', icone = t.type === 'tr' ? (inv(b) && !inv(a) ? '🐷' : '🔁') : t.type === 'rend' ? '📈' : k.icon;
  const sub = t.type === 'tr' ? `${a?.name} para ${b?.name}` : t.type === 'rend' ? a?.name : `${k.name}, ${c ? c.name : a?.name}`;
  const pos = (t.type === 'inc' || t.type === 'rend') && t.amount >= 0;
  return `<div class="item ${t.paid ? '' : 'aberto'}">${!t.paid ? `<button class="chk" data-act="pagarTx" data-id="${t.id}" aria-label="Marcar ${esc(t.desc)} como pago">${ic('ok')}</button>` : `<span class="selo">${esc(icone)}</span>`}<button class="tx" data-act="edit" data-id="${t.id}"><b>${esc(t.desc) || esc(k.name)}${t.inst ? ` <i>${t.inst}</i>` : ''}</b><small>${esc(sub)}${t.paid ? '' : ', em aberto'}</small></button><span class="v ${pos ? 'pos' : t.type === 'tr' ? 'mudo' : ''}">${pos ? '+' : ''}${reais(t.amount)}</span></div>`;
}
export function filtrados(S) {
  const { D, F } = S, q = norm(S.busca);
  const base = F.fatura ? K.todos(D).filter(t => t.cardId === F.fatura.id && K.faturaDe(t, K.cartao(D, t.cardId)) === F.fatura.m) : q && S.buscaTudo ? K.todos(D) : D.months[S.mes] || [];
  return base.filter(t => (!F.tipo.length || F.tipo.includes(t.type)) && (!F.rep.length || F.rep.includes(t.inst ? 'parc' : t.planId ? 'fixo' : 'avulso'))
    && (!F.onde.length || F.onde.some(o => o === t.cardId || o === t.accountId || o === t.toAccountId)) && (!F.cat.length || F.cat.includes(t.catId))
    && (!q || [t.desc, t.notes, t.banco, cat(D, t.catId).name, numBR(t.amount), String(t.amount)].some(x => norm(x).includes(q))))
    .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created);
}
export function listaTx(S) {
  const l = filtrados(S); let d = '', h = '';
  if (!l.length) return vazio(S.busca || S.nF() ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento neste mês.', S.busca || S.nF() ? bt('limpaF', 'Limpar filtros') : bt('novo', 'Lançar o primeiro'));
  for (const t of l.slice(0, 400)) { if (t.date !== d) { h += `${d ? '</div>' : ''}<h3 class="dia">${dataCurta(t.date)} <span>${semana(t.date)}</span></h3><div class="lista">`; d = t.date; } h += linhaTx(S, t); }
  const s = f => K.r2(l.filter(f).reduce((a, t) => a + t.amount, 0)), e = s(t => t.type === 'inc' && !t.cardId), g = K.r2(s(t => t.type === 'exp') - s(t => t.type === 'inc' && t.cardId));
  return h + `</div><p class="rodape">${l.length} ${l.length === 1 ? 'lançamento' : 'lançamentos'}. Entradas <b>${reais(e)}</b>, despesas <b>${reais(g)}</b></p>`;
}
export function lanc(S) {
  const nf = S.nF();
  return `<div class="cab"><h1>Lançamentos</h1><div class="acoes">${bt('importar', ic('importar') + 'Importar CSV')}</div></div>
  <div class="busca"><input type="search" id="busca" placeholder="Buscar por nome, categoria ou valor" value="${esc(S.busca)}" aria-label="Buscar"><button class="bt ${nf ? 'ligado' : ''}" data-act="filtros">${ic('filtro')}Filtros${nf ? ` (${nf})` : ''}</button></div>
  <label class="liga" id="buscaTudoL" ${S.busca ? '' : 'hidden'}><input type="checkbox" id="buscaTudo" ${S.buscaTudo ? 'checked' : ''}> Buscar em todos os meses</label>
  <div id="listaTx">${listaTx(S)}</div>`;
}

/* ---------- cartões ---------- */
export function cartoes(S) {
  const { D, hoje } = S, cs = D.config.cards;
  if (!cs.length) return `<div class="cab"><h1>Cartões</h1></div>${vazio('Cadastre o cartão com o dia de fechamento e de vencimento, e cada compra cai na fatura certa.', bt('edCartao', 'Cadastrar cartão'))}`;
  const c = cs.find(x => x.id === S.card) || cs[0], f = K.fatura(D, c, S.mes, hoje), u = K.limiteUsado(D, c), p = c.limit ? u / c.limit : 0;
  const it = [...f.itens].sort((a, b) => a.date < b.date ? 1 : -1);
  return `<div class="cab"><h1>Cartões</h1><div class="acoes">${bt('edCartao', 'Novo cartão')}</div></div>
  ${cs.length > 1 ? `<div class="chips">${cs.map(x => `<button class="chip" data-act="card" data-id="${x.id}" aria-pressed="${x === c}">${selo(x)}${esc(x.name)}</button>`).join('')}</div>` : ''}
  <section class="fat"><div class="fat-topo"><div><p>Fatura de ${mesLongo(S.mes).toLowerCase()}</p><strong class="grande">${reais(f.pago ? f.pago.amount : f.total)}</strong></div><span class="sit ${f.situacao}">${f.situacao}</span></div>
    <p>${f.pago ? `Paga em ${dataCurta(f.pago.date)}${f.pago.auto ? ', antes de você começar a usar o app' : ` pela conta ${esc(K.conta(D, f.pago.accountId)?.name)}`}` : `${f.situacao === 'aberta' ? 'Fecha' : 'Fechou'} em ${dataCurta(f.fecha)}, vence em ${dataCurta(f.vence)}`}</p>
    <div class="barra"><i style="width:${Math.min(100, p * 100)}%"></i></div><p class="nota">${reais(u)} de ${reais(c.limit)} do limite em uso, contando as parcelas futuras</p>
    <div class="acoes">${f.pago ? bt('reabrir', 'Reabrir fatura', `data-id="${c.id}"`) : f.total > 0 ? `<button class="bt forte" data-act="quitar" data-tipo="fatura" data-id="${c.id}" data-m="${S.mes}">Pagar fatura</button>` : ''}${bt('edCartao', 'Editar cartão', `data-id="${c.id}"`)}${bt('importar', 'Importar CSV')}</div></section>
  ${it.length ? `<div class="lista">${it.map(t => linhaTx(S, t).replace('<small>', `<small>${dataCurta(t.date)}, `)).join('')}</div>` : vazio('Nenhuma compra nesta fatura.')}`;
}

/* ---------- limites ---------- */
export function limites(S) {
  const { D, hoje } = S, L = K.limites(D, S.mes, hoje), at = K.mesDe(hoje);
  const resto = K.r2(L.reduce((s, l) => s + l.lim - l.usado, 0)), dias = S.mes === at ? K.ultimoDia(at) - +hoje.slice(8) + 1 : 0;
  const R = 30, C = 2 * Math.PI * R;
  const anel = l => { const a = l.ritmo * 2 * Math.PI - Math.PI / 2, x = r => 38 + r * Math.cos(a), y = r => 38 + r * Math.sin(a);
    return `<svg class="anel ${l.sit}" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${R}"/><circle class="u" cx="38" cy="38" r="${R}" stroke-dasharray="${Math.min(1, l.p) * C} ${C}" transform="rotate(-90 38 38)"/>${l.ritmo > 0 && l.ritmo < 1 ? `<line x1="${x(23)}" y1="${y(23)}" x2="${x(37)}" y2="${y(37)}"/>` : ''}<text x="38" y="43" text-anchor="middle">${pct(l.p)}</text></svg>`; };
  return `<div class="cab"><h1>Limites</h1><div class="acoes">${bt('edLimite', 'Novo limite')}</div></div>
  ${L.length ? `<p class="lead">${resto >= 0 ? `Ainda dá para gastar <b>${reais(resto)}</b>` : `Passou <b class="neg">${reais(-resto)}</b> do total`} em ${mesLongo(S.mes).toLowerCase()}${dias && resto > 0 ? `, ou <b>${reais(resto / dias)}</b> por dia` : ''}.</p>
  <div class="lista lims">${L.map(l => `<button class="item" data-act="edLimite" data-id="${l.id}">${anel(l)}<span class="tx"><b>${esc(l.icon)} ${esc(l.nome)}</b><small>${reais(l.usado)} de ${reais(l.lim)}</small><small class="${l.sit === 'estourou' ? 'neg' : l.sit === 'acima' ? 'alerta' : 'pos'}">${l.sit === 'estourou' ? `Estourou em ${reais(l.usado - l.lim)}` : l.sit === 'acima' ? 'Acima do ritmo do mês' : 'No ritmo'}</small></span></button>`).join('')}</div><p class="dica">O traço no anel mostra onde o gasto deveria estar hoje. As compras no cartão contam na data de cada parcela.</p>` : vazio('Defina um teto por mês para as categorias que mais pesam.', bt('edLimite', 'Criar o primeiro limite'))}`;
}

/* ---------- investimentos ---------- */
export function investir(S) {
  const { D, hoje } = S, at = K.mesDe(hoje), cs = K.contasInv(D).filter(a => !a.archived), ate = S.mes < at ? K.dataEm(S.mes, 31) : hoje;
  if (!cs.length) return `<div class="cab"><h1>Investir</h1></div>${vazio('Cadastre uma reserva ou aplicação para acompanhar aportes, rendimento e metas.', bt('edConta', 'Cadastrar investimento', 'data-kind="inv"'))}`;
  const tot = K.saldoInv(D, ate), mv = K.movInv(D, S.mes), serie = Array.from({ length: 12 }, (_, i) => { const m = K.somaMeses(S.mes < at ? S.mes : at, i - 11); return { m, v: K.saldoInv(D, m === at ? hoje : K.dataEm(m, 31)) }; });
  return `<div class="cab"><h1>Investir</h1><div class="acoes">${bt('edConta', 'Novo', 'data-kind="inv"')}</div></div>
  <section class="fat"><p>Total investido</p><strong class="grande">${reais(tot)}</strong><p>Patrimônio, com as contas do dia a dia: <b>${reais(K.r2(tot + K.saldoDia(D, ate)))}</b></p>
  <div class="acoes"><button class="bt forte" data-act="aportar">Aportar</button>${bt('resgatar', 'Resgatar')}${bt('atualizaInv', 'Atualizar saldos')}</div></section>
  <div class="duas"><div>${secao('Onde está')}<div class="lista">${cs.map(a => { const s = K.saldo(D, a.id, ate), p = a.goal ? Math.min(1, Math.max(0, s / a.goal)) : 0, falta = a.goalDate ? K.difMeses(at, a.goalDate) : 0;
    return `<button class="item meta" data-act="edConta" data-id="${a.id}">${selo(a)}<span class="tx"><b>${esc(a.name)}</b>${a.goal ? `<span class="barra"><i style="width:${p * 100}%"></i></span><small>${pct(p)} de ${reais(a.goal)}${s < a.goal && falta > 0 ? `. Faltam ${reais((a.goal - s) / falta)} por mês até ${mesCurto(a.goalDate)} ${a.goalDate.slice(0, 4)}` : s >= a.goal ? '. Meta alcançada' : ''}</small>` : ''}</span><span class="v">${reais(s)}</span></button>`; }).join('')}</div></div>
  <div>${secao('Últimos 12 meses')}${graficoLinha(serie, S)}
  ${secao(mesLongo(S.mes))}<dl class="conta-mes"><div><dt>Aportes</dt><dd>${reais(mv.aporte)}</dd></div><div><dt>Resgates</dt><dd>${reais(mv.resgate)}</dd></div><div><dt>Rendimento</dt><dd class="${mv.rend < 0 ? 'neg' : 'pos'}">${reais(mv.rend)}</dd></div></dl>
  ${mv.itens.length ? `<div class="lista">${mv.itens.map(t => linhaTx(S, t)).join('')}</div>` : ''}</div></div>`;
}
const teto = v => { if (v <= 0) return 1; const e = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 7.5, 10].find(k => k * e >= v) * e; };
const mil = v => v >= 1000 ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v / 1000) + ' mil' : n0.format(v);
function moldura(max, corpo, W, H, t) {
  return `<svg class="graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t}">${[0, .5, 1].map(k => `<line class="grade" x1="44" x2="${W}" y1="${10 + (H - 34) * (1 - k)}" y2="${10 + (H - 34) * (1 - k)}"/><text x="38" y="${14 + (H - 34) * (1 - k)}" text-anchor="end">${mil(max * k)}</text>`).join('')}${corpo}</svg>`;
}
const leitura = (l, i) => `<p class="leitura" aria-live="polite">${l[i]}</p>`;
function graficoLinha(serie, S) {
  const W = 360, H = 170, h = H - 34, max = teto(Math.max(...serie.map(x => x.v))), x = i => 54 + i * (W - 66) / 11, y = v => 10 + h * (1 - Math.max(0, v) / max), sel = Math.min(11, S.sel.linha ?? 11);
  const corpo = `<polyline class="linha" points="${serie.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}"/><circle class="ponto" cx="${x(sel)}" cy="${y(serie[sel].v)}" r="5"/>` + serie.map((p, i) => `${i % 2 ? `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${mesCurto(p.m)}</text>` : ''}<rect class="alvo" data-act="ler" data-g="linha" data-i="${i}" x="${x(i) - 13}" y="0" width="26" height="${H}"/>`).join('');
  return `<figure>${leitura(serie.map(p => `${mesLongo(p.m)}: <b>${reais(p.v)}</b>`), sel)}${moldura(max, corpo, W, H, 'Total investido nos últimos 12 meses')}</figure><details class="tab"><summary>Ver em tabela</summary><table><tbody>${serie.map(p => `<tr><th scope="row">${mesLongo(p.m)}</th><td>${reais(p.v)}</td></tr>`).join('')}</tbody></table></details>`;
}

/* ---------- relatórios ---------- */
function treemap(itens, W, H) {
  // retângulos o mais próximos possível de quadrados
  const out = [], tot = itens.reduce((s, i) => s + i.v, 0); let r = itens.map(i => ({ ...i, a: i.v / tot * W * H })), x = 0, y = 0, w = W, h = H;
  while (r.length) {
    const lado = Math.min(w, h); let n = 1, melhor = Infinity;
    for (let k = 1; k <= r.length; k++) { const s = r.slice(0, k).reduce((a, i) => a + i.a, 0), e = s / lado, pior = Math.max(...r.slice(0, k).map(i => Math.max(e / (i.a / e), (i.a / e) / e))); if (pior > melhor) break; melhor = pior; n = k; }
    const f = r.splice(0, n), s = f.reduce((a, i) => a + i.a, 0), e = s / lado; let p = 0;
    for (const i of f) { const c = i.a / e; out.push(w >= h ? { ...i, x, y: y + p, w: e, h: c } : { ...i, x: x + p, y, w: c, h: e }); p += c; }
    if (w >= h) { x += e; w -= e; } else { y += e; h -= e; }
  }
  return out;
}
export function relatorios(S) {
  const { D, mes } = S, modo = D.config.cardDateMode, g = K.gastos(D, mes, modo), ant = K.gastos(D, K.somaMeses(mes, -1), modo);
  const l = Object.entries(g).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v, c: cat(D, id === 'null' ? null : id) })).sort((a, b) => b.v - a.v), tot = K.r2(l.reduce((s, x) => s + x.v, 0));
  const ms = Array.from({ length: 6 }, (_, i) => K.somaMeses(mes, i - 5)).map(m => ({ m, e: K.receitas(D, m), s: K.r2(Object.values(K.gastos(D, m, modo)).reduce((a, b) => a + b, 0)) }));
  const W = 360, H = 190, h = H - 34, max = teto(Math.max(1, ...ms.flatMap(x => [x.e, x.s]))), y = v => h * Math.max(0, v) / max, sel = S.sel.barra ?? 5;
  const barra = (x, v, cl) => { const a = y(v), r = Math.min(4, a); return a ? `<path class="${cl}" d="M${x} ${10 + h}v${-(a - r)}q0 ${-r} ${r} ${-r}h${16 - 2 * r}q${r} 0 ${r} ${r}v${a - r}z"/>` : ''; };
  const corpo = ms.map((p, i) => { const x = 54 + i * 52; return `<g class="${i === sel ? '' : 'fosco'}">${barra(x, p.e, 'ent')}${barra(x + 18, p.s, 'gas')}</g><text x="${x + 17}" y="${H - 5}" text-anchor="middle">${mesCurto(p.m)}</text><rect class="alvo" data-act="ler" data-g="barra" data-i="${i}" x="${x - 9}" y="0" width="52" height="${H}"/>`; }).join('');
  return `<div class="cab"><h1>Relatórios</h1></div><label class="modo">Compras no cartão contam pela data da <select data-cfg="cardDateMode">${[['compra', 'compra (valor total)'], ['parcela', 'parcela'], ['fatura', 'fatura (vencimento)']].map(([a, b]) => `<option value="${a}" ${modo === a ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
  <div class="duas"><div>${secao('Despesas por categoria', `<span class="nota">${reais(tot)}</span>`)}
  ${l.length ? `<div class="mapa">${treemap(l, 100, 72).map((r, i) => `<button data-act="verCat" data-id="${r.id}" style="left:${r.x}%;top:${r.y / .72}%;width:${r.w}%;height:${r.h / .72}%" title="${esc(r.c.name)}: ${reais(r.v)}" aria-label="${esc(r.c.name)}: ${reais(r.v)}">${r.w > 21 && r.h > 9 ? `<b>${esc(r.c.name)}</b>` : `<b>${esc(r.c.icon)}</b>`}${r.w > 19 && r.h > 15 ? `<span>${pct(r.v / tot)}</span>` : ''}</button>`).join('')}</div>
  <table class="tab"><thead><tr><th scope="col">Categoria</th><th scope="col">Gasto</th><th scope="col">Contra ${mesCurto(K.somaMeses(mes, -1))}</th></tr></thead><tbody>${l.map(x => { const d = K.r2(x.v - (ant[x.id] || 0)); return `<tr><th scope="row">${esc(x.c.icon)} ${esc(x.c.name)}</th><td>${reais(x.v)}</td><td class="${d > 0 ? 'neg' : 'pos'}">${d > 0 ? '+' : ''}${reais(d)}</td></tr>`; }).join('')}</tbody></table>` : vazio('Nenhuma despesa neste mês.')}</div>
  <div>${secao('Receitas e despesas')}<p class="legenda"><i class="ent"></i>Receitas <i class="gas"></i>Despesas</p><figure>${leitura(ms.map(p => `${mesLongo(p.m)}: entrou <b>${reais(p.e)}</b>, gastou <b>${reais(p.s)}</b>`), sel)}${moldura(max, corpo, W, H, 'Receitas e despesas dos últimos 6 meses')}</figure>
  <details class="tab"><summary>Ver em tabela</summary><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Diferença</th></tr></thead><tbody>${ms.map(p => `<tr><th scope="row">${mesCurto(p.m)}</th><td>${curto(p.e)}</td><td>${curto(p.s)}</td><td>${curto(p.e - p.s)}</td></tr>`).join('')}</tbody></table></details></div></div>`;
}

/* ---------- mais e ajustes ---------- */
export const mais = () => `<div class="cab"><h1>Mais</h1></div><div class="lista">${ABAS.slice(3).map(([a, b]) => `<a class="item" href="#${a}"><span class="selo lar">${ic(a)}</span><span class="tx"><b>${b}</b></span>${ic('dir')}</a>`).join('')}</div>`;
export function ajustes(S) {
  const C = S.D.config, st = S.estadoSync(), it = (x, act, sub = '') => `<button class="item" data-act="${act}" data-id="${x.id}">${selo(x)}<span class="tx"><b>${esc(x.name)}</b>${sub ? `<small>${sub}</small>` : ''}</span>${ic('lapis')}</button>`;
  return `<div class="cab"><h1>Ajustes</h1></div><div class="duas"><div>
  ${secao('Contas', bt('edConta', 'Nova', 'class="nota"'))}<div class="lista">${C.accounts.map(a => it(a, 'edConta', (a.kind === 'inv' ? 'Investimento' : 'Dia a dia') + (a.archived ? ', arquivada' : ''))).join('')}</div>
  ${secao('Cartões', bt('edCartao', 'Novo', 'class="nota"'))}<div class="lista">${C.cards.map(c => it(c, 'edCartao', `fecha dia ${c.closeDay}, vence dia ${c.dueDay}`)).join('') || vazio('Nenhum cartão.')}</div>
  ${secao('Categorias', bt('edCat', 'Nova', 'class="nota"'))}<div class="chips">${C.categories.map(c => `<button class="chip ${c.archived ? 'arq' : ''}" data-act="edCat" data-id="${c.id}">${esc(c.icon)} ${esc(c.name)}</button>`).join('')}</div>
  </div><div>
  ${secao('Google Drive')}<p>${esc(st.texto)}</p><div class="acoes">${S.driveOk ? bt('sync', S.conectou ? 'Sincronizar agora' : 'Conectar ao Google Drive') + (S.conectou ? bt('desconectar', 'Desconectar') : '') : ''}</div>
  ${secao('Aparência e avisos')}<div class="campos"><label>Tema <select id="tema">${[['escuro', 'Escuro'], ['claro', 'Claro'], ['auto', 'Seguir o aparelho']].map(([a, b]) => `<option value="${a}" ${S.tema === a ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
  <label>Mostrar vencimentos dos próximos <select data-cfg="soonDays">${[3, 7, 15, 31].map(n => `<option value="${n}" ${C.soonDays === n ? 'selected' : ''}>${n} dias</option>`).join('')}</select></label></div>
  ${secao('Seus dados')}<div class="acoes">${bt('backup', 'Baixar backup')}${bt('restaurar', 'Restaurar backup')}${bt('importar', 'Importar CSV do Nubank')}${bt('csv', 'Exportar CSV')}</div>
  <p class="dica">O backup leva tudo: lançamentos, plano, limites e ajustes. O navegador pode apagar os dados locais, então guarde um de vez em quando.</p>
  <div class="acoes">${bt('apagar', 'Apagar os dados deste aparelho', 'class="bt perigo"')}</div>
  ${secao('Versão ' + S.versao)}<div class="acoes">${bt('procurar', 'Procurar atualização')}</div></div></div>`;
}
