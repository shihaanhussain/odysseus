// Copies the built home page into docs/, where GitHub Pages serves it.
// Only index.html is copied: the page inlines its CSS and scripts.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.join(here, '..', 'dist', 'index.html');
const to = path.join(here, '..', '..', 'docs', 'index.html');
const html = fs.readFileSync(from, 'utf8');
if (/(src|href)="\/(?!\/)/.test(html)) throw Error('publish: a root-relative link would break on the /odysseus/ path');
if (/_astro\//.test(html)) throw Error('publish: the page points at a bundled file; inline it');
fs.writeFileSync(to, html);
console.log('published', path.relative(process.cwd(), to), (html.length / 1024).toFixed(0) + ' KB');
