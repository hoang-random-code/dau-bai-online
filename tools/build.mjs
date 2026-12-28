// joins the modules into one page, dist/index.html. No dependencies.
import fs from 'fs'; const R = new URL('../', import.meta.url), rd = p => fs.readFileSync(new URL(p, R), 'utf8');
const order = ['src/data.js', 'src/cards.js', 'src/engine.js', 'src/ai.js', 'src/decks.js', 'art/art.js', 'src/rules.js', 'src/stats.js', 'src/view.js', 'src/net.js', 'src/game.js', 'src/ui.js'];
const key = p => p.split('/').pop().replace('.js', ''); let js = "'use strict';const __m={};\n";
for (const f of order) {
  let s = rd(f); const ex = new Set();
  s = s.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?/gm, (_, n, p) => `const {${n.replace(/\s+as\s+/g, ':')}}=__m.${key(p)};`).replace(/import\s*\{([^}]*)\}\s*from\s*'([^']+)';?/g, (_, n, p) => `const {${n}}=__m.${key(p)};`);
  s = s.replace(/^export\s+(const|let|class|function\*?|async function)\s+(\w+)/gm, (_, k, n) => { ex.add(n); return `${k} ${n}`; });
  s = s.replace(/^export default .*$/gm, '');
  if (/^\s*(import|export)\s/m.test(s)) throw new Error('left over import/export in ' + f);
  js += `// ===== ${f}\n(()=>{${s}\n__m.${key(f)}={${[...ex].join(',')}};})();\n`;
}
if (js.includes('</script')) throw new Error('script tag in code');
const html = rd('src/index.src.html').replace('/*CSS*/', () => rd('src/style.css')).replace('/*JS*/', () => js);
fs.mkdirSync(new URL('dist/', R), { recursive: true }); fs.writeFileSync(new URL('dist/index.html', R), html); console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
