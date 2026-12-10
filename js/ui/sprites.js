// All artwork of the game, drawn as inline SVG in code: elves with outfits,
// gifts, machines, sleighs, reindeer and icons. No external graphics.
import { itemById } from '../core/wardrobe.js';

const INK = '#1E2A4A';
const SW = 'stroke="#1E2A4A" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const SKIN = ['#FFD9B8', '#F1C27D', '#C68642', '#8D5524', '#FFE0BD', '#E0AC69'];

function svg(viewBox, body, cls = '', label = '') {
  const aria = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"';
  return `<svg class="${cls}" viewBox="${viewBox}" ${aria} xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

// ---------------------------------------------------------------- icons
const ICONS = {
  gingerbread: `<path d="M16 3a5 5 0 0 1 4.6 7H25a3 3 0 0 1 0 6h-4l3 9a3 3 0 0 1-5.6 2L16 22l-2.4 5a3 3 0 0 1-5.6-2l3-9H7a3 3 0 0 1 0-6h4.4A5 5 0 0 1 16 3z" fill="#C97B3C" ${SW.replace('3"', '2"')}/><circle cx="14" cy="7.5" r="1" fill="${INK}"/><circle cx="18" cy="7.5" r="1" fill="${INK}"/><circle cx="16" cy="14" r="1.2" fill="#F4F7FB"/><circle cx="16" cy="18" r="1.2" fill="#F4F7FB"/>`,
  star: `<path d="M16 3l3.9 8 8.6 1.2-6.3 6 1.6 8.6L16 22.7l-7.8 4.1 1.6-8.6-6.3-6L12.1 11z" fill="#FFB547" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  stardust: `<path d="M16 4l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" fill="#B9A7FF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="25" cy="24" r="2.5" fill="#B9A7FF" stroke="${INK}" stroke-width="1.5"/>`,
  clock: `<circle cx="16" cy="17" r="11" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5"/><path d="M16 10v7l5 3" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/><path d="M12 3h8" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  factory: `<path d="M4 27V14l7 4v-4l7 4v-4l7 4V6h3v21z" fill="#E5484D" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><rect x="8" y="20" width="4" height="4" fill="#FFB547"/><rect x="15" y="20" width="4" height="4" fill="#FFB547"/>`,
  lab: `<path d="M12 4h8M13 4v8L6 25a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3l-7-13V4" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M9 20h14l3 5a2 2 0 0 1-2 3H8a2 2 0 0 1-2-3z" fill="#2F9E6E"/><circle cx="14" cy="23" r="1.5" fill="#F4F7FB"/>`,
  letter: `<rect x="4" y="7" width="24" height="18" rx="3" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5"/><path d="M5 9l11 8 11-8" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="24" cy="21" r="3" fill="#E5484D"/>`,
  friends: `<circle cx="11" cy="11" r="5" fill="#FFB547" stroke="${INK}" stroke-width="2.5"/><circle cx="22" cy="12" r="4" fill="#2F9E6E" stroke="${INK}" stroke-width="2.5"/><path d="M3 27a8 8 0 0 1 16 0zM16 27a6.5 6.5 0 0 1 13 0z" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
  more: `<circle cx="8" cy="16" r="3" fill="${INK}"/><circle cx="16" cy="16" r="3" fill="${INK}"/><circle cx="24" cy="16" r="3" fill="${INK}"/>`,
  gear: `<path d="M16 5l2 3 3.5-1 .5 3.5 3.5 1-1.5 3 2 3-3 1.5v3.5l-3.5-.5-2 3-2-2-3 1.5-1-3.5-3.5-.5 1-3.5-2.5-2.5 3-1.5V9l3.5.5z" fill="#C9D6EA" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="16" r="4" fill="#F4F7FB" stroke="${INK}" stroke-width="2"/>`,
  cocoa: `<path d="M6 12h17v8a7 7 0 0 1-7 7h-3a7 7 0 0 1-7-7z" fill="#E5484D" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M23 14h2a3 3 0 0 1 0 6h-2" fill="none" stroke="${INK}" stroke-width="2.5"/><path d="M10 9c0-2 2-2 2-4M15 9c0-2 2-2 2-4" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><ellipse cx="14.5" cy="12" rx="8" ry="1.6" fill="#7A4A12"/>`,
  snowball: `<circle cx="16" cy="16" r="10" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5"/><path d="M11 12a4 4 0 0 1 5-3" fill="none" stroke="#C9D6EA" stroke-width="2.5" stroke-linecap="round"/>`,
  eye: `<path d="M3 16s5-9 13-9 13 9 13 9-5 9-13 9S3 16 3 16z" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5"/><circle cx="16" cy="16" r="4.5" fill="${INK}"/>`,
  trophy: `<path d="M9 4h14v7a7 7 0 0 1-14 0z" fill="#FFB547" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 7H5a4 4 0 0 0 4 6M23 7h4a4 4 0 0 1-4 6" fill="none" stroke="${INK}" stroke-width="2.5"/><path d="M16 18v4M11 27h10l-1-5h-8z" fill="#FFB547" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
  lock: `<rect x="7" y="14" width="18" height="13" rx="3" fill="#FFB547" stroke="${INK}" stroke-width="2.5"/><path d="M11 14v-3a5 5 0 0 1 10 0v3" fill="none" stroke="${INK}" stroke-width="2.5"/>`,
  warning: `<path d="M16 4l13 23H3z" fill="#E5484D" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 12v7" stroke="#F4F7FB" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="23" r="1.7" fill="#F4F7FB"/>`,
  sleigh: `<path d="M4 18h18l4-7h3l-4 11a5 5 0 0 1-5 3H6z" fill="#E5484D" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M3 28h23" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  sound: `<path d="M5 12h5l7-6v20l-7-6H5z" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M21 11a7 7 0 0 1 0 10M24 8a11 11 0 0 1 0 16" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  mute: `<path d="M5 12h5l7-6v20l-7-6H5z" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M21 12l7 8M28 12l-7 8" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  calendar: `<rect x="4" y="6" width="24" height="22" rx="3" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5"/><path d="M4 12h24" stroke="${INK}" stroke-width="2.5"/><rect x="4" y="6" width="24" height="6" rx="3" fill="#E5484D" stroke="${INK}" stroke-width="2.5"/><text x="16" y="25" font-size="11" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" fill="${INK}">24</text>`,
  hanger: `<path d="M16 9a3 3 0 1 1 3-3M16 9v3L4 22a2 2 0 0 0 1 3h22a2 2 0 0 0 1-3L16 12" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  user: `<circle cx="16" cy="11" r="6" fill="#FFB547" stroke="${INK}" stroke-width="2.5"/><path d="M5 28a11 11 0 0 1 22 0z" fill="#F4F7FB" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
  settings: `<path d="M16 5l2 3 3.5-1 .5 3.5 3.5 1-1.5 3 2 3-3 1.5v3.5l-3.5-.5-2 3-2-2-3 1.5-1-3.5-3.5-.5 1-3.5-2.5-2.5 3-1.5V9l3.5.5z" fill="#F4F7FB" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="16" r="4" fill="#FFB547" stroke="${INK}" stroke-width="2"/>`,
  shield: `<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill="#2F9E6E" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M11 16l4 4 6-8" fill="none" stroke="#F4F7FB" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  bell: `<path d="M8 22c2-2 2-6 2-9a6 6 0 0 1 12 0c0 3 0 7 2 9z" fill="#FFB547" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="16" cy="25" r="2.5" fill="#E5484D" stroke="${INK}" stroke-width="2"/>`,
  arrowLeft: `<path d="M20 6L10 16l10 10" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  arrowRight: `<path d="M12 6l10 10-10 10" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M9 9l14 14M23 9L9 23" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`,
  ticket: `<path d="M4 10h24v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z" fill="#FFB547" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 10v12" stroke="${INK}" stroke-width="2" stroke-dasharray="2 2"/>`,
  flame: `<path d="M16 4c1 5 7 7 7 14a7 7 0 0 1-14 0c0-4 3-5 3-9 2 1 3 3 3 5 2-2 1-7 1-10z" fill="#FFB547" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
};

export function icon(name, cls = 'icon', label = '') {
  return svg('0 0 32 32', ICONS[name] ?? '', cls, label);
}

// ---------------------------------------------------------------- gifts
const GIFTS = {
  teddy: `<circle cx="10" cy="9" r="5" fill="#B07A45" ${SW}/><circle cx="30" cy="9" r="5" fill="#B07A45" ${SW}/><circle cx="20" cy="20" r="13" fill="#C98C52" ${SW}/><ellipse cx="20" cy="25" rx="6" ry="4.5" fill="#F1D3B0" stroke="${INK}" stroke-width="2"/><circle cx="15" cy="17" r="1.8" fill="${INK}"/><circle cx="25" cy="17" r="1.8" fill="${INK}"/><ellipse cx="20" cy="23" rx="2.2" ry="1.6" fill="${INK}"/>`,
  football: `<circle cx="20" cy="20" r="15" fill="#F4F7FB" ${SW}/><path d="M20 13l6 4.5-2.3 7h-7.4L14 17.5z" fill="${INK}"/><path d="M20 13V6M26 17.5l6.5-2.5M23.7 24.5l4 5.5M16.3 24.5l-4 5.5M14 17.5L7.5 15" stroke="${INK}" stroke-width="2"/>`,
  headphones: `<path d="M8 24v-4a12 12 0 0 1 24 0v4" fill="none" ${SW} stroke-width="4"/><rect x="4" y="21" width="9" height="13" rx="4" fill="#E5484D" ${SW}/><rect x="27" y="21" width="9" height="13" rx="4" fill="#E5484D" ${SW}/>`,
  sneaker: `<path d="M4 28V15h10l4 4c5 1 10 1 13 3a5 5 0 0 1 3 4v2z" fill="#F4F7FB" ${SW}/><path d="M4 28h30v4H4z" fill="#2F9E6E" ${SW}/><path d="M17 19l-2 3M21 20l-2 3M25 21l-2 3" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M4 20h7" stroke="#E5484D" stroke-width="3"/>`,
  console: `<path d="M8 13h24a6 6 0 0 1 6 7l-1 7a4 4 0 0 1-7 2l-3-3H13l-3 3a4 4 0 0 1-7-2l-1-7a6 6 0 0 1 6-7z" fill="#3E7CE0" ${SW}/><path d="M11 17v6M8 20h6" stroke="#F4F7FB" stroke-width="2.5" stroke-linecap="round"/><circle cx="27" cy="18" r="2" fill="#FFB547"/><circle cx="31" cy="22" r="2" fill="#E5484D"/>`,
  suitcase: `<rect x="3" y="11" width="34" height="24" rx="4" fill="#2F9E6E" ${SW}/><path d="M14 11V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" fill="none" ${SW}/><path d="M3 21h34" stroke="${INK}" stroke-width="2.5"/><rect x="17" y="19" width="6" height="5" rx="1" fill="#FFB547" stroke="${INK}" stroke-width="2"/><circle cx="9" cy="36" r="2" fill="${INK}"/><circle cx="31" cy="36" r="2" fill="${INK}"/>`,
};
const WRAP = { teddy: ['#E5484D', '#FFB547'], football: ['#2F9E6E', '#F4F7FB'], headphones: ['#3E7CE0', '#FFB547'], sneaker: ['#FFB547', '#E5484D'], console: ['#8E7CFF', '#F4F7FB'], suitcase: ['#E5484D', '#2F9E6E'] };

