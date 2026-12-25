// Dados fictícios para o modo ?demo. Nada disso é gravado.
import { padrao, somaMeses, mesDe, dataEm, parcelas, guardaTx, chaveFatura, vencimento, ultimoDia, somaDias } from './calc.js';

export function demo(hoje) {
  const D = padrao(hoje), C = D.config, at = mesDe(hoje), ini = somaMeses(at, -11);
  let n = 0; const id = () => 'd' + (++n);
  // sorteio com semente fixa: a demonstração é sempre igual
  let s = 7; const sorte = (a, b) => { s = (s * 16807) % 2147483647; return Math.round((a + (b - a) * (s / 2147483647)) * 100) / 100; };
  const antes = somaDias(ini + '-01', -1);
  C.accounts = [
    { id: 'c1', name: 'Conta principal', kind: 'dia', initial: 1850, since: antes, icon: '🏦' },
    { id: 'c2', name: 'Vale-refeição', kind: 'dia', initial: 320, since: antes, icon: '🍽️' },
    { id: 'i1', name: 'Reserva', kind: 'inv', initial: 6200, since: antes, icon: '🛟', goal: 20000, goalDate: somaMeses(at, 9) },
    { id: 'i2', name: 'Viagem', kind: 'inv', initial: 900, since: antes, icon: '✈️', goal: 8000, goalDate: somaMeses(at, 14) }
  ];
  C.cards = [
    { id: 'k1', name: 'Cartão principal', limit: 9000, closeDay: 3, dueDay: 10, accountId: 'c1', color: '#ff7a1a' },
    { id: 'k2', name: 'Cartão reserva', limit: 3000, closeDay: 25, dueDay: 5, accountId: 'c1', color: '#ffd447' }
  ];
  C.budgets = { mercado: 1100, restaurante: 650 };
  C.budgetGroups = [{ id: 'g1', name: 'Lazer e compras', catIds: ['lazer', 'compras'], limit: 700 }];
  const l = (id, name, kind, day, v, catId, o = {}) => C.plan.push({ id, name, kind, day, catId, accountId: 'c1', cardId: null, toAccountId: null, vals: { [ini]: v }, ...o });
  l('p1', 'Salário', 'in', 5, 5650, 'salario'); l('p2', 'Aulas', 'in', 20, 1300, 'outrasrec');
  l('p3', 'Aluguel', 'out', 8, 1950, 'casa'); l('p4', 'Condomínio', 'out', 10, 480, 'casa'); l('p5', 'Energia', 'out', 15, 165, 'casa');
  l('p6', 'Internet', 'out', 28, 109.9, 'casa'); l('p7', 'Reserva', 'inv', 6, 700, null, { toAccountId: 'i1' }); l('p8', 'Viagem', 'inv', 27, 300, null, { toAccountId: 'i2' });
  l('p9', 'Streaming', 'out', 12, 55.9, 'assinatura', { accountId: null, cardId: 'k1' }); l('pa', 'Academia', 'out', 18, 119.9, 'saude', { accountId: null, cardId: 'k1' });
  C.plan[2].vals[somaMeses(at, 1)] = 2060;
  const tx = o => o.date <= hoje || o.inst ? guardaTx(D, { id: id(), notes: '', accountId: null, cardId: null, catId: null, paid: true, created: n, ...o }) : 0;
  const lojas = [['Supermercado', 'mercado', 95, 310, 3], ['Restaurante', 'restaurante', 38, 120, 4], ['Aplicativo de corrida', 'transporte', 14, 42, 4], ['Farmácia', 'saude', 22, 96, 1], ['Cinema', 'lazer', 45, 90, 1], ['Loja de roupas', 'compras', 80, 260, 1]];
  for (let m = ini; m <= at; m = somaMeses(m, 1)) {
    for (const p of C.plan) {
      const d = dataEm(m, p.day), v = p.vals[ini], b = { amount: v, desc: p.name, date: d, catId: p.catId, planId: p.id, planMonth: m };
      if (d > somaDias(hoje, -2)) continue;
      if (p.cardId) tx({ ...b, type: 'exp', cardId: p.cardId });
      else if (p.kind === 'inv') tx({ ...b, type: 'tr', accountId: 'c1', toAccountId: p.toAccountId });
      else tx({ ...b, type: p.kind === 'in' ? 'inc' : 'exp', accountId: 'c1' });
    }
    for (const [nome, cat, a, b, vezes] of lojas) for (let i = 0; i < vezes; i++)
      tx({ type: 'exp', amount: sorte(a, b), desc: nome, date: dataEm(m, Math.ceil(sorte(1, 28))), catId: cat, cardId: sorte(0, 1) > .25 ? 'k1' : 'k2' });
    tx({ type: 'inc', amount: 800, desc: 'Recarga do vale', date: dataEm(m, 2), catId: 'outrasrec', accountId: 'c2' });
    for (let i = 0; i < 6; i++) tx({ type: 'exp', amount: sorte(28, 160), desc: 'Almoço', date: dataEm(m, 3 + i * 4), catId: 'restaurante', accountId: 'c2' });
    tx({ type: 'rend', amount: sorte(48, 74), desc: 'Rendimento', date: dataEm(m, 31), accountId: 'i1' });
  }
  const serie = (nome, cat, total, q, m) => parcelas(total, q).forEach((v, i) => tx({ type: 'exp', amount: v, desc: nome, date: dataEm(somaMeses(m, i), 14), catId: cat, cardId: 'k1', group: 's' + nome.length, inst: `${i + 1}/${q}` }));
  serie('Notebook', 'compras', 3600, 10, somaMeses(at, -5)); serie('Passagens', 'lazer', 1290, 6, somaMeses(at, -1));
  for (const c of C.cards) for (let m = ini; m <= somaMeses(at, 1); m = somaMeses(m, 1)) {
    const v = vencimento(c, m), t = Math.round(Object.values(D.months).flat().filter(t => t.cardId === c.id && chaveFatura(t.date, c) === m).reduce((x, t) => x + t.amount, 0) * 100) / 100;
    if (v < hoje && t > 0) C.invoicePaid[`${c.id}|${m}`] = { accountId: 'c1', date: v, amount: t };
  }
  return D;
}
