// Central game configuration.
// Every tempo and balancing value lives here so it can be tuned in one place
// (tools/simulate.js reads the same file). The SQL plausibility check mirrors
// the values marked [server] in supabase/migrations (see game_constants).

export const CONFIG = {
  version: 1,

  // ---------- Economy ----------
  economy: {
    costGrowth: 1.15, // every further purchase costs ~15 % more [server]
    gingerbreadPerStar: 2, // gingerbread earned per star of gift value [server]
    startGingerbread: 30,
    startElves: 3,
    elfBaseCost: 15, // [server]
    elfSpeed: 1, // work units per second for one elf at multiplier 1 [server]
    handHelpWork: 1, // work units added per tap
    handHelpUntilElves: 40, // tapping stops being offered once the factory is this big
  },

  // ---------- Gifts ----------
  // make/pack = work units, size = slots in buffers and sleigh, value = stars.
  // Pack work and size grow faster than make work: valuable gifts load the later stations.
  gifts: [
    { id: 'teddy', make: 2, pack: 0.6, size: 1, value: 1, unlock: 0 },
    { id: 'football', make: 3, pack: 1.2, size: 2, value: 3, unlock: 300 },
    { id: 'headphones', make: 5, pack: 2.5, size: 3, value: 7, unlock: 6000 },
    { id: 'sneaker', make: 8, pack: 4.8, size: 5, value: 16, unlock: 100000 },
    { id: 'console', make: 14, pack: 9.8, size: 9, value: 38, unlock: 900000 },
    { id: 'suitcase', make: 25, pack: 20, size: 16, value: 90, unlock: 6000000 },
  ],

  // ---------- Stations ----------
  stations: {
    // machine level 1..10 multiplies the elves at the station
    machineMaxLevel: 10,
    machineStep: 0.4, // multiplier = 1 + step * (level - 1) [server]
    // Machines have only 10 levels, so they grow faster than the 15 % rule.
    machineCostGrowth: 3.6,
    machineBaseCost: { make: 200, pack: 150, ship: 150 },
    bufferMade: 24, // slots between make and pack
    bufferPacked: 24, // slots between pack and ship
    sleighCapacity: 20,
    sleighPerMachineLevel: 0.25, // each shipping machine level makes the sleigh 25 % bigger
    sleighMaxWait: 20, // seconds after the first gift was loaded
    sleighTurnaround: 6, // seconds until the next sleigh is at the dock
  },

  // ---------- Star elves ----------
  starElves: {
    slotsPerStation: 3,
    rarityBoost: { common: 0.1, rare: 0.2, legendary: 0.35 }, // [server] max used
    rarityWeights: { common: 70, rare: 25, legendary: 5 },
    benchSize: 6,
    ticketEverySeconds: 8 * 3600,
    ticketEverySecondsResearched: 5 * 3600,
    maxStoredTickets: 3,
    startTickets: 1,
  },

  traits: {
    tinkerer: { station: 'make', bonus: 0.25 }, // Bastler
    packpro: { station: 'pack', bonus: 0.25 }, // Pack-Profi
    whisperer: { station: 'ship', bonus: 0.25 }, // Rentierflüsterer
    inventor: { station: 'lab', bonus: 0.3 }, // Tüftler
    nightowl: { offline: 0.2 }, // Nachteule
    teamplayer: { team: 0.05 }, // +5 % for all elves at his station
    lucky: { golden: 0.04 }, // Glückspilz
    storekeeper: { storage: 0.25 }, // Lagerverwalter (extra)
    shoveler: { snowResist: 0.5 }, // Schneeschipper (extra)
    cocoalover: { eventDuration: 0.25 }, // Kakao-Kenner (extra)
    earlybird: { sleighWait: 0.25 }, // Frühaufsteher (extra)
  },

  // ---------- Lab ----------
  lab: {
    labElfBonus: 0.05, // +5 % research speed per elf in the lab
    slots: 1,
  },

  // id, cost, seconds, requires, effect
  research: [
    { id: 'turbo_belt', cost: 450, time: 600, req: [], fx: { make: 0.25 } },
    { id: 'sticky_tape', cost: 900, time: 1200, req: [], fx: { pack: 0.25 } },
    { id: 'reindeer_food', cost: 2400, time: 2400, req: ['turbo_belt'], fx: { ship: 0.2, turnaround: 0.4 } },
    { id: 'storage_1', cost: 4500, time: 1800, req: ['sticky_tape'], fx: { storage: 1 } },
    { id: 'letter_scanner_1', cost: 7500, time: 3600, req: [], fx: { letters: 1 } },
    { id: 'interview_desk', cost: 12000, time: 3600, req: [], fx: { tickets: true } },
    { id: 'sleigh_xl', cost: 27000, time: 7200, req: ['reindeer_food'], fx: { sleigh: 15 } },
    { id: 'star_office_1', cost: 45000, time: 7200, req: ['interview_desk'], fx: { starSlots: 1 } },
    { id: 'second_lab', cost: 75000, time: 10800, req: ['storage_1'], fx: { labSlots: 1 } },
    { id: 'cocoa_machine', cost: 105000, time: 5400, req: [], fx: { eventDuration: 0.5 } },
    { id: 'auto_distributor', cost: 180000, time: 14400, req: ['star_office_1'], fx: { autoDistributor: true } },
    { id: 'express_lane', cost: 240000, time: 7200, req: ['letter_scanner_1'], fx: { rush: 0.5 } },
    { id: 'ergonomic_stools', cost: 450000, time: 14400, req: ['second_lab'], fx: { all: 0.1 } },
    { id: 'storage_2', cost: 750000, time: 21600, req: ['storage_1', 'second_lab'], fx: { storage: 1 } },
    { id: 'letter_scanner_2', cost: 1200000, time: 21600, req: ['express_lane'], fx: { letters: 1 } },
    { id: 'golden_ink', cost: 1800000, time: 14400, req: ['letter_scanner_2'], fx: { golden: 0.05, letterReward: 0.25 } },
    { id: 'night_shift', cost: 2700000, time: 28800, req: ['ergonomic_stools'], fx: { offline: 0.2 } },
    { id: 'double_team', cost: 4500000, time: 28800, req: ['sleigh_xl', 'storage_2'], fx: { sleigh: 25, turnaround: 0.3 } },
    { id: 'star_office_2', cost: 7500000, time: 28800, req: ['star_office_1', 'night_shift'], fx: { starSlots: 1 } },
    { id: 'master_workshop', cost: 18000000, time: 28800, req: ['double_team', 'golden_ink'], fx: { all: 0.3 } },
  ],

  // ---------- Wish lists ----------
  letters: {
    maxOpen: 3,
    spawnMin: 150, // seconds between letters (active play)
    spawnMax: 330,
    deadlineMin: 300,
    deadlineMax: 1200,
    rushChance: 0.15,
    rushDeadlineMin: 150,
    rushDeadlineMax: 300,
    goldenChance: 0.05,
    // quantity: how many seconds of the player's current output the letter asks for
    demandSeconds: 0.35,
    rewardGingerbread: 3, // x the gift value * gingerbreadPerStar [server]
    rewardStars: 1, // extra stars x the gift value [server]
    rushMultiplier: 2.5, // [server]
    goldenMultiplier: 4, // [server]
  },

  // ---------- Trends (same for everybody, derived from the time window) ----------
  trends: {
    cycleSeconds: 3 * 3600,
    activeFrom: 30 * 60, // offset inside the cycle
    activeFor: 60 * 60,
    warningSeconds: 10 * 60,
    multiplier: 2, // [server]
  },

  // ---------- Random events (only while actively playing) ----------
  events: {
    intervalMin: 150,
    intervalMax: 300,
    list: [
      { id: 'snowstorm', duration: 60, fx: { ship: 0.5 } },
      { id: 'cocoa_break', duration: 30, fx: { all: 2 } }, // [server] max 2
      { id: 'paper_delivery', duration: 45, fx: { pack: 3 } },
      { id: 'reindeer_race', duration: 40, fx: { turnaround: 0 } },
      { id: 'elf_choir', duration: 35, fx: { make: 1.5 } },
    ],
  },

  // ---------- Friends ----------
  friends: {
    cocoaBoost: 0.5, // +50 % production [server]
    cocoaSeconds: 600,
    snowballPenalty: 0.3, // packing -30 %
    snowballSeconds: 300,
    shovelTaps: 20,
    maxHitsPerDay: 3, // [server]
  },

  // ---------- Offline ----------
  offline: {
    maxSeconds: 8 * 3600,
    efficiency: 0.5, // base share of production while away
    step: 2, // simulation step in seconds
    minSecondsForSummary: 60,
  },

  // ---------- Season ----------
  season: {
    timeZone: 'Europe/Berlin',
    finalSprintSeconds: 3600, // last hour: production x2 [server]
    finalSprintMultiplier: 2,
    stardustBonus: 0.02, // +2 % production per stardust [server]
    // Seasons the client knows about. The server table `seasons` is the source of truth.
    known: [
      { id: 0, key: 'preview', start: '2026-12-01T00:00:00+01:00', end: '2026-12-18T00:00:00+01:00' },
      { id: 1, key: 'christmas-2026', start: '2026-12-18T00:00:00+01:00', end: '2026-12-24T18:00:00+01:00' },
    ],
    // after a season that ends on Christmas Eve the next one runs until this day (MM-DD, 23:59:59 local)
    afterChristmasEnd: '01-31',
    defaultLengthDays: 30,
  },

  // ---------- Advent calendar ----------
  advent: {
    // reward types: gb (minutes of current income, min amount), boost, outfit, ticket
    doors: [
      { gbMinutes: 10, min: 100 }, { ticket: 1 }, { outfit: 'hat_beanie' }, { boost: 900 },
      { gbMinutes: 15, min: 200 }, { outfit: 'scarf_candy' }, { ticket: 1 }, { gbMinutes: 20, min: 300 },
      { outfit: 'shoes_sneaker' }, { boost: 1200 }, { ticket: 1 }, { outfit: 'acc_sunglasses' },
      { gbMinutes: 25, min: 500 }, { outfit: 'hat_bucket' }, { ticket: 1 }, { boost: 1500 },
      { outfit: 'scarf_stripes' }, { gbMinutes: 30, min: 800 }, { outfit: 'acc_headphones' }, { ticket: 2 },
      { boost: 1800 }, { outfit: 'shoes_boots' }, { gbMinutes: 45, min: 1000 }, { outfit: 'hat_crown' },
    ],
    boostMultiplier: 2, // [server]
  },

  // ---------- Groups ----------
  groups: {
    maxGroups: 5,
    maxMembers: 30,
    goalPerMember: 250000, // stars per member for the group goal [server]
    goalRewardGingerbread: 5000,
  },

  sync: {
    intervalSeconds: 60,
    minReportSeconds: 10, // [server]
  },
};

export const GIFT_IDS = CONFIG.gifts.map((g) => g.id);
export const STATIONS = ['make', 'pack', 'ship'];
export const STAR_STATIONS = ['make', 'pack', 'ship', 'lab'];
export const giftById = Object.fromEntries(CONFIG.gifts.map((g) => [g.id, g]));
export const researchById = Object.fromEntries(CONFIG.research.map((r) => [r.id, r]));