export function gift(id, cls = 'gift', label = '') {
  return svg('0 0 40 40', GIFTS[id] ?? '', cls, label);
}

/** A wrapped present in the colours of its gift type. */
export function present(id, cls = 'present') {
  const [paper, ribbon] = WRAP[id] ?? WRAP.teddy;
  return svg('0 0 40 40', `<rect x="5" y="13" width="30" height="23" rx="3" fill="${paper}" ${SW}/><rect x="3" y="9" width="34" height="8" rx="2" fill="${paper}" ${SW}/><path d="M20 9v27" stroke="${ribbon}" stroke-width="5"/><path d="M20 9c-3-6-10-6-8-1 1 2 5 2 8 1 3 1 7 1 8-1 2-5-5-5-8 1z" fill="${ribbon}" stroke="${INK}" stroke-width="2"/>`, cls);
}

// ---------------------------------------------------------------- elves
function hat(itemId) {
  const it = itemById[itemId];
  if (!it) return '';
  const c = it.color;
  const t = it.trim;
  switch (itemId) {
    case 'hat_beanie': return `<path d="M17 24a15 13 0 0 1 30 0z" fill="${c}" ${SW}/><rect x="15" y="21" width="34" height="6" rx="3" fill="${t}" ${SW}/><circle cx="32" cy="9" r="4" fill="${t}" ${SW}/>`;
    case 'hat_bucket': return `<path d="M20 22l3-11h18l3 11z" fill="${c}" ${SW}/><ellipse cx="32" cy="23" rx="19" ry="4" fill="${c}" ${SW}/>`;
    case 'hat_crown': return `<path d="M19 24l-1-14 7 6 7-9 7 9 7-6-1 14z" fill="${c}" ${SW}/><circle cx="32" cy="18" r="2" fill="${t}"/>`;
    case 'hat_earmuffs': return `<path d="M16 28a16 16 0 0 1 32 0" fill="none" ${SW} stroke-width="4"/><circle cx="16" cy="30" r="6" fill="${c}" ${SW}/><circle cx="48" cy="30" r="6" fill="${c}" ${SW}/>`;
    case 'hat_antlers': return `<path d="M22 22c-6-5-7-12-4-16M20 14l-6-2M42 22c6-5 7-12 4-16M44 14l6-2" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M22 22c-6-5-7-12-4-16M42 22c6-5 7-12 4-16" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
    default: return `<path d="M16 25C18 14 28 5 46 6c-6 5-8 11-6 19z" fill="${c}" ${SW}/><rect x="14" y="21" width="34" height="7" rx="3.5" fill="${t}" ${SW}/><circle cx="47" cy="7" r="4.5" fill="${t}" ${SW}/>`;
  }
}

function scarf(itemId) {
  const it = itemById[itemId];
  if (!it) return '';
  const stripe = itemId === 'scarf_stripes' || itemId === 'scarf_candy' ? `<path d="M25 47h4M33 47h4M41 47h2M37 54v4" stroke="${it.trim}" stroke-width="3"/>` : '';
  return `<path d="M20 44c8 4 16 4 24 0l1 6c-8 4-18 4-26 0z" fill="${it.color}" ${SW}/><path d="M36 48l2 12 6-1-3-12z" fill="${it.color}" ${SW}/>${stripe}`;
}

function shoes(itemId) {
  const it = itemById[itemId];
  const c = it ? it.color : '#7A4A12';
  const t = it ? it.trim : '#7A4A12';
  const curl = itemId === 'shoes_curly' ? `<path d="M12 74c-4 0-5-4-2-5M52 74c4 0 5-4 2-5" fill="none" ${SW}/>` : '';
  const blade = itemId === 'shoes_skates' ? `<path d="M14 79h12M38 79h12" stroke="${t}" stroke-width="3" stroke-linecap="round"/>` : '';
  return `<path d="M14 70h12v5H12a3 3 0 0 1 2-5zM38 70h12a3 3 0 0 1 2 5H38z" fill="${c}" ${SW}/><path d="M16 72h6M40 72h6" stroke="${t}" stroke-width="2"/>${curl}${blade}`;
}

function accessory(itemId) {
  const it = itemById[itemId];
  if (!it) return '';
  switch (itemId) {
    case 'acc_sunglasses': return `<path d="M20 33h24" stroke="${INK}" stroke-width="2.5"/><rect x="20" y="30" width="10" height="7" rx="3" fill="${it.color}" stroke="${INK}" stroke-width="2"/><rect x="34" y="30" width="10" height="7" rx="3" fill="${it.color}" stroke="${INK}" stroke-width="2"/><path d="M22 32h3" stroke="${it.trim}" stroke-width="1.5"/>`;
    case 'acc_headphones': return `<path d="M17 34a15 15 0 0 1 30 0" fill="none" stroke="${it.trim}" stroke-width="3"/><rect x="13" y="31" width="7" height="10" rx="3" fill="${it.color}" stroke="${INK}" stroke-width="2"/><rect x="44" y="31" width="7" height="10" rx="3" fill="${it.color}" stroke="${INK}" stroke-width="2"/>`;
    case 'acc_bell': return `<path d="M28 52c1-2 1-5 4-5s3 3 4 5z" fill="${it.color}" stroke="${INK}" stroke-width="2"/><circle cx="32" cy="53" r="1.5" fill="${INK}"/>`;
    case 'acc_candycane': return `<path d="M52 70V50a4 4 0 0 1 8 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M52 70V50a4 4 0 0 1 8 0" fill="none" stroke="${it.color}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="3 3"/>`;
    case 'acc_star': return `<path d="M54 44l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5z" fill="${it.color}" stroke="${INK}" stroke-width="1.5"/>`;
    default: return '';
  }
}

