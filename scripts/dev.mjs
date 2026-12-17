// Desarrollo local: construye dist/, lo reconstruye al cambiar archivos y arranca `netlify dev` sobre dist/.
// Los argumentos extra pasan a netlify dev (p. ej. `npm run dev -- --offline --port 8888`).
import { spawn } from 'node:child_process';
import process from 'node:process';
import console from 'node:console';
import { construir, vigilar } from './build.mjs';

// Desarrollo: también publica las páginas de muestra (paginas/_*.html) en dist/_muestras/.
console.log('dist listo:', construir(process.cwd(), undefined, process.env, { muestras: true }));
vigilar(process.cwd(), { muestras: true });
const netlify = spawn('npx', ['netlify', 'dev', ...process.argv.slice(2)], { stdio: 'inherit' });
netlify.on('exit', (codigo) => process.exit(codigo ?? 0));
for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, () => netlify.kill(senal));
