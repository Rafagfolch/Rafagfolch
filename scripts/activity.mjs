// Draws activity.svg from the public contribution calendar. No dependencies, no token.
import { writeFileSync } from 'node:fs';

const user = process.env.PROFILE_USER || 'Rafagfolch';
const firstYear = Number(process.env.FIRST_YEAR || 2025);
const now = new Date();
const today = now.toISOString().slice(0, 10);

const days = new Map();
for (let y = firstYear; y <= now.getUTCFullYear(); y++) {
  const res = await fetch(`https://github.com/users/${user}/contributions?from=${y}-01-01&to=${y}-12-31`);
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const html = await res.text();
  const tips = new Map([...html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]*)</g)].map(m => [m[1], m[2].trim()]));
  for (const [tag] of html.matchAll(/<td[^>]*data-date="[^"]+"[^>]*>/g)) {
    const date = /data-date="([^"]+)"/.exec(tag)[1];
    const tip = tips.get(/\bid="([^"]+)"/.exec(tag)?.[1]);
    const n = /^No contributions/.test(tip) ? 0 : parseInt(tip?.replace(/,/g, ''), 10);
    if (Number.isNaN(n)) throw new Error(`Could not read ${date}: the page layout may have changed`);
    if (date <= today && date.startsWith(String(y))) days.set(date, n);
  }
}
const list = [...days].sort((a, b) => (a[0] < b[0] ? -1 : 1));
if (list.length < 30) throw new Error('Too few days read; keeping the old card');

const total = list.reduce((s, d) => s + d[1], 0);
let best = { n: 0 }, run = 0;
list.forEach(([, n], i) => {
  run = n ? run + 1 : 0;
  if (run > best.n) best = { n: run, from: list[i - run + 1][0], to: list[i][0] };
});
let end = list.length - 1;
if (!list[end][1]) end--; // today may still be empty
let current = 0;
while (end - current >= 0 && list[end - current][1]) current++;

const fmt = d => new Date(d + 'T00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const since = list.find(d => d[1])?.[0] ?? today;

// activity wave: the last 60 days, square-root scaled so quiet days stay visible
const wave = list.slice(-60).map(d => d[1]);
const peak = Math.max(1, ...wave);
const pts = wave.map((n, i) => [6 + (i * 838) / (wave.length - 1), 78 - 66 * Math.sqrt(n / peak)]);
const line = pts.map(([x, y], i) => {
  if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
  const [px, py] = pts[i - 1], mx = ((px + x) / 2).toFixed(1);
  return `C${mx} ${py.toFixed(1)} ${mx} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
}).join('');

const month = new Date(since + 'T00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
writeFileSync('activity.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 850 116" width="850" height="116" role="img" aria-label="${total} contributions since ${month}">
<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="850" y2="0"><stop offset="0" stop-color="#ff1477"/><stop offset=".55" stop-color="#c23cf0"/><stop offset="1" stop-color="#6a4cff"/></linearGradient></defs>
<path d="${line}" fill="none" stroke="url(#g)" stroke-width="2" stroke-linecap="round"/>
<g font-family="-apple-system,'Segoe UI',Helvetica,Arial,sans-serif" font-size="13" fill="#8b949e"><text x="6" y="106">${total.toLocaleString('en-US')} contributions since ${month}</text><text x="844" y="106" text-anchor="end">last 60 days</text></g>
</svg>
`);
console.log({ total, since });
