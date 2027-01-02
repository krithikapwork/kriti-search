// Makes docs/publisher/index.html and sw.js from the members' ones, so the two links are always the same app.
// Run after changing either: node tools/publisher-page.mjs
import fs from 'node:fs';
const DOCS = new URL('../docs/', import.meta.url), read = f => fs.readFileSync(new URL(f, DOCS), 'utf8');
const swap = (s, ...pairs) => { for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error('Expected once: ' + a); s = s.replace(a, () => b); } return s; };
export const page = () => swap(read('index.html').replace(/<meta name="claude:search"[^>]*>\n/, ''),
  ['<html lang="en">', '<html lang="en" data-app="publisher">'],
  ['<title>Kriti Search</title>', '<meta name="robots" content="noindex,nofollow">\n<title>Kriti Search - Publisher</title>'],
  ['name="apple-mobile-web-app-title" content="Kriti Search"', 'name="apple-mobile-web-app-title" content="Kriti Publisher"'],
  ['"./style.css"', '"../style.css"'], ['"./shruthi.css"', '"../shruthi.css"'], ['"./app.js"', '"../app.js"'],
  ['<body>', '<body>\n<div id="where"><span><b>PUBLISHER</b></span><a href="../">Open the members’ app ›</a></div>'],
  ['aria-label="Parts of the app" hidden>', 'aria-label="Parts of the app">'], ['"./bhagavatham/"', '"../bhagavatham/?from=publisher"'],
  ['<label for="pass">Passcode</label>', '<label for="pass">Publisher password</label>']);
export const worker = () => {
  const s = read('sw.js'), list = s.match(/const FILES = \[(.*?)\];/s)[1];
  const mine = f => f === './' || /^(manifest|icons\/)/.test(f);
  return swap(s, [list, list.replace(/'([^']+)'/g, (q, f) => mine(f) ? q : `'../${f}'`)], ["'kriti-app-", "'kriti-publisher-"],
    ["k !== CACHE && !/^kriti-(master|publisher|bhagavatham|tambura)-/.test(k)", "k !== CACHE && k.startsWith('kriti-publisher-')"],
    [/const OTHERS = .*\n/.exec(s)[0], ''], [/ {2}if \(OTHERS.*\n/.exec(s)[0], '']);
};
if (process.argv[1]?.endsWith('publisher-page.mjs')) { fs.writeFileSync(new URL('publisher/index.html', DOCS), page()); fs.writeFileSync(new URL('publisher/sw.js', DOCS), worker()); }
