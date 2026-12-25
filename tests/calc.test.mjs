import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../app/calc.js';
import * as C from '../app/csv.js';

const eq = assert.deepEqual, H = '2030-03-20';
let n = 0; const uid = () => 'u' + ++n;
function base(o = {}) {
  const D = K.padrao('2030-02-28');
  D.config.accounts = [{ id: 'c1', name: 'Conta', kind: 'dia', initial: 1000, since: '2030-02-28' }, { id: 'i1', name: 'Reserva', kind: 'inv', initial: 500, since: '2030-02-28' }];
  D.config.cards = [{ id: 'k1', name: 'Cartão', limit: 5000, closeDay: 5, dueDay: 12, accountId: 'c1' }];
  Object.assign(D.config, o); return D;
}
const tx = (D, o) => { const t = { id: uid(), type: 'exp', amount: 10, desc: 'x', notes: '', date: '2030-03-10', catId: 'outros', accountId: 'c1', cardId: null, paid: true, created: ++n, ...o }; if (t.cardId) t.accountId = null; K.guardaTx(D, t); return t; };
const plano = (D, o) => { const l = { id: uid(), name: 'Aluguel', kind: 'out', day: 10, catId: 'casa', accountId: 'c1', cardId: null, toAccountId: null, vals: { '2030-03': 300 }, ...o }; D.config.plan.push(l); return l; };