/**
 * An elf. outfit = { hat, scarf, shoes, acc } (item ids or null), look = 0..5
 * pose: 'idle' | 'work'
 */
export function elf({ outfit = {}, look = 0, cls = 'elf', label = '', tunic = '#2F9E6E' } = {}) {
  const skin = SKIN[look % SKIN.length];
  const body = `
    <path d="M18 68l2-20h24l2 20z" fill="${tunic}" ${SW}/>
    <path d="M18 66h28" stroke="#FFB547" stroke-width="3"/>
    ${shoes(outfit.shoes)}
    <path d="M18 52l-6 8M46 52l6 8" ${SW} stroke-width="5"/>
    <path d="M18 52l-6 8M46 52l6 8" stroke="${skin}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M12 30l-8-6 10 0M52 30l8-6-10 0" fill="${skin}" ${SW}/>
    <circle cx="32" cy="32" r="15" fill="${skin}" ${SW}/>
    <circle cx="26" cy="32" r="2" fill="${INK}"/><circle cx="38" cy="32" r="2" fill="${INK}"/>
    <circle cx="23" cy="37" r="2.5" fill="#F28B8B" opacity=".7"/><circle cx="41" cy="37" r="2.5" fill="#F28B8B" opacity=".7"/>
    <path d="M28 39q4 3 8 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    ${scarf(outfit.scarf)}
    ${accessory(outfit.acc)}
    ${hat(outfit.hat ?? 'hat_zipfel')}`;
  return svg('0 0 64 82', body, cls, label);
}

