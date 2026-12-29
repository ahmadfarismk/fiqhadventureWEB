// The 8 room pictures, drawn as SVG (no image files). i < 0 = an empty slot.
const G = '#E0A03C', T = '#186A72', N = '#0E1A33', L = '#2C8F5F', C = '#F4EFE4', dots = (y) => `<circle cx="38" cy="${y}" r="8" fill="${G}"/><circle cx="62" cy="${y}" r="8" fill="${G}"/>`;
const P = [
  `<path d="M20 45 26 8 46 28ZM80 45 74 8 54 28Z" fill="${G}"/><circle cx="50" cy="56" r="33" fill="${G}"/><circle cx="38" cy="50" r="4.5" fill="${N}"/><circle cx="62" cy="50" r="4.5" fill="${N}"/><circle cx="50" cy="62" r="4" fill="#B4442E"/>`,
  `<path d="M70 14A40 40 0 1 0 70 86 44 44 0 0 1 70 14Z" fill="${G}"/>`,
  `<path d="M50 95V10" stroke="${L}" stroke-width="5"/>${[26, 41, 56, 71, 86].map(dots).join('')}`,
  `<path d="M50 8 61 38 92 39 67 58 76 88 50 70 24 88 33 58 8 39 39 38Z" fill="${G}"/>`,
  `<path d="M50 5 82 40 50 75 18 40Z" fill="${T}"/><path d="M50 5V75M18 40H82" stroke="${C}" stroke-width="3"/><path d="M50 75 38 95" stroke="${N}" stroke-width="3"/>`,
  `<path d="M50 8V60H84Z" fill="${T}"/><path d="M50 6V66" stroke="${N}" stroke-width="5"/><path d="M8 66H92L74 90H26Z" fill="${N}"/>`,
  `<path d="M10 20H50V82H10Z" fill="${T}"/><path d="M50 20H90V82H50Z" fill="${L}"/><path d="M50 20V82" stroke="${C}" stroke-width="3"/>`,
  `<circle cx="50" cy="38" r="26" fill="${G}"/><path d="M38 62H62V82H38Z" fill="${N}"/>${[-70, -35, 0, 35, 70].map((a) => `<path d="M50 6V-6" transform="rotate(${a} 50 38)" stroke="${G}" stroke-width="4"/>`).join('')}`];
export const pic = (i, size) => `<svg class="nt-pic" viewBox="0 -8 100 108" width="${size}" height="${size}" aria-hidden="true">${P[i] ?? '<rect x="10" y="10" width="80" height="80" rx="10" fill="none" stroke="#7A879B" stroke-width="4" stroke-dasharray="10 8"/>'}</svg>`;