test('compra no dia do fechamento cai na fatura seguinte', () => {
  const a = { closeDay: 5, dueDay: 12 }, b = { closeDay: 25, dueDay: 3 };
  eq(['2030-03-04', '2030-03-05'].map(d => K.chaveFatura(d, a)), ['2030-03', '2030-04']);
  eq(['2030-03-24', '2030-03-25'].map(d => K.chaveFatura(d, b)), ['2030-04', '2030-05']);
  eq(K.chaveFatura('2030-02-28', { closeDay: 31, dueDay: 8 }), '2030-04');
});
test('meses, dia 31 e parcelas', () => {
  eq([0, 1, 2].map(i => K.dataEm(K.somaMeses('2030-01', i), 31)), ['2030-01-31', '2030-02-28', '2030-03-31']);
  eq(K.somaMeses('2030-01', -1), '2029-12'); eq(K.somaMeses('2030-12', 1), '2031-01');
  eq(K.parcelas(100, 3), [33.34, 33.33, 33.33]); eq(K.r2(K.parcelas(1234.56, 7).reduce((a, b) => a + b)), 1234.56);
});
test('cartão só mexe no saldo ao pagar; transferência não é gasto', () => {
  const D = base(); tx(D, { cardId: 'k1', amount: 200, date: '2030-03-02' }); eq(K.saldo(D, 'c1', H), 1000);
  D.config.invoicePaid['k1|2030-03'] = { accountId: 'c1', date: '2030-03-12', amount: 200 }; eq(K.saldo(D, 'c1', H), 800); eq(K.saldo(D, 'c1', '2030-03-11'), 1000);
  tx(D, { type: 'tr', toAccountId: 'i1', amount: 100, catId: null }); eq([K.saldo(D, 'c1', H), K.saldo(D, 'i1', H)], [700, 600]);
  eq(K.gastos(D, '2030-03'), { outros: 200 }); eq(K.receitas(D, '2030-03'), 0);
  tx(D, { amount: 50, paid: false }); eq(K.saldo(D, 'c1', H), 700);
});
test('histórico importado não muda o saldo de hoje, só o passado', () => {
  const D = base(); tx(D, { amount: 100, date: '2030-02-10', comp: true }); eq([K.saldo(D, 'c1', H), K.saldo(D, 'c1', '2030-02-09')], [1000, 1100]);
});
test('plano: valor se repete até mudar, 0 encerra', () => {
  const l = { vals: { '2030-03': 100, '2030-05': 120, '2030-07': 0 } };
  eq(['2030-02', '2030-03', '2030-04', '2030-05', '2030-06', '2030-07', '2030-09'].map(m => K.valorPlano(l, m)), [0, 100, 100, 120, 120, 0, 0]);
});
test('plano: meses encadeados e marcar como pago não muda a previsão', () => {
  const D = base(); plano(D, { name: 'Salário', kind: 'in', day: 5, vals: { '2030-03': 2000 } }); const l = plano(D);
  let P = K.projecao(D, '2030-03', 3, H); eq(P.map(p => p.fecha), [2700, 4400, 6100]); eq(P[1].abre, P[0].fecha);
  tx(D, { amount: 300, planId: l.id, planMonth: '2030-03' }); eq(K.projecao(D, '2030-03', 1, H)[0].fecha, 2700);
  tx(D, { amount: 40 }); P = K.projecao(D, '2030-03', 1, H)[0]; eq([P.outros, P.fecha], [-40, 2660]);
});
test('plano: conta de um mês paga no outro mantém o saldo certo', () => {
  const D = base(), l = plano(D, { day: 28 }); tx(D, { amount: 300, planId: l.id, planMonth: '2030-03', date: '2030-04-02' });
  const P = K.projecao(D, '2030-04', 1, '2030-04-10')[0]; eq([P.abre, P.outros, P.fecha], [1000, -300, 400]);
});
test('plano: o que venceu antes do saldo informado não conta de novo', () => {
  const D = base(); D.config.accounts[0].since = '2030-03-20'; const l = plano(D); eq(K.projecao(D, '2030-03', 1, H)[0].fecha, 1000); eq(K.pendencias(D, H), []);
  tx(D, { amount: 300, date: '2030-03-10', comp: true, planId: l.id, planMonth: '2030-03' }); const P = K.projecao(D, '2030-03', 1, H)[0]; eq([P.abre, P.fecha, K.saldo(D, 'c1', H)], [1300, 1000, 1000]);
});
test('fatura estimada: parcelas + fixos + mediana, e valor digitado prevalece', () => {
  const D = base(); D.config.accounts[0].since = '2029-01-01';
  for (const [m, v] of [['2029-12', 100], ['2030-01', 900], ['2030-02', 300]]) tx(D, { cardId: 'k1', amount: v, date: m + '-10' });
  for (let i = 0; i < 3; i++) tx(D, { cardId: 'k1', amount: 50, date: `2030-0${i + 3}-10`, group: 'g', inst: `${i + 1}/3` });
  plano(D, { name: 'Streaming', accountId: null, cardId: 'k1', day: 15, vals: { '2030-03': 40 } });
  const f = K.valorFatura(D, D.config.cards[0], '2030-04', H); eq([f.parc, f.fix, f.dia, f.v], [50, 40, 300, 390]);
  tx(D, { cardId: 'k1', amount: 500, date: '2030-03-12' }); eq(K.valorFatura(D, D.config.cards[0], '2030-04', H).v, 590);
  D.config.planInv['k1|2030-04'] = 700; eq(K.valorFatura(D, D.config.cards[0], '2030-04', H).v, 700);
});
test('limites: ritmo e estouro', () => {
  const D = base({ budgets: { outros: 100 } }); tx(D, { amount: 80, date: '2030-03-02' }); eq(K.limites(D, '2030-03', '2030-03-05')[0].sit, 'acima'); eq(K.limites(D, '2030-03', '2030-03-31')[0].sit, 'ok');
  tx(D, { amount: 30 }); eq(K.limites(D, '2030-03', H)[0].sit, 'estourou');
});

