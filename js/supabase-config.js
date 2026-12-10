// Public Supabase settings for the browser. Both values are meant to be public:
// the publishable key only allows what Row Level Security and the database
// functions allow. NEVER put a secret or service-role key here.
// Leave `url` empty to run the game in offline guest mode only.
export default {
  url: '',
  publishableKey: '',
  // user names are mapped to <name>@<playerEmailDomain>; must match the PLAYER_EMAIL_DOMAIN secret of the edge function
  playerEmailDomain: 'players.jinglebelt.invalid',
};