// ---------------------------------------------------------------- scenery
export function sleigh(cls = 'sleigh') {
  return svg('0 0 120 60', `
    <g class="reindeer">
      <path d="M96 30c2-6 6-8 10-8l4-6M106 22l6-2M104 18l-2-6" fill="none" stroke="#7A4A12" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="90" cy="36" rx="12" ry="7" fill="#B07A45" ${SW}/>
      <circle cx="104" cy="27" r="6" fill="#B07A45" ${SW}/>
      <circle cx="110" cy="28" r="2.5" fill="#E5484D"/>
      <path d="M82 42v8M88 42v8M94 42v8M98 42v8" ${SW}/>
    </g>
    <path d="M60 38h22" stroke="${INK}" stroke-width="2"/>
    <path d="M8 26h46l6-10h6l-6 22a8 8 0 0 1-8 6H14a8 8 0 0 1-8-8z" fill="#E5484D" ${SW}/>
    <path d="M12 32h40" stroke="#FFB547" stroke-width="3"/>
    <path d="M4 52h58a6 6 0 0 0 6-6" fill="none" ${SW}/>
    <path d="M14 44v8M50 44v8" ${SW}/>`, cls);
}

export function machine(station, level, cls = 'machine') {
  const colors = { make: '#E5484D', pack: '#3E7CE0', ship: '#2F9E6E' };
  const c = colors[station] ?? '#FFB547';
  return svg('0 0 48 48', `
    <rect x="5" y="14" width="38" height="28" rx="6" fill="${c}" ${SW}/>
    <rect x="11" y="20" width="16" height="10" rx="3" fill="#F4F7FB" ${SW}/>
    <circle cx="35" cy="25" r="4" fill="#FFB547" ${SW}/>
    <path d="M14 8h6v6h-6zM28 4h6v10h-6z" fill="#C9D6EA" ${SW}/>
    <text x="19" y="28.5" font-size="9" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" fill="${INK}">${level}</text>`, cls);
}

