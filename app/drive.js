// Sincronização com o Google Drive. Escopo drive.file: o app só enxerga os arquivos que ele mesmo criou.
import { CLIENT_ID } from './config.js';
import { confere, mesmoConteudo, mesDe } from './calc.js';

const ESCOPO = 'https://www.googleapis.com/auth/drive.file', API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
let token = null, vence = 0, cliente = null;
export const configurado = () => !!CLIENT_ID;
export const temToken = () => !!token && Date.now() < vence;

const carrega = () => new Promise((ok, erro) => {
  if (window.google?.accounts?.oauth2) return ok();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok;
  s.onerror = () => { s.remove(); erro(new Error('Não consegui carregar o login do Google. Confira a internet.')); };
  document.head.append(s);
});
// Carregar antes do toque evita que o navegador bloqueie a janela de login.
export const preparar = () => configurado() && carrega().catch(() => {});

export async function entrar(jaConectou) {
  await carrega();
  return new Promise((ok, erro) => {
    cliente ||= google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: ESCOPO, callback: () => {} });
    cliente.callback = r => {
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) return erro(new Error('O acesso ao Drive não foi permitido.'));
      token = r.access_token; vence = Date.now() + (r.expires_in - 60) * 1000; ok();
    };
    cliente.error_callback = () => erro(new Error('A janela de login foi fechada.'));
    cliente.requestAccessToken({ prompt: jaConectou ? '' : 'consent' });
  });
}
export function sair() { if (token) window.google?.accounts?.oauth2?.revoke(token); token = null; }

async function api(url, op = {}) {
  const r = await fetch(url, { ...op, headers: { Authorization: 'Bearer ' + token, ...op.headers } });
  if (r.status === 401) { token = null; throw new Error('O login do Google expirou. Toque em sincronizar.'); }
  if (!r.ok) { const e = new Error(`O Drive respondeu com erro ${r.status}. Tente de novo em instantes.`); e.status = r.status; throw e; }
  return r;
}
const json = async (u, o) => (await api(u, o)).json();
export const nome = async () => (await json('https://www.googleapis.com/drive/v3/about?fields=user(displayName)')).user?.displayName || '';

async function acha(nome, pai, pasta) {
  const q = `name='${nome}' and trashed=false and mimeType${pasta ? '=' : '!='}'application/vnd.google-apps.folder'` + (pai ? ` and '${pai}' in parents` : '');
  return (await json(`${API}?q=${encodeURIComponent(q)}&orderBy=createdTime&fields=files(id,md5Checksum)`)).files[0];
}
async function pasta(nome, pai) {
  const a = await acha(nome, pai, true); if (a) return a.id;
  return (await json(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nome, mimeType: 'application/vnd.google-apps.folder', ...(pai && { parents: [pai] }) }) })).id;
}
async function cria(nome, pai, texto) {
  const b = 'bolso' + Math.random().toString(36).slice(2), corpo = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nome, parents: [pai], mimeType: 'application/json' })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${texto}\r\n--${b}--`;
  return json(`${UP}?uploadType=multipart&fields=id,md5Checksum`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: corpo });
}
const atualiza = (id, texto) => json(`${UP}/${id}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: texto });
const le = async id => confere(await json(`${API}/${id}?alt=media`));

/* `h` liga ao app: dados() texto() sync pendente() baixou(D) enviou() conflito(Drive) padrao() */
export async function sincronizar(h) {
  const y = h.sync;
  const raiz = await pasta('Bolso'), copias = await pasta('Cópias', raiz);
  let arq = await acha('bolso-dados.json', raiz);
  if (!arq) {
    if (!h.dados()) h.padrao();
    const rev = h.rev(), a = await cria('bolso-dados.json', raiz, h.texto()); y.md5 = a.md5Checksum; h.enviou(rev);
    arq = a;
  } else {
    const mudou = arq.md5Checksum !== y.md5, sujo = h.dados() && h.pendente();
    if (!h.dados() || (mudou && !sujo)) { const D = await le(arq.id); if (h.dados() && h.pendente()) return sincronizar(h); y.md5 = arq.md5Checksum; h.baixou(D); }
    else if (!mudou && sujo) await envia();
    else if (mudou && sujo) {
      const D = await le(arq.id);
      if (mesmoConteudo(D, h.dados())) { y.md5 = arq.md5Checksum; h.enviou(h.rev()); }
      else {
        const escolha = await h.conflito(D);
        if (!escolha) return 'cancelado';
        const carimbo = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
        if (escolha === 'drive') { await cria(`bolso-conflito-${carimbo}-aparelho.json`, copias, h.texto()); y.md5 = arq.md5Checksum; h.baixou(D); }
        else { await cria(`bolso-conflito-${carimbo}-drive.json`, copias, JSON.stringify(D)); await envia(); }
      }
    }
  }
  const mes = mesDe(h.hoje());
  if (y.backup !== mes) {
    const n = `bolso-backup-${mes}.json`;
    if (!await acha(n, copias)) await cria(n, copias, h.texto());
    y.backup = mes;
  }
  return 'ok';
  async function envia() { const rev = h.rev(), a = await atualiza(arq.id, h.texto()); y.md5 = a.md5Checksum; h.enviou(rev); }
}
