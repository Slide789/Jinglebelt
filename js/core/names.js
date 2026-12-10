// User names: rules, blocklist and the mapping onto a placeholder e-mail address.
// Supabase Auth needs an e-mail; players only ever see their user name.
import { BLOCKED_WORDS } from './blocklist.js';

export const PLAYER_EMAIL_DOMAIN = 'players.jinglebelt.invalid';
export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
export const MIN_PASSWORD = 8;

const LEET = { 0: 'o', 1: 'i', 2: 'z', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', ß: 'ss', ä: 'ae', ö: 'oe', ü: 'ue' };

/** Lowercase, fold leetspeak and drop everything that is not a letter. */
export function normaliseForBlocklist(name) {
  return String(name)
    .toLowerCase()
    .split('')
    .map((c) => LEET[c] ?? c)
    .join('')
    .replace(/[^a-z]/g, '');
}

export function containsBlockedWord(name) {
  const n = normaliseForBlocklist(name);
  return BLOCKED_WORDS.some((w) => n.includes(w));
}

/** Returns null when valid, otherwise an error key for i18n. */
export function validateUsername(name) {
  if (typeof name !== 'string' || !USERNAME_RE.test(name)) return 'err_username_format';
  if (containsBlockedWord(name)) return 'err_username_blocked';
  return null;
}

export function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) return 'err_password_short';
  return null;
}

/** Case-insensitive: "Slide" and "slide" map to the same account. */
export function usernameToEmail(name, domain = PLAYER_EMAIL_DOMAIN) {
  return `${String(name).toLowerCase()}@${domain}`;
}

/** Star elf names: 2-16 visible characters, letters (incl. umlauts), digits, space, - and ' . */
export function validateElfName(name) {
  const trimmed = String(name ?? '').trim();
  if (!/^[\p{L}\p{N} '\-]{2,16}$/u.test(trimmed)) return 'err_elfname_format';
  if (containsBlockedWord(trimmed)) return 'err_username_blocked';
  return null;
}

/** Recovery code like SNOW-4821-ELF-73 (about 37 bits of entropy). */
export function generateRecoveryCode(randomInt) {
  const words = ['SNOW', 'ELF', 'STAR', 'BELL', 'SLED', 'FROST', 'PINE', 'GIFT', 'CANDY', 'HOLLY', 'TINSEL', 'COCOA', 'MITTEN', 'SPARK', 'NORTH', 'ICE'];
  const w = () => words[randomInt(words.length)];
  const d = (n) => String(randomInt(10 ** n)).padStart(n, '0');
  return `${w()}-${d(4)}-${w()}-${d(2)}`;
}

export function normaliseRecoveryCode(code) {
  return String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
}
