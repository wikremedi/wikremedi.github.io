// Fetches the public contribution calendar from GitHub: node tools/contributions.mjs [user] [file=content/github.json]
// The nightly job in the public repository runs this file too, see pages/.github.
import fs from 'fs';
const [user = 'wikremedi', out] = process.argv.slice(2), file = out || new URL('../content/github.json', import.meta.url);
const res = await fetch(`https://github.com/users/${user}/contributions`, { headers: { 'x-requested-with': 'XMLHttpRequest' } });
if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
const html = await res.text(), tips = new Map([...html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>\s*([\d,]+|No) contribution/g)].map(m => [m[1], m[2] === 'No' ? 0 : +m[2].replace(/,/g, '')]));
const cells = [...html.matchAll(/<td\b[^>]*\bdata-date="[^>]*>/g)].map(([t]) => ({ date: t.match(/data-date="([^"]+)"/)[1], id: t.match(/\bid="([^"]+)"/)[1], level: +t.match(/data-level="(\d)"/)[1] })).sort((a, b) => a.date < b.date ? -1 : 1);
if (cells.length < 360 || cells.some(c => !tips.has(c.id))) throw new Error(`The page looks different: ${cells.length} days, ${tips.size} counts`);
for (let i = 1; i < cells.length; i++) if (Date.parse(cells[i].date) - Date.parse(cells[i - 1].date) !== 864e5) throw new Error(`A day is missing before ${cells[i].date}`);
const next = JSON.stringify({ start: cells[0].date, counts: cells.map(c => tips.get(c.id)), levels: cells.map(c => c.level) });
const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''; fs.writeFileSync(file, next + '\n');
console.log(`${cells[0].date} to ${cells.at(-1).date}, ${cells.reduce((a, c) => a + tips.get(c.id), 0)} contributions${before.trim() === next ? ', nothing new' : ''}`);
