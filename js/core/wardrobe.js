// Elf wardrobe: purely cosmetic. All labels are invented fantasy brands.
export const SLOTS = ['hat', 'scarf', 'shoes', 'acc'];

export const LABELS = {
  frostfox: 'Frostfox',
  glitter: 'Glittergnome',
  flake: 'Flake & Sons',
  aurora: 'Aurora Atelier',
  crumb: 'Crumb Couture',
  penguin: 'Polar Penguin Co.',
  antler: 'Antlerworks',
};

// id, slot, label, colours used by the SVG renderer, source of the unlock
export const ITEMS = [
  { id: 'hat_zipfel', slot: 'hat', label: 'flake', color: '#E5484D', trim: '#F4F7FB', source: 'start' },
  { id: 'hat_beanie', slot: 'hat', label: 'frostfox', color: '#2F9E6E', trim: '#F4F7FB', source: 'advent' },
  { id: 'hat_bucket', slot: 'hat', label: 'penguin', color: '#FFB547', trim: '#7A4A12', source: 'advent' },
  { id: 'hat_crown', slot: 'hat', label: 'aurora', color: '#FFD166', trim: '#E5484D', source: 'advent' },
  { id: 'hat_earmuffs', slot: 'hat', label: 'glitter', color: '#8E7CFF', trim: '#F4F7FB', source: 'achievement' },
  { id: 'hat_antlers', slot: 'hat', label: 'antler', color: '#9B6A3C', trim: '#5B3A1E', source: 'group' },
  { id: 'scarf_knit', slot: 'scarf', label: 'crumb', color: '#2F9E6E', trim: '#F4F7FB', source: 'achievement' },
  { id: 'scarf_candy', slot: 'scarf', label: 'glitter', color: '#E5484D', trim: '#F4F7FB', source: 'advent' },
  { id: 'scarf_stripes', slot: 'scarf', label: 'flake', color: '#3E7CE0', trim: '#FFB547', source: 'advent' },
  { id: 'scarf_gold', slot: 'scarf', label: 'aurora', color: '#FFB547', trim: '#FFF3D6', source: 'achievement' },
  { id: 'scarf_aurora', slot: 'scarf', label: 'aurora', color: '#4FD1C5', trim: '#8E7CFF', source: 'group' },
  { id: 'shoes_sneaker', slot: 'shoes', label: 'frostfox', color: '#F4F7FB', trim: '#E5484D', source: 'advent' },
  { id: 'shoes_boots', slot: 'shoes', label: 'penguin', color: '#5B3A1E', trim: '#F4F7FB', source: 'advent' },
  { id: 'shoes_curly', slot: 'shoes', label: 'crumb', color: '#2F9E6E', trim: '#FFB547', source: 'achievement' },
  { id: 'shoes_skates', slot: 'shoes', label: 'glitter', color: '#C9D6EA', trim: '#3E7CE0', source: 'achievement' },
  { id: 'acc_sunglasses', slot: 'acc', label: 'frostfox', color: '#1E2A4A', trim: '#FFB547', source: 'advent' },
  { id: 'acc_headphones', slot: 'acc', label: 'penguin', color: '#E5484D', trim: '#1E2A4A', source: 'advent' },
  { id: 'acc_bell', slot: 'acc', label: 'flake', color: '#FFB547', trim: '#7A4A12', source: 'achievement' },
  { id: 'acc_candycane', slot: 'acc', label: 'crumb', color: '#E5484D', trim: '#F4F7FB', source: 'achievement' },
  { id: 'acc_star', slot: 'acc', label: 'aurora', color: '#FFD166', trim: '#FFB547', source: 'group' },
];

export const itemById = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function grantItem(state, id) {
  if (!itemById[id] || state.wardrobe.owned.includes(id)) return false;
  state.wardrobe.owned.push(id);
  return true;
}

export function equip(state, elfId, itemId) {
  const elf = state.starElves.find((e) => e.id === elfId);
  if (!elf) return 'unknown_elf';
  if (itemId.startsWith('none:')) {
    elf.outfit[itemId.slice(5)] = null;
    return null;
  }
  const item = itemById[itemId];
  if (!item || !state.wardrobe.owned.includes(itemId)) return 'not_owned';
  elf.outfit[item.slot] = itemId;
  return null;
}
