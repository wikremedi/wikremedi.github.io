import { $, near } from './kit.js';
import { theme } from './theme.js';
import { card } from './card.js';
import { about } from './about.js';
import { days, renew } from './days.js';
import { copier, TICK } from './copy.js';
import { arrive, keySound, play, soundButton } from './sound.js';

theme(play);
soundButton($('.tool-sound'));
const id = card($('.stage'));
if (!location.hash || location.hash === '#id') arrive($('.card'));
const snow = $('.tool-snow');
snow.addEventListener('click', () => { const on = snow.getAttribute('aria-pressed') !== 'true'; snow.setAttribute('aria-pressed', on); snow.title = on ? 'Clear snow' : 'Let it snow'; id.snow(on); });
about($('#about'));
const word = $('.craft'); let pressed = false; const early = () => { pressed = !pressed; }; word?.addEventListener('click', early); // until the other side is there
renew($('#building')).then(() => {
  const calendar = days($('#building')); if (!word) return;
  const load = () => import('./muscle.js').then(m => { word.removeEventListener('click', early); m.muscle($('#building'), calendar, pressed); }).catch(() => {});
  if (location.hash === '#muscle') load(); else near(word, 900, load);
});
const handle = $('[data-copy]');
copier(handle, { text: () => handle.dataset.copy, done: `<span aria-live="polite">Copied</span>${TICK(15)}`, wait: 1700, name: 'Copy my handle' });
[...$('.device').children].forEach((key, i) => keySound(key, .94 + .045 * i));

// The hanging receipt is heavy, so it only loads when you get near it. With less motion it hangs still.
const roll = $('.roll');
if (roll) {
  roll.dataset.near = false;
  near(roll, 850, () => { roll.dataset.near = true; import('./receipt.js').then(m => m.hang(roll)).catch(() => {}); });
}
