// Verificações antes de publicar: sintaxe, versões iguais, arquivos do cache e nada com cara de dado financeiro.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const erros = [], le = f => readFileSync(new URL('../app/' + f, import.meta.url), 'utf8');
for (const f of ['app.js', 'telas.js', 'calc.js', 'csv.js', 'drive.js', 'config.js', 'demo.js', 'sw.js']) try { execFileSync(process.execPath, ['--check', new URL('../app/' + f, import.meta.url).pathname], { stdio: 'pipe' }); } catch (e) { erros.push(`${f}: ${e.stderr}`); }
const v = f => le(f).match(/const VERSAO = '([^']+)'/)?.[1];
if (v('app.js') !== v('sw.js')) erros.push(`Versões diferentes: app.js ${v('app.js')}, sw.js ${v('sw.js')}`);
for (const f of eval(le('sw.js').match(/const ARQUIVOS = (\[[^\]]+\])/)[1]).slice(1)) if (!existsSync(new URL('../app/' + f, import.meta.url))) erros.push(`O sw.js guarda ${f}, que não existe`);
if (/client_?secret|GOCSPX/i.test(le('config.js'))) erros.push('Não coloque o client secret no config.js');
let arqs = ''; try { arqs = execFileSync('git', ['ls-files'], { encoding: 'utf8' }); } catch { }
for (const f of arqs.split('\n')) if (/\.(csv|xlsx?|ofx)$|(backup|dados|conflito|ajustes).*\.json$/i.test(f)) erros.push(`Parece dado financeiro: ${f}`);
if (erros.length) { console.error(erros.join('\n')); process.exit(1); }
console.log('Tudo certo, versão ' + v('app.js'));
