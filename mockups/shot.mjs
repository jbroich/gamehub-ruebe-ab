import {createRequire} from 'module'; import fs from 'fs'; import http from 'http'; import path from 'path'; import {execSync} from 'child_process';
const require = createRequire('/usr/lib/node_modules/'); let pw; try { pw = (await import('playwright')).default ?? await import('playwright'); } catch { pw = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright'); }
const esbuild = await import('esbuild');
const names = process.argv.slice(2);
const srv = http.createServer((q, s) => { const f = path.join(process.cwd(), decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } const t = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2'}[path.extname(f)] || 'application/octet-stream'; s.writeHead(200, {'content-type': t}); s.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await pw.chromium.launch({args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
for (const n of names) {
  await esbuild.build({entryPoints: [n + '.js'], bundle: true, format: 'iife', outfile: 'out/' + n + '.bundle.js', logLevel: 'error'});
  const p = await b.newPage({viewport: {width: 1280, height: 720}, deviceScaleFactor: 2});
  p.on('console', m => m.type() === 'error' && console.log(n, m.text())); p.on('pageerror', e => console.log(n, 'ERR', e.stack));
  const t = Date.now();
  await p.goto(`http://localhost:${port}/${n}.html`);
  await p.waitForFunction(() => document.title === 'done', null, {timeout: 280000}).catch(e => console.log(n, 'timeout'));
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({path: `out/${n}.png`}); console.log(n, Date.now() - t, 'ms'); await p.close();
}
await b.close(); srv.close();