export function snowPile(cls = 'snowpile') {
  return svg('0 0 200 30', `<path d="M0 30c10-14 22-18 34-10 8-12 24-14 34-2 10-10 26-10 34 2 12-10 26-8 34 4 10-8 24-10 34 0 10-6 22-4 30 6z" fill="#F4F7FB" stroke="#C9D6EA" stroke-width="2"/>`, cls);
}

export function logo(cls = 'logo') {
  return svg('0 0 64 64', `<rect x="4" y="4" width="56" height="56" rx="16" fill="#1E2A4A"/>
    <path d="M8 46h48" stroke="#F4F7FB" stroke-width="4" stroke-linecap="round"/>
    <circle cx="14" cy="50" r="3" fill="#FFB547"/><circle cx="32" cy="50" r="3" fill="#FFB547"/><circle cx="50" cy="50" r="3" fill="#FFB547"/>
    <rect x="18" y="24" width="28" height="20" rx="3" fill="#E5484D" stroke="#F4F7FB" stroke-width="3"/>
    <path d="M32 24v20" stroke="#FFB547" stroke-width="4"/>
    <path d="M32 24c-3-7-11-7-9-1 1 2 6 2 9 1 3 1 8 1 9-1 2-6-6-6-9 1z" fill="#FFB547" stroke="#F4F7FB" stroke-width="2"/>`, cls, 'Jinglebelt');
}
