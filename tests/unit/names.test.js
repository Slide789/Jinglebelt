import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateUsername, usernameToEmail, validatePassword, generateRecoveryCode, normaliseRecoveryCode, containsBlockedWord } from '../../js/core/names.js';

test('user names: 3-20 letters, digits, underscore', () => {
  assert.equal(validateUsername('Slide_789'), null);
  assert.equal(validateUsername('ab'), 'err_username_format');
  assert.equal(validateUsername('a'.repeat(21)), 'err_username_format');
  assert.equal(validateUsername('with space'), 'err_username_format');
  assert.equal(validateUsername('ümlaut'), 'err_username_format');
});

test('offensive names are rejected, also with leetspeak', () => {
  assert.equal(validateUsername('N4zi_lover'), 'err_username_blocked');
  assert.equal(validateUsername('FuckMe'), 'err_username_blocked');
  assert.equal(validateUsername('Skill_Master'), null);
  assert.equal(validateUsername('HeiligAbend'), null);
  assert.equal(containsBlockedWord('arsch_loch'), true);
});

test('user name maps to a case-insensitive placeholder address', () => {
  assert.equal(usernameToEmail('Slide'), 'slide@players.jinglebelt.invalid');
  assert.equal(usernameToEmail('SLIDE'), usernameToEmail('slide'));
});

test('passwords need at least 8 characters', () => {
  assert.equal(validatePassword('1234567'), 'err_password_short');
  assert.equal(validatePassword('12345678'), null);
});

test('recovery codes look like SNOW-4821-ELF-73 and normalise', () => {
  let i = 0;
  const code = generateRecoveryCode((n) => (i++ * 7) % n);
  assert.match(code, /^[A-Z]+-\d{4}-[A-Z]+-\d{2}$/);
  assert.equal(normaliseRecoveryCode(' snow-4821 elf 73'), 'SNOW4821ELF73');
});
