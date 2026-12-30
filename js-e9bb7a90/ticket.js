// What the till puts on a receipt: number, time, serial and barcode. build.mjs uses it for the flat receipt, receipt.js for the hanging one.
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const two = n => String(n).padStart(2, '0');

// The date of an article: 26 JUL with a day, DEC 2026 with a month only, nothing for a draft.
export function posted(date = '') {
  const [year, month, day] = date.split('-');
  return !+month ? '' : day ? `${day} ${MONTHS[month - 1]}` : `${MONTHS[month - 1]} ${year}`;
}

// minutes: the reading time of each article. The clock is the till's own, wherever the reader is.
export function ticket(minutes, { series, zone }, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const total = minutes.reduce((a, b) => a + b, 0);
  return {
    total,
    number: hour + minute,
    stamp: `${day} ${MONTHS[month - 1]} ${year}   ${two(hour % 12 || 12)}:${minute}${hour < 12 ? 'AM' : 'PM'}`,
    serial: `${series}-${year.slice(2)}${month}${day}-${two(minutes.length)}${two(total)}`,
  };
}

/* ---------- CODE 128 ---------- */
// Every sign is three bars and three gaps, 11 modules wide. These are the widths of signs 0 to 105, then the stop sign.
const SIGNS = [...('212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212'
  + '223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331'
  + '132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124'
  + '121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112'
  + '421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232').match(/.{6}/g), '2331112'];

// Set C packs two digits into one sign, so long runs of digits use it; the rest goes in set B. Gives [from, width] of each bar and the full width, in modules.
export function code128(text) {
  const signs = []; let set = '';
  const use = (next, start, change) => { if (next !== set) signs.push(set ? change : start); set = next; };
  for (let i = 0; i < text.length;) {
    const run = text.slice(i).match(/^\d*/)[0].length, worth = set === 'C' ? 2 : !i || i + run === text.length ? 4 : 6;
    if (run % 2 === 0 && run >= worth) { use('C', 105, 99); signs.push(+text.slice(i, i + 2)); i += 2; }
    else { use('B', 104, 100); signs.push(text.charCodeAt(i) - 32); i++; }
  }
  signs.push(signs.reduce((sum, sign, i) => sum + sign * i) % 103, 106);
  const bars = []; let wide = 0;
  [...signs.map(n => SIGNS[n]).join('')].forEach((width, i) => { if (i % 2 === 0) bars.push([wide, +width]); wide += +width; });
  return { bars, wide };
}
