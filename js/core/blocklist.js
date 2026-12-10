// Words that are not allowed in user names or star elf names.
// Matching is done on a normalised form (lowercase, leetspeak folded, separators removed),
// so "N_a_z_1" is caught as well. The same list is seeded into the database
// (supabase/migrations/0002_blocklist.sql); a unit test keeps both in sync.
export const BLOCKED_WORDS = [
  'admin', 'moderator', 'support', 'jinglebelt', 'official',
  'fuck', 'fick', 'shit', 'scheisse', 'scheise', 'bitch', 'cunt', 'dick', 'pussy', 'penis', 'vagina',
  'whore', 'hure', 'slut', 'nutte', 'fotze', 'wichser', 'arschloch', 'asshole', 'bastard', 'missgeburt',
  'nazi', 'hitler', 'siegheil', 'nigg', 'neger', 'kanake', 'faggot', 'schwuchtel', 'retard', 'spast', 'mongo',
  'porn', 'porno', 'sex', 'rape', 'vergewalt', 'suicide', 'terror', 'kkk', 'kike',
  'hurensohn', 'opfer', 'schlampe', 'idiot', 'dummkopf', 'loser',
];