const FAT = 'date,title,amount\n2030-03-02,Supermercado Bom,150.00\n2030-03-01,Loja X - Parcela 2/4,25.00\n2030-03-03,"Uber, viagem",12.50\n2030-03-03,"Uber, viagem",12.50\n2030-02-12,Pagamento recebido,-300.00\n2030-03-04,Estorno Loja Y,-20.00\n';
const PRX = 'date,title,amount\n2030-04-01,Loja X - Parcela 3/4,25.01\n2030-04-02,Padaria,9.90\n';
const imp = (D, nome, t, d) => { const P = C.preparar(D, nome, t, d, uid); return { P, r: C.aplicar(D, P, uid, K.guardaTx) }; };
test('fatura do Nubank: importa, não repete e projeta as parcelas', () => {
  const D = base(), d = { cardId: 'k1', inv: '2030-03' }; eq(C.mesDaFatura('Nubank_2030-03-12.csv'), '2030-03');
  const { r } = imp(D, 'a', FAT, d); eq(r, { novos: 5, conf: 0 });
  const c = D.config.cards[0]; eq(K.fatura(D, c, '2030-03', H).total, 180); eq(['2030-04', '2030-05', '2030-06'].map(m => K.fatura(D, c, m, H).total), [25, 25, 0]);
  eq(imp(D, 'a', FAT, d).r, { novos: 0, conf: 0 });
  eq(imp(D, 'b', PRX, { cardId: 'k1', inv: '2030-04' }).r, { novos: 1, conf: 1 }); eq(K.fatura(D, c, '2030-04', H).total, 34.9);
  eq(D.months['2030-03'].find(t => t.desc.startsWith('Supermercado')).catId, 'mercado');
});
test('fatura do Nubank: confere com o que foi lançado à mão e com o plano', () => {
  const D = base(), t = tx(D, { cardId: 'k1', amount: 150, desc: 'Compras da semana', date: '2030-03-01', catId: 'mercado' }), l = plano(D, { name: 'Uber', accountId: null, cardId: 'k1', day: 3, vals: { '2030-03': 12.5 } });
  const { r } = imp(D, 'a', FAT, { cardId: 'k1', inv: '2030-03' }); eq(r, { novos: 4, conf: 1 });
  const x = K.todos(D).find(y => y.id === t.id); eq([x.desc, x.imp !== undefined], ['Compras da semana', true]); eq(K.todos(D).filter(y => y.planId === l.id).length, 1);
});
test('fatura antiga entra como paga e não vira atraso', () => {
  const D = base(); imp(D, 'a', FAT.replaceAll('2030-03', '2030-02'), { cardId: 'k1', inv: '2030-02' }); eq(K.fatura(D, D.config.cards[0], '2030-02', H).situacao, 'paga'); eq(K.saldo(D, 'c1', H), 1000);
  eq(K.pendencias(D, H).filter(p => p.m === '2030-02'), []);
});
const EXT = 'Data,Valor,Identificador,Descrição\n05/03/2030,2000.00,a1,Transferência recebida pelo Pix - EMPRESA LTDA - 00.000.000/0001-00 - BANCO\n06/03/2030,-100.00,a2,Aplicação RDB\n12/03/2030,-180.00,a3,Pagamento de fatura\n13/03/2030,-30.00,a4,Compra no débito - Padaria\n20/02/2030,-70.00,a5,Compra no débito - Farmácia\n';
test('extrato do Nubank: tipos, fatura, caixinha e corte pela data do saldo', () => {
  const D = base(); tx(D, { cardId: 'k1', amount: 180, date: '2030-03-02' }); plano(D, { name: 'Salário', kind: 'in', day: 5, catId: 'salario', vals: { '2030-03': 2000 } });
  const { r } = imp(D, 'e', EXT, { accountId: 'c1', invId: 'i1' }); eq(r.novos, 5);
  eq([K.saldo(D, 'c1', H), K.saldo(D, 'i1', H)], [2690, 600]); eq(K.fatura(D, D.config.cards[0], '2030-03', H).situacao, 'paga');
  const s = K.todos(D).find(t => t.type === 'inc'); eq([s.desc, s.catId, s.planMonth], ['Salário', 'salario', '2030-03']);
  eq(imp(D, 'e', EXT, { accountId: 'c1', invId: 'i1' }).r, { novos: 0, conf: 0 }); eq(K.saldo(D, 'c1', H), 2690);
});
test('backup volta igual e conteúdo adulterado é limpo', () => {
  const D = base(); tx(D, { desc: '<img src=x onerror=alert(1)>' }); plano(D); const V = K.confere(JSON.parse(JSON.stringify(D)));
  eq(K.saldo(V, 'c1', H), K.saldo(D, 'c1', H)); assert(K.mesmoConteudo(V, K.confere(JSON.parse(JSON.stringify(V)))));
  const R = JSON.parse(JSON.stringify(D)); R.months['2030-03'].push({ id: '"><b>', type: 'exp', amount: 1, date: '2030-03-01', accountId: 'c1' }, { id: 'z', type: 'exp', amount: 'a', date: '2030-03-01', accountId: 'c1' }); R.config.accounts[0].icon = '<b>'; R.config.cards[0].color = 'red;x';
  const L = K.confere(R); eq([K.todos(L).length, L.recusados, L.config.accounts[0].icon, L.config.cards[0].color], [1, 2, '•', null]); assert.throws(() => K.confere({ a: 1 }));
});
