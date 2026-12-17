// ═══════════════════════════════════════════════════════════════════════
// PitchVision V2 — Comprehensive Database Seed Script
// ═══════════════════════════════════════════════════════════════════════
// Reads Transfermarkt CSV data and imports REAL matches, players, teams
// into 7 MongoDB collections. Only spatial events are synthetic.
//
// Usage:  node server/src/scripts/seed_database.js
// ═══════════════════════════════════════════════════════════════════════

import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createReadStream } from 'fs';
import csvParser from 'csv-parser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── Config ───────────────────────────────────────────────────────────
const MONGO_URI = 'mongodb://localhost:27017/pitchvision_v2';
const CSV_DIR = path.resolve(__dirname, '../../data/transfermarkt');
const TARGET_COMPS = new Set(['GB1', 'ES1', 'L1', 'IT1', 'FR1', 'CL']);
const TARGET_SEASONS = new Set([2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]);
const BATCH_SIZE = 5000;
const SPATIAL_BATCH_SIZE = 10000;
const SPATIAL_EVENTS_PER_MATCH = 1000; // average

// ═══════════════════════════════════════════════════════════════════════
// SECTION 1: MONGOOSE SCHEMAS
// ═══════════════════════════════════════════════════════════════════════

const CompetitionSchema = new mongoose.Schema({
  competition_id: { type: String, unique: true, index: true },
  name: String,
  country: String,
  type: String,
  format: String,
  teams_per_season: Number,
  logo_url: String,
  created_at: { type: Date, default: Date.now }
}, { collection: 'competitions' });

const SeasonSchema = new mongoose.Schema({
  season_id: { type: String, unique: true, index: true },
  competition_id: { type: String, index: true },
  season: String,
  start_year: Number,
  end_year: Number,
  start_date: Date,
  end_date: Date,
  champion: String,
  total_matches: Number,
  total_goals: Number,
  teams: [String],
  status: { type: String, default: 'completed' }
}, { collection: 'seasons' });

const TeamSchema = new mongoose.Schema({
  team_id: { type: String, unique: true, index: true },
  tm_club_id: { type: Number, index: true },
  name: String,
  short_name: { type: String, index: true },
  code: String,
  country: String,
  stadium: String,
  stadium_capacity: Number,
  primary_color: String,
  secondary_color: String,
  logo_url: String,
  competitions: [String],
  seasons: [mongoose.Schema.Types.Mixed]
}, { collection: 'teams' });

const PlayerSchema = new mongoose.Schema({
  player_id: { type: String, unique: true, index: true },
  tm_player_id: { type: Number, index: true },
  name: String,
  short_name: String,
  first_name: String,
  date_of_birth: Date,
  nationality: String,
  height_cm: Number,
  preferred_foot: String,
  primary_position: String,
  position_group: String,
  shirt_number: Number,
  image_url: String,
  market_value: Number,
  career: [mongoose.Schema.Types.Mixed],
  aggregate_stats: {
    total_appearances: Number,
    total_goals: Number,
    total_assists: Number,
    total_minutes: Number
  }
}, { collection: 'players' });

const MatchSchema = new mongoose.Schema({
  match_id: { type: String, unique: true, index: true },
  tm_game_id: { type: Number, index: true },
  competition_id: String,
  season_id: String,
  season: String,
  matchday: Number,
  stage: String,
  group: String,
  date: Date,
  venue: String,
  attendance: Number,
  referee: String,
  home_team: mongoose.Schema.Types.Mixed,
  away_team: mongoose.Schema.Types.Mixed,
  score: mongoose.Schema.Types.Mixed,
  lineups: mongoose.Schema.Types.Mixed,
  goals: [mongoose.Schema.Types.Mixed],
  cards: [mongoose.Schema.Types.Mixed],
  substitutions: [mongoose.Schema.Types.Mixed],
  stats: mongoose.Schema.Types.Mixed,
  tags: [String],
  status: { type: String, default: 'completed' }
}, { collection: 'matches' });

const PlayerMatchStatsSchema = new mongoose.Schema({
  match_id: String,
  tm_game_id: Number,
  player_id: String,
  player_name: String,
  team_id: String,
  team_name: String,
  competition_id: String,
  season_id: String,
  is_home: Boolean,
  position_played: String,
  is_starter: Boolean,
  minutes_played: Number,
  rating: Number,
  goals: Number,
  assists: Number,
  yellow_cards: Number,
  red_cards: Number,
  expected_goals: Number,
  expected_assists: Number,
  shots_total: Number,
  shots_on_target: Number,
  shots_off_target: Number,
  shots_blocked: Number,
  dribbles_attempted: Number,
  dribbles_successful: Number,
  passes_total: Number,
  passes_completed: Number,
  pass_accuracy: Number,
  key_passes: Number,
  crosses_total: Number,
  crosses_accurate: Number,
  long_balls_total: Number,
  long_balls_accurate: Number,
  through_balls: Number,
  tackles_total: Number,
  tackles_won: Number,
  interceptions: Number,
  clearances: Number,
  blocks: Number,
  aerial_duels_total: Number,
  aerial_duels_won: Number,
  ground_duels_total: Number,
  ground_duels_won: Number,
  fouls_committed: Number,
  fouls_drawn: Number,
  saves: Number,
  goals_conceded: Number,
  clean_sheet: Boolean,
  touches: Number,
  touches_in_box: Number
}, { collection: 'player_match_stats' });

const SpatialEventSchema = new mongoose.Schema({
  match_id: String,
  competition_id: String,
  season_id: String,
  player_id: String,
  player_name: String,
  team_id: String,
  team_side: String,
  minute: Number,
  second: Number,
  half: Number,
  event_type: String,
  start_x: Number,
  start_y: Number,
  end_x: Number,
  end_y: Number,
  outcome: String,
  pass_type: String,
  pass_length: Number,
  is_key_pass: Boolean,
  is_assist: Boolean,
  xg: Number,
  shot_result: String,
  body_part: String,
  duel_type: String,
  duel_won: Boolean,
  is_progressive: Boolean,
  zone: String
}, { collection: 'spatial_events' });

const Competition = mongoose.model('Competition', CompetitionSchema);
const Season = mongoose.model('Season', SeasonSchema);
const Team = mongoose.model('Team', TeamSchema);
const Player = mongoose.model('Player', PlayerSchema);
const Match = mongoose.model('Match', MatchSchema);
const PlayerMatchStats = mongoose.model('PlayerMatchStats', PlayerMatchStatsSchema);
const SpatialEvent = mongoose.model('SpatialEvent', SpatialEventSchema);

// ═══════════════════════════════════════════════════════════════════════
// SECTION 2: LOOKUP TABLES
// ═══════════════════════════════════════════════════════════════════════

const POSITION_MAP = {
  'Goalkeeper': 'GK',
  'Centre-Back': 'CB', 'Left-Back': 'LB', 'Right-Back': 'RB',
  'Defensive Midfield': 'CDM', 'Central Midfield': 'CM',
  'Attacking Midfield': 'CAM', 'Left Midfield': 'LM', 'Right Midfield': 'RM',
  'Left Winger': 'LW', 'Right Winger': 'RW',
  'Centre-Forward': 'ST', 'Second Striker': 'SS',
  'Sweeper': 'SW',
};

const POSITION_GROUP_MAP = {
  'GK': 'Goalkeeper', 'CB': 'Defender', 'LB': 'Defender', 'RB': 'Defender', 'SW': 'Defender',
  'CDM': 'Midfield', 'CM': 'Midfield', 'CAM': 'Midfield', 'LM': 'Midfield', 'RM': 'Midfield',
  'LW': 'Attack', 'RW': 'Attack', 'ST': 'Attack', 'SS': 'Attack',
};

const COMP_DISPLAY = {
  'GB1': { name: 'Premier League', country: 'England', format: 'round-robin', teams: 20 },
  'ES1': { name: 'La Liga', country: 'Spain', format: 'round-robin', teams: 20 },
  'L1':  { name: 'Bundesliga', country: 'Germany', format: 'round-robin', teams: 18 },
  'IT1': { name: 'Serie A', country: 'Italy', format: 'round-robin', teams: 20 },
  'FR1': { name: 'Ligue 1', country: 'France', format: 'round-robin', teams: 20 },
  'CL':  { name: 'Champions League', country: 'Europe', format: 'group+knockout', teams: 32 },
};

const CHAMPIONS = {
  'GB1': { 2014:'Chelsea',2015:'Leicester City',2016:'Chelsea',2017:'Manchester City',2018:'Manchester City',2019:'Liverpool',2020:'Manchester City',2021:'Manchester City',2022:'Manchester City',2023:'Manchester City',2024:'TBD' },
  'ES1': { 2014:'FC Barcelona',2015:'FC Barcelona',2016:'Real Madrid',2017:'FC Barcelona',2018:'FC Barcelona',2019:'Real Madrid',2020:'Atlético de Madrid',2021:'Real Madrid',2022:'FC Barcelona',2023:'Real Madrid',2024:'TBD' },
  'L1':  { 2014:'Bayern Munich',2015:'Bayern Munich',2016:'Bayern Munich',2017:'Bayern Munich',2018:'Bayern Munich',2019:'Bayern Munich',2020:'Bayern Munich',2021:'Bayern Munich',2022:'Bayern Munich',2023:'Bayer 04 Leverkusen',2024:'TBD' },
  'IT1': { 2014:'Juventus FC',2015:'Juventus FC',2016:'Juventus FC',2017:'Juventus FC',2018:'Juventus FC',2019:'Juventus FC',2020:'FC Internazionale Milano',2021:'AC Milan',2022:'SSC Napoli',2023:'FC Internazionale Milano',2024:'TBD' },
  'FR1': { 2014:'Paris Saint-Germain',2015:'Paris Saint-Germain',2016:'AS Monaco',2017:'Paris Saint-Germain',2018:'Paris Saint-Germain',2019:'Paris Saint-Germain',2020:'Lille OSC',2021:'Paris Saint-Germain',2022:'Paris Saint-Germain',2023:'Paris Saint-Germain',2024:'Paris Saint-Germain' },
  'CL':  { 2014:'FC Barcelona',2015:'Real Madrid',2016:'Real Madrid',2017:'Real Madrid',2018:'Liverpool FC',2019:'Bayern Munich',2020:'Chelsea FC',2021:'Real Madrid',2022:'Manchester City',2023:'Real Madrid',2024:'TBD' },
};

const TEAM_COLORS = {
  'Manchester City': { p: '#6CABDD', s: '#1C2C5B' },
  'Arsenal FC': { p: '#EF0107', s: '#063672' },
  'Liverpool FC': { p: '#C8102E', s: '#00B2A9' },
  'Chelsea FC': { p: '#034694', s: '#DBA111' },
  'Manchester United': { p: '#DA291C', s: '#FBE122' },
  'Tottenham Hotspur': { p: '#132257', s: '#FFFFFF' },
  'Newcastle United': { p: '#241F20', s: '#FFFFFF' },
  'Aston Villa': { p: '#670E36', s: '#95BFE5' },
  'West Ham United': { p: '#7A263A', s: '#1BB1E7' },
  'Brighton & Hove Albion': { p: '#0057B8', s: '#FFFFFF' },
  'Wolverhampton Wanderers': { p: '#FDB913', s: '#231F20' },
  'Crystal Palace': { p: '#1B458F', s: '#C4122E' },
  'Everton FC': { p: '#003399', s: '#FFFFFF' },
  'Fulham FC': { p: '#000000', s: '#CC0000' },
  'AFC Bournemouth': { p: '#DA291C', s: '#000000' },
  'Brentford FC': { p: '#E30613', s: '#FBB800' },
  'Nottingham Forest': { p: '#DD0000', s: '#FFFFFF' },
  'Leicester City': { p: '#003090', s: '#FDBE11' },
  'Leeds United': { p: '#FFCD00', s: '#1D428A' },
  'Southampton FC': { p: '#D71920', s: '#130C0E' },
  'Real Madrid': { p: '#FEBE10', s: '#00529F' },
  'FC Barcelona': { p: '#A50044', s: '#004D98' },
  'Atlético de Madrid': { p: '#CB3524', s: '#272E61' },
  'Sevilla FC': { p: '#D40E2B', s: '#FFFFFF' },
  'Real Sociedad': { p: '#143C8B', s: '#FFFFFF' },
  'Villarreal CF': { p: '#FFED00', s: '#005DAA' },
  'Athletic Bilbao': { p: '#EE2523', s: '#FFFFFF' },
  'Real Betis Balompié': { p: '#00954C', s: '#FFFFFF' },
  'Valencia CF': { p: '#EE3900', s: '#000000' },
  'Bayern Munich': { p: '#DC052D', s: '#0066B2' },
  'Borussia Dortmund': { p: '#FDE100', s: '#000000' },
  'RB Leipzig': { p: '#DD0741', s: '#001F47' },
  'Bayer 04 Leverkusen': { p: '#E32221', s: '#000000' },
  'VfB Stuttgart': { p: '#E32219', s: '#FFFFFF' },
  'Eintracht Frankfurt': { p: '#000000', s: '#E1000F' },
  'VfL Wolfsburg': { p: '#65B32E', s: '#FFFFFF' },
  'Juventus FC': { p: '#000000', s: '#FFFFFF' },
  'FC Internazionale Milano': { p: '#009BDC', s: '#000000' },
  'AC Milan': { p: '#FB090B', s: '#000000' },
  'SSC Napoli': { p: '#12A0D7', s: '#FFFFFF' },
  'AS Roma': { p: '#8E1F2F', s: '#F0BC42' },
  'SS Lazio': { p: '#87D8F7', s: '#FFFFFF' },
  'Atalanta BC': { p: '#1E71B8', s: '#000000' },
  'ACF Fiorentina': { p: '#482E92', s: '#FFFFFF' },
  'Bologna FC 1909': { p: '#1A2F48', s: '#A2192D' },
  'Paris Saint-Germain': { p: '#004170', s: '#DA291C' },
  'Olympique de Marseille': { p: '#2FAEE0', s: '#FFFFFF' },
  'AS Monaco': { p: '#E7192F', s: '#FFFFFF' },
  'LOSC Lille': { p: '#E3051B', s: '#1D4289' },
  'Olympique Lyonnais': { p: '#1D4289', s: '#DA291C' },
  'RC Lens': { p: '#FFE200', s: '#E5002B' },
  'Stade Rennais FC 1901': { p: '#D4082F', s: '#000000' },
  'OGC Nice': { p: '#C4122E', s: '#000000' },
};

// ═══════════════════════════════════════════════════════════════════════
// SECTION 3: CSV LOADING UTILITIES
// ═══════════════════════════════════════════════════════════════════════

function readCSV(filename) {
  return new Promise((resolve, reject) => {
    const rows = [];
    const filePath = path.join(CSV_DIR, filename);
    if (!fs.existsSync(filePath)) {
      console.warn(`   ⚠️  File not found: ${filename}, skipping.`);
      return resolve([]);
    }
    createReadStream(filePath, { encoding: 'utf-8' })
      .pipe(csvParser())
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

function readCSVFiltered(filename, filterFn) {
  return new Promise((resolve, reject) => {
    const rows = [];
    const filePath = path.join(CSV_DIR, filename);
    if (!fs.existsSync(filePath)) {
      console.warn(`   ⚠️  File not found: ${filename}, skipping.`);
      return resolve([]);
    }
    createReadStream(filePath, { encoding: 'utf-8' })
      .pipe(csvParser())
      .on('data', (row) => { if (filterFn(row)) rows.push(row); })
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

// ═══════════════════════════════════════════════════════════════════════
// SECTION 4: SYNTHETIC DATA GENERATORS
// ═══════════════════════════════════════════════════════════════════════

function rng(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function rngFloat(min, max) { return +(Math.random() * (max - min) + min).toFixed(2); }

function generateMatchStats(homeGoals, awayGoals) {
  const totalGoals = homeGoals + awayGoals;
  const homeStrength = (homeGoals + 1) / (totalGoals + 2);

  const hPoss = Math.round(40 + homeStrength * 30 + (Math.random() * 10 - 5));
  const aPoss = 100 - hPoss;
  const hPasses = Math.round(350 + hPoss * 5 + Math.random() * 100);
  const aPasses = Math.round(350 + aPoss * 5 + Math.random() * 100);
  const hPassAcc = Math.round(75 + hPoss * 0.2 + Math.random() * 5);
  const aPassAcc = Math.round(75 + aPoss * 0.2 + Math.random() * 5);
  const hShots = Math.round(8 + homeGoals * 3 + Math.random() * 6);
  const aShots = Math.round(8 + awayGoals * 3 + Math.random() * 6);
  const hSoT = Math.min(hShots, Math.max(homeGoals, Math.round(homeGoals + Math.random() * 4 + 1)));
  const aSoT = Math.min(aShots, Math.max(awayGoals, Math.round(awayGoals + Math.random() * 4 + 1)));
  const hXg = +(homeGoals * 0.7 + Math.random() * 0.8).toFixed(2);
  const aXg = +(awayGoals * 0.7 + Math.random() * 0.8).toFixed(2);

  const buildSide = (poss, passes, passAcc, shots, sot, goals, xg, opponentSoT, opponentGoals) => ({
    possession: poss,
    total_shots: shots,
    shots_on_target: sot,
    shots_off_target: Math.max(0, shots - sot - rng(0, 3)),
    blocked_shots: rng(0, 4),
    corners: rng(2, 12),
    offsides: rng(0, 5),
    fouls: rng(8, 16),
    passes_total: passes,
    passes_completed: Math.round(passes * passAcc / 100),
    pass_accuracy: passAcc,
    crosses: rng(10, 25),
    tackles: rng(15, 25),
    interceptions: rng(6, 16),
    clearances: rng(8, 22),
    saves: Math.max(0, opponentSoT - opponentGoals),
    expected_goals: xg,
    expected_assists: +(xg * 0.7 + Math.random() * 0.3).toFixed(2),
  });

  return {
    home: buildSide(hPoss, hPasses, hPassAcc, hShots, hSoT, homeGoals, hXg, aSoT, awayGoals),
    away: buildSide(aPoss, aPasses, aPassAcc, aShots, aSoT, awayGoals, aXg, hSoT, homeGoals),
  };
}

function generatePlayerStats(posGroup, goals, assists, yellowCards, redCards, minutesPlayed) {
  const isGK = posGroup === 'Goalkeeper';
  const isDEF = posGroup === 'Defender';
  const isMID = posGroup === 'Midfield';
  const isFWD = posGroup === 'Attack';
  const minFrac = (minutesPlayed || 90) / 90;

  const passes = Math.round((isGK ? rng(25,40) : isDEF ? rng(40,65) : isMID ? rng(50,80) : rng(15,30)) * minFrac);
  const passAcc = isGK ? rng(70,85) : isDEF ? rng(80,92) : isMID ? rng(82,93) : rng(70,85);
  const tackles = Math.round((isGK ? rng(0,1) : isDEF ? rng(2,5) : isMID ? rng(1,4) : rng(0,2)) * minFrac);
  const interceptions = Math.round((isGK ? rng(0,1) : isDEF ? rng(1,4) : isMID ? rng(1,3) : rng(0,1)) * minFrac);
  const clearances = Math.round((isGK ? rng(0,1) : isDEF ? rng(2,6) : isMID ? rng(0,2) : rng(0,1)) * minFrac);
  const shots = Math.round((isGK ? 0 : isDEF ? rng(0,1) : isMID ? rng(0,3) : rng(2,6)) * minFrac);
  const dribbles = Math.round((isGK ? 0 : isDEF ? rng(0,2) : isMID ? rng(1,4) : rng(2,6)) * minFrac);
  const aerials = Math.round((isGK ? rng(0,2) : isDEF ? rng(3,8) : isMID ? rng(1,4) : rng(2,6)) * minFrac);
  const touches = Math.round((isGK ? rng(25,40) : isDEF ? rng(40,70) : isMID ? rng(55,90) : rng(25,45)) * minFrac);
  const keyPasses = Math.round((isGK ? 0 : isDEF ? rng(0,1) : isMID ? rng(1,3) : rng(0,2)) * minFrac);

  let rating = (isGK ? rngFloat(6.0,7.0) : isDEF ? rngFloat(6.0,7.5) : isMID ? rngFloat(6.0,7.5) : rngFloat(6.0,7.0));
  rating += (goals || 0) * 0.8 + (assists || 0) * 0.5;
  if (redCards) rating -= 1.5;
  rating = Math.min(10, Math.max(4.0, +rating.toFixed(1)));

  return {
    rating,
    expected_goals: isFWD ? rngFloat(0.05, 0.6) : isMID ? rngFloat(0.02, 0.3) : rngFloat(0, 0.05),
    expected_assists: isMID ? rngFloat(0.05, 0.4) : isFWD ? rngFloat(0.02, 0.25) : rngFloat(0, 0.1),
    shots_total: shots,
    shots_on_target: Math.min(shots, rng(0, Math.max(1, Math.ceil(shots * 0.5)))),
    shots_off_target: Math.max(0, shots - Math.ceil(shots * 0.5)),
    shots_blocked: rng(0, Math.max(0, shots - 2)),
    dribbles_attempted: dribbles,
    dribbles_successful: Math.min(dribbles, rng(0, dribbles)),
    passes_total: passes,
    passes_completed: Math.round(passes * passAcc / 100),
    pass_accuracy: passAcc,
    key_passes: keyPasses,
    crosses_total: isFWD || isMID ? rng(0, 3) : rng(0, 1),
    crosses_accurate: rng(0, 1),
    long_balls_total: isDEF || isMID ? rng(0, 4) : rng(0, 1),
    long_balls_accurate: rng(0, 2),
    through_balls: isMID || isFWD ? rng(0, 2) : 0,
    tackles_total: tackles,
    tackles_won: Math.min(tackles, rng(0, tackles)),
    interceptions,
    clearances,
    blocks: isDEF ? rng(0, 3) : rng(0, 1),
    aerial_duels_total: aerials,
    aerial_duels_won: Math.min(aerials, rng(0, aerials)),
    ground_duels_total: rng(2, 8),
    ground_duels_won: rng(1, 5),
    fouls_committed: rng(0, 4),
    fouls_drawn: rng(0, 4),
    saves: isGK ? rng(1, 6) : null,
    goals_conceded: isGK ? rng(0, 3) : null,
    clean_sheet: isGK ? (rng(0, 2) === 0) : null,
    touches,
    touches_in_box: isFWD ? rng(3, 10) : isMID ? rng(1, 5) : isDEF ? rng(0, 2) : rng(0, 1),
  };
}

function generateXg(x, y) {
  const dx = 120 - x, dy = 40 - y;
  if (x >= 108 && y >= 30 && y <= 50) return rngFloat(0.45, 0.80);
  if (x >= 96 && y >= 18 && y <= 62) return rngFloat(0.06, 0.20);
  return rngFloat(0.02, 0.06);
}

function getZone(x) {
  if (x < 40) return 'defensive_third';
  if (x < 80) return 'middle_third';
  if (x >= 96) return 'box';
  return 'attacking_third';
}

function createSpatialEvent(matchId, compId, seasonId, player, teamSide, eventIdx) {
  const EVENT_TYPES = ['Pass','Pass','Pass','Pass','Pass','Pass','Pass','Pass','Pass','Pass','Pass','Pass', // 85%
    'Shot','Shot', 'Tackle','Tackle','Tackle','Tackle', 'Interception','Interception','Interception',
    'Dribble','Dribble','Dribble', 'Cross','Cross', 'Clearance'];
  const type = EVENT_TYPES[eventIdx % EVENT_TYPES.length];
  const minute = rng(1, 94);
  const half = minute <= 45 ? 1 : 2;
  const posGroup = player.position_group || 'Midfield';
  const isGK = posGroup === 'Goalkeeper';
  const isDEF = posGroup === 'Defender';
  const isFWD = posGroup === 'Attack';

  let sx, sy, ex, ey;
  switch (type) {
    case 'Pass':
      sx = isGK ? rngFloat(2, 20) : isDEF ? rngFloat(10, 55) : isFWD ? rngFloat(60, 100) : rngFloat(30, 90);
      sy = rngFloat(5, 75);
      ex = sx + rngFloat(-10, 25);
      ey = sy + rngFloat(-15, 15);
      ex = Math.max(0, Math.min(120, ex));
      ey = Math.max(0, Math.min(80, ey));
      break;
    case 'Shot':
      sx = rngFloat(80, 118);
      sy = rngFloat(18, 62);
      ex = 120;
      ey = rngFloat(30, 50);
      break;
    case 'Cross':
      sx = rngFloat(70, 115);
      sy = Math.random() > 0.5 ? rngFloat(0, 15) : rngFloat(65, 80);
      ex = rngFloat(96, 115);
      ey = rngFloat(25, 55);
      break;
    case 'Tackle': case 'Interception':
      sx = isDEF ? rngFloat(5, 45) : rngFloat(20, 75);
      sy = rngFloat(5, 75);
      ex = null; ey = null;
      break;
    case 'Dribble':
      sx = isFWD ? rngFloat(60, 110) : rngFloat(40, 85);
      sy = rngFloat(10, 70);
      ex = sx + rngFloat(3, 15);
      ey = sy + rngFloat(-8, 8);
      ex = Math.min(120, ex); ey = Math.max(0, Math.min(80, ey));
      break;
    case 'Clearance':
      sx = rngFloat(2, 35);
      sy = rngFloat(10, 70);
      ex = sx + rngFloat(15, 40);
      ey = sy + rngFloat(-20, 20);
      ex = Math.min(120, ex); ey = Math.max(0, Math.min(80, ey));
      break;
    default:
      sx = rngFloat(10, 100); sy = rngFloat(5, 75); ex = null; ey = null;
  }

  const isShot = type === 'Shot';
  const outcome = Math.random() > 0.2 ? 'successful' : 'unsuccessful';
  const passLen = (type === 'Pass' && ex != null) ? +Math.sqrt((ex-sx)**2 + (ey-sy)**2).toFixed(1) : null;
  const passType = type === 'Pass' ? (passLen > 32 ? 'long' : passLen > 20 ? 'medium' : 'short') : null;

  return {
    match_id: matchId,
    competition_id: compId,
    season_id: seasonId,
    player_id: player.player_id,
    player_name: player.short_name || player.name,
    team_id: player.team_id,
    team_side: teamSide,
    minute,
    second: rng(0, 59),
    half,
    event_type: type,
    start_x: +sx.toFixed(1),
    start_y: +sy.toFixed(1),
    end_x: ex != null ? +ex.toFixed(1) : null,
    end_y: ey != null ? +ey.toFixed(1) : null,
    outcome,
    pass_type: passType,
    pass_length: passLen,
    is_key_pass: type === 'Pass' && Math.random() < 0.03,
    is_assist: false,
    xg: isShot ? generateXg(sx, sy) : null,
    shot_result: isShot ? ['saved','blocked','off_target','goal','post'][rng(0,4)] : null,
    body_part: isShot ? ['right_foot','left_foot','head'][rng(0,2)] : null,
    duel_type: (type === 'Tackle') ? 'ground' : (type === 'Clearance' ? 'aerial' : null),
    duel_won: (type === 'Tackle' || type === 'Interception') ? Math.random() > 0.4 : null,
    is_progressive: type === 'Pass' && ex && (ex - sx) > 10,
    zone: getZone(sx),
  };
}

// ═══════════════════════════════════════════════════════════════════════
// SECTION 5: UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════

function parseMatchday(roundStr) {
  if (!roundStr) return null;
  const m = roundStr.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

function parseCLStage(roundStr) {
  if (!roundStr) return { stage: 'group', group: null };
  const r = roundStr.toLowerCase();
  if (r.includes('group')) {
    const gm = roundStr.match(/Group\s+([A-H])/i);
    return { stage: 'group', group: gm ? gm[1] : null };
  }
  if (r.includes('round of 16') || r.includes('eighth')) return { stage: 'R16', group: null };
  if (r.includes('quarter')) return { stage: 'QF', group: null };
  if (r.includes('semi')) return { stage: 'SF', group: null };
  if (r.includes('final') && !r.includes('semi') && !r.includes('quarter')) return { stage: 'F', group: null };
  return { stage: 'league', group: null };
}

function parseCardType(desc) {
  if (!desc) return 'yellow';
  const d = desc.toLowerCase();
  if (d.includes('red card') || d.includes('2. yellow card')) return 'red';
  if (d.includes('yellow-red') || d.includes('second yellow')) return 'second_yellow';
  return 'yellow';
}

function parseGoalType(desc) {
  if (!desc) return 'open_play';
  const d = desc.toLowerCase();
  if (d.includes('penalty')) return 'penalty';
  if (d.includes('free kick') || d.includes('free-kick')) return 'free_kick';
  if (d.includes('header')) return 'header';
  if (d.includes('own goal') || d.includes('own-goal')) return 'own_goal';
  return 'open_play';
}

function makeSeasonStr(year) { return `${year}-${String(year + 1).slice(2)}`; }
function makeSeasonId(compId, year) { return `${compId}_${makeSeasonStr(year)}`; }

function teamCode(name) {
  if (!name) return 'UNK';
  const words = name.replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/);
  if (words.length === 1) return words[0].substring(0, 3).toUpperCase();
  return words.map(w => w[0]).join('').substring(0, 3).toUpperCase();
}

function elapsed(startMs) {
  const s = Math.round((Date.now() - startMs) / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
}

// ═══════════════════════════════════════════════════════════════════════
// SECTION 6: MAIN SEEDING PIPELINE
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  const t0 = Date.now();
  console.log('═══════════════════════════════════════════════════');
  console.log('  PitchVision V2 — Database Seeder');
  console.log('═══════════════════════════════════════════════════\n');

  // ── Connect ──────────────────────────────────────────────
  console.log(`🔌  Connecting to ${MONGO_URI}...`);
  await mongoose.connect(MONGO_URI, { maxPoolSize: 5 });
  console.log('✅  MongoDB connected.\n');

  // ── Drop ─────────────────────────────────────────────────
  console.log('🏗️   Dropping existing collections...');
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  for (const col of collections) {
    await db.dropCollection(col.name).catch(() => {});
  }
  console.log('   Done.\n');

  // ── Phase 1: Load CSVs ──────────────────────────────────
  console.log('📂  Loading CSVs into memory (filtering to target scope)...');
  const csvT0 = Date.now();

  const targetFilter = (row) => TARGET_COMPS.has(row.competition_id) && TARGET_SEASONS.has(parseInt(row.season, 10));

  const gamesRaw = await readCSVFiltered('games.csv', targetFilter);
  console.log(`   📄 games.csv: ${gamesRaw.length.toLocaleString()} target rows`);

  // Build game_id set for filtering other CSVs
  const targetGameIds = new Set(gamesRaw.map(g => g.game_id));

  const clubsRaw = await readCSV('clubs.csv');
  console.log(`   📄 clubs.csv: ${clubsRaw.length.toLocaleString()} total rows`);

  const playersRaw = await readCSV('players.csv');
  console.log(`   📄 players.csv: ${playersRaw.length.toLocaleString()} total rows`);

  const appearancesRaw = await readCSVFiltered('appearances.csv', (row) => targetGameIds.has(row.game_id));
  console.log(`   📄 appearances.csv: ${appearancesRaw.length.toLocaleString()} target rows`);

  const eventsRaw = await readCSVFiltered('game_events.csv', (row) => targetGameIds.has(row.game_id));
  console.log(`   📄 game_events.csv: ${eventsRaw.length.toLocaleString()} target rows`);

  const lineupsRaw = await readCSVFiltered('game_lineups.csv', (row) => targetGameIds.has(row.game_id));
  console.log(`   📄 game_lineups.csv: ${lineupsRaw.length.toLocaleString()} target rows`);

  const clubGamesRaw = await readCSVFiltered('club_games.csv', (row) => targetGameIds.has(row.game_id));
  console.log(`   📄 club_games.csv: ${clubGamesRaw.length.toLocaleString()} target rows`);

  console.log(`   ⏱️  CSV loading complete in ${elapsed(csvT0)}\n`);

  // ── Build lookup maps ────────────────────────────────────
  console.log('🗂️   Building lookup maps...');

  // Club map: club_id → club row
  const clubsMap = new Map();
  for (const c of clubsRaw) clubsMap.set(c.club_id, c);

  // Players map: player_id → player row
  const playersMap = new Map();
  for (const p of playersRaw) playersMap.set(p.player_id, p);

  // Lineups grouped by game_id
  const lineupsMap = new Map();
  for (const l of lineupsRaw) {
    if (!lineupsMap.has(l.game_id)) lineupsMap.set(l.game_id, []);
    lineupsMap.get(l.game_id).push(l);
  }

  // Events grouped by game_id
  const eventsMap = new Map();
  for (const e of eventsRaw) {
    if (!eventsMap.has(e.game_id)) eventsMap.set(e.game_id, []);
    eventsMap.get(e.game_id).push(e);
  }

  // Games map: game_id → game row (O(1) lookup)
  const gamesMap = new Map();
  for (const g of gamesRaw) gamesMap.set(g.game_id, g);

  // Appearances: game_id + '_' + player_id → appearance row
  const appearancesMap = new Map();
  for (const a of appearancesRaw) {
    appearancesMap.set(`${a.game_id}_${a.player_id}`, a);
  }

  // Club games: game_id + '_' + club_id → club_game row
  const clubGamesMap = new Map();
  for (const cg of clubGamesRaw) {
    clubGamesMap.set(`${cg.game_id}_${cg.club_id}`, cg);
  }

  // Collect all target club IDs
  const targetClubIds = new Set();
  for (const g of gamesRaw) {
    targetClubIds.add(g.home_club_id);
    targetClubIds.add(g.away_club_id);
  }

  // Collect all target player IDs
  const targetPlayerIds = new Set();
  for (const a of appearancesRaw) targetPlayerIds.add(a.player_id);

  console.log(`   Teams: ${targetClubIds.size}, Players: ${targetPlayerIds.size}`);
  console.log('   Done.\n');

  // ═══════════════════════════════════════════════════════════
  // Phase 2: Seed COMPETITIONS
  // ═══════════════════════════════════════════════════════════
  const compDocs = [];
  for (const [compId, meta] of Object.entries(COMP_DISPLAY)) {
    compDocs.push({
      competition_id: compId,
      name: meta.name,
      country: meta.country,
      type: compId === 'CL' ? 'international_cup' : 'domestic_league',
      format: meta.format,
      teams_per_season: meta.teams,
      logo_url: `/assets/leagues/${compId.toLowerCase()}.png`,
      created_at: new Date(),
    });
  }
  await Competition.insertMany(compDocs);
  console.log(`✅  Seeded ${compDocs.length} competitions`);

  // ═══════════════════════════════════════════════════════════
  // Phase 3: Seed SEASONS
  // ═══════════════════════════════════════════════════════════
  const seasonDocs = [];
  // Group games by comp+season
  const gamesByCompSeason = {};
  for (const g of gamesRaw) {
    const key = `${g.competition_id}_${g.season}`;
    if (!gamesByCompSeason[key]) gamesByCompSeason[key] = [];
    gamesByCompSeason[key].push(g);
  }

  for (const [key, games] of Object.entries(gamesByCompSeason)) {
    const [compId, yearStr] = key.split('_').length === 2 ? [key.substring(0, key.lastIndexOf('_')), key.substring(key.lastIndexOf('_') + 1)] : [null, null];
    // Handle competition IDs with underscores... actually our comp IDs don't have underscores
    const parts = key.split('_');
    const year = parseInt(parts[parts.length - 1], 10);
    const comp = parts.slice(0, -1).join('_');
    
    if (!TARGET_COMPS.has(comp) || !TARGET_SEASONS.has(year)) continue;

    const dates = games.map(g => new Date(g.date)).filter(d => !isNaN(d)).sort((a,b) => a-b);
    const totalGoals = games.reduce((s, g) => s + (parseInt(g.home_club_goals,10)||0) + (parseInt(g.away_club_goals,10)||0), 0);
    const teamSet = new Set();
    games.forEach(g => { teamSet.add(g.home_club_name); teamSet.add(g.away_club_name); });

    seasonDocs.push({
      season_id: makeSeasonId(comp, year),
      competition_id: comp,
      season: makeSeasonStr(year),
      start_year: year,
      end_year: year + 1,
      start_date: dates[0] || null,
      end_date: dates[dates.length - 1] || null,
      champion: CHAMPIONS[comp]?.[year] || 'TBD',
      total_matches: games.length,
      total_goals: totalGoals,
      teams: [...teamSet].sort(),
      status: 'completed',
    });
  }
  await Season.insertMany(seasonDocs);
  console.log(`✅  Seeded ${seasonDocs.length} seasons`);

  // ═══════════════════════════════════════════════════════════
  // Phase 4: Seed TEAMS
  // ═══════════════════════════════════════════════════════════
  const teamDocs = [];
  // Build team metadata from games and club_games
  const teamMeta = {}; // club_id → { name, short_name, comps, seasons }
  for (const g of gamesRaw) {
    for (const side of ['home', 'away']) {
      const clubId = side === 'home' ? g.home_club_id : g.away_club_id;
      const clubName = side === 'home' ? g.home_club_name : g.away_club_name;
      if (!teamMeta[clubId]) {
        teamMeta[clubId] = { name: clubName, short_name: clubName, comps: new Set(), seasonData: {} };
      }
      teamMeta[clubId].comps.add(g.competition_id);
      const seasonKey = makeSeasonId(g.competition_id, parseInt(g.season, 10));
      if (!teamMeta[clubId].seasonData[seasonKey]) {
        teamMeta[clubId].seasonData[seasonKey] = { comp: g.competition_id, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, manager: null };
      }
    }
  }

  // Aggregate wins/draws/losses from club_games
  for (const cg of clubGamesRaw) {
    const game = gamesMap.get(cg.game_id);
    if (!game) continue;
    const seasonKey = makeSeasonId(game.competition_id, parseInt(game.season, 10));
    const tm = teamMeta[cg.club_id];
    if (!tm || !tm.seasonData[seasonKey]) continue;
    const sd = tm.seasonData[seasonKey];
    const ownGoals = parseInt(cg.own_goals, 10) || 0;
    const oppGoals = parseInt(cg.opponent_goals, 10) || 0;
    sd.gf += ownGoals;
    sd.ga += oppGoals;
    if (parseInt(cg.is_win, 10) === 1) sd.wins++;
    else if (ownGoals === oppGoals) sd.draws++;
    else sd.losses++;
    if (cg.own_manager_name) sd.manager = cg.own_manager_name;
  }

  for (const [clubId, meta] of Object.entries(teamMeta)) {
    const club = clubsMap.get(clubId);
    const colors = TEAM_COLORS[meta.name] || { p: `#${(parseInt(clubId,10) * 123456 % 0xFFFFFF).toString(16).padStart(6,'0')}`, s: '#FFFFFF' };
    const seasons = Object.entries(meta.seasonData).map(([sid, sd]) => ({
      season_id: sid,
      competition_id: sd.comp,
      manager: sd.manager,
      wins: sd.wins, draws: sd.draws, losses: sd.losses,
      goals_for: sd.gf, goals_against: sd.ga,
    }));

    teamDocs.push({
      team_id: `t_${clubId}`,
      tm_club_id: parseInt(clubId, 10),
      name: club?.name || meta.name,
      short_name: meta.short_name,
      code: teamCode(meta.short_name),
      country: COMP_DISPLAY[Object.values(meta.seasonData)[0]?.comp]?.country || '',
      stadium: club?.stadium_name || '',
      stadium_capacity: parseInt(club?.stadium_seats, 10) || null,
      primary_color: colors.p,
      secondary_color: colors.s,
      logo_url: `/assets/teams/${(club?.club_code || meta.short_name.toLowerCase().replace(/\s+/g,'-'))}.png`,
      competitions: [...meta.comps],
      seasons,
    });
  }
  // Batch insert
  for (let i = 0; i < teamDocs.length; i += BATCH_SIZE) {
    await Team.insertMany(teamDocs.slice(i, i + BATCH_SIZE), { ordered: false }).catch(() => {});
  }
  console.log(`✅  Seeded ${teamDocs.length} teams`);

  // ═══════════════════════════════════════════════════════════
  // Phase 5: Seed PLAYERS
  // ═══════════════════════════════════════════════════════════
  console.log('🔄  Building player documents...');
  // Aggregate appearances by player
  const playerCareerMap = {}; // player_id → { season_id → { goals, assists, ... } }
  for (const a of appearancesRaw) {
    const game = gamesMap.get(a.game_id);
    if (!game) continue;
    const seasonId = makeSeasonId(game.competition_id, parseInt(game.season, 10));
    const key = `${a.player_id}_${seasonId}_${a.player_club_id}`;
    if (!playerCareerMap[a.player_id]) playerCareerMap[a.player_id] = {};
    if (!playerCareerMap[a.player_id][key]) {
      playerCareerMap[a.player_id][key] = {
        season_id: seasonId,
        team_id: `t_${a.player_club_id}`,
        team_name: '',
        competition_id: game.competition_id,
        appearances: 0, minutes_played: 0, goals: 0, assists: 0, yellow_cards: 0, red_cards: 0,
      };
    }
    const c = playerCareerMap[a.player_id][key];
    c.appearances++;
    c.minutes_played += parseInt(a.minutes_played, 10) || 0;
    c.goals += parseInt(a.goals, 10) || 0;
    c.assists += parseInt(a.assists, 10) || 0;
    c.yellow_cards += parseInt(a.yellow_cards, 10) || 0;
    c.red_cards += parseInt(a.red_cards, 10) || 0;
    // Resolve team name
    const tm = teamMeta[a.player_club_id];
    if (tm) c.team_name = tm.short_name;
  }

  const playerDocs = [];
  for (const pid of targetPlayerIds) {
    const p = playersMap.get(pid);
    if (!p) continue;
    const posCode = POSITION_MAP[p.sub_position] || POSITION_MAP[p.position] || 'CM';
    const posGroup = POSITION_GROUP_MAP[posCode] || p.position || 'Midfield';
    const career = Object.values(playerCareerMap[pid] || {});
    const totalGoals = career.reduce((s, c) => s + c.goals, 0);
    const totalAssists = career.reduce((s, c) => s + c.assists, 0);
    const totalApps = career.reduce((s, c) => s + c.appearances, 0);
    const totalMins = career.reduce((s, c) => s + c.minutes_played, 0);

    playerDocs.push({
      player_id: `p_${pid}`,
      tm_player_id: parseInt(pid, 10),
      name: p.name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
      short_name: p.last_name || p.name?.split(' ').pop() || p.name,
      first_name: p.first_name || p.name?.split(' ')[0] || '',
      date_of_birth: p.date_of_birth ? new Date(p.date_of_birth) : null,
      nationality: p.country_of_citizenship || '',
      height_cm: parseInt(p.height_in_cm, 10) || null,
      preferred_foot: p.foot || null,
      primary_position: posCode,
      position_group: posGroup,
      shirt_number: null,
      image_url: p.image_url || '',
      market_value: parseInt(p.market_value_in_eur, 10) || null,
      career,
      aggregate_stats: {
        total_appearances: totalApps,
        total_goals: totalGoals,
        total_assists: totalAssists,
        total_minutes: totalMins,
      }
    });
  }

  // Batch insert
  for (let i = 0; i < playerDocs.length; i += BATCH_SIZE) {
    await Player.insertMany(playerDocs.slice(i, i + BATCH_SIZE), { ordered: false }).catch(() => {});
    if (i % 10000 === 0 && i > 0) process.stdout.write(`   ${i.toLocaleString()} players inserted...\r`);
  }
  console.log(`✅  Seeded ${playerDocs.length.toLocaleString()} players`);

  // ═══════════════════════════════════════════════════════════
  // Phase 6: Seed MATCHES
  // ═══════════════════════════════════════════════════════════
  console.log('🔄  Building match documents (with real lineups, goals, cards, subs)...');
  const matchDocs = [];

  for (const g of gamesRaw) {
    const gameId = g.game_id;
    const compId = g.competition_id;
    const year = parseInt(g.season, 10);
    const seasonId = makeSeasonId(compId, year);
    const homeClubId = g.home_club_id;
    const awayClubId = g.away_club_id;
    const homeGoals = parseInt(g.home_club_goals, 10) || 0;
    const awayGoals = parseInt(g.away_club_goals, 10) || 0;

    // Matchday
    let matchday, stage = 'league', group = null;
    if (compId === 'CL') {
      const clInfo = parseCLStage(g.round);
      stage = clInfo.stage;
      group = clInfo.group;
      matchday = parseMatchday(g.round);
    } else {
      matchday = parseMatchday(g.round);
    }

    // Manager from club_games
    const homeCG = clubGamesMap.get(`${gameId}_${homeClubId}`);
    const awayCG = clubGamesMap.get(`${gameId}_${awayClubId}`);

    // Match ID
    const mId = `${compId}_${year}_${gameId}`;

    // Lineups
    const lineupRows = lineupsMap.get(gameId) || [];
    const buildLineup = (clubId) => {
      const teamLineup = lineupRows.filter(l => String(l.club_id) === String(clubId));
      const starters = teamLineup.filter(l => l.type === 'starting_lineup');
      const subs = teamLineup.filter(l => l.type === 'substitutes');

      // Get events for this game to find sub minutes
      const gameEvents = eventsMap.get(gameId) || [];
      const subEvents = gameEvents.filter(e => e.type === 'Substitutions');

      return {
        starting_xi: starters.map(l => {
          const app = appearancesMap.get(`${gameId}_${l.player_id}`);
          const subOff = subEvents.find(e => String(e.player_id) === String(l.player_id) && String(e.club_id) === String(clubId));
          return {
            player_id: `p_${l.player_id}`,
            name: l.player_name,
            shirt_number: parseInt(l.number, 10) || null,
            position: POSITION_MAP[l.position] || l.position || 'CM',
            captain: l.team_captain === '1',
            rating: rngFloat(6.0, 8.5),
            minutes_played: parseInt(app?.minutes_played, 10) || 90,
            substituted_off: subOff ? (parseInt(subOff.minute, 10) || null) : null,
          };
        }),
        substitutes: subs.map(l => {
          const app = appearancesMap.get(`${gameId}_${l.player_id}`);
          const subOn = subEvents.find(e => String(e.player_in_id) === String(l.player_id) && String(e.club_id) === String(clubId));
          const replacedEvent = subOn ? subOn : null;
          return {
            player_id: `p_${l.player_id}`,
            name: l.player_name,
            shirt_number: parseInt(l.number, 10) || null,
            position: POSITION_MAP[l.position] || l.position || 'SUB',
            substituted_on: subOn ? (parseInt(subOn.minute, 10) || null) : null,
            replaced_player_id: replacedEvent ? `p_${replacedEvent.player_id}` : null,
            rating: rngFloat(5.5, 7.5),
            minutes_played: parseInt(app?.minutes_played, 10) || 0,
          };
        }),
      };
    };

    // Goals
    const gameEvents = eventsMap.get(gameId) || [];
    const goalEvents = gameEvents.filter(e => e.type === 'Goals');
    const cardEvents = gameEvents.filter(e => e.type === 'Cards');
    const subEvents = gameEvents.filter(e => e.type === 'Substitutions');

    const goals = goalEvents.map(e => ({
      minute: parseInt(e.minute, 10) || 0,
      player_id: `p_${e.player_id}`,
      player_name: playersMap.get(e.player_id)?.name || e.club_name || '',
      team_id: `t_${e.club_id}`,
      assist_player_id: e.player_assist_id ? `p_${e.player_assist_id}` : null,
      type: parseGoalType(e.description),
    }));

    const cards = cardEvents.map(e => ({
      minute: parseInt(e.minute, 10) || 0,
      player_id: `p_${e.player_id}`,
      player_name: playersMap.get(e.player_id)?.name || '',
      team_id: `t_${e.club_id}`,
      card_type: parseCardType(e.description),
    }));

    const substitutions = subEvents.map(e => ({
      minute: parseInt(e.minute, 10) || 0,
      team_id: `t_${e.club_id}`,
      player_off_id: `p_${e.player_id}`,
      player_off_name: playersMap.get(e.player_id)?.name || '',
      player_on_id: e.player_in_id ? `p_${e.player_in_id}` : null,
      player_on_name: e.player_in_id ? (playersMap.get(e.player_in_id)?.name || '') : '',
    }));

    const stats = generateMatchStats(homeGoals, awayGoals);

    matchDocs.push({
      match_id: mId,
      tm_game_id: parseInt(gameId, 10),
      competition_id: compId,
      season_id: seasonId,
      season: makeSeasonStr(year),
      matchday,
      stage,
      group,
      date: g.date ? new Date(g.date) : null,
      venue: g.stadium || '',
      attendance: parseInt(g.attendance, 10) || null,
      referee: g.referee || '',
      home_team: {
        team_id: `t_${homeClubId}`,
        name: g.home_club_name,
        code: teamCode(g.home_club_name),
        manager: homeCG?.own_manager_name || '',
        formation: g.home_club_formation || '',
      },
      away_team: {
        team_id: `t_${awayClubId}`,
        name: g.away_club_name,
        code: teamCode(g.away_club_name),
        manager: awayCG?.own_manager_name || '',
        formation: g.away_club_formation || '',
      },
      score: { home: homeGoals, away: awayGoals, ht_home: null, ht_away: null },
      lineups: { home: buildLineup(homeClubId), away: buildLineup(awayClubId) },
      goals,
      cards,
      substitutions,
      stats,
      tags: [],
      status: 'completed',
    });
  }

  // Batch insert matches
  for (let i = 0; i < matchDocs.length; i += BATCH_SIZE) {
    await Match.insertMany(matchDocs.slice(i, i + BATCH_SIZE), { ordered: false }).catch(() => {});
    if (i % 5000 === 0 && i > 0) process.stdout.write(`   ${i.toLocaleString()} matches inserted...\r`);
  }
  console.log(`✅  Seeded ${matchDocs.length.toLocaleString()} matches`);

  // ═══════════════════════════════════════════════════════════
  // Phase 7: Seed PLAYER_MATCH_STATS
  // ═══════════════════════════════════════════════════════════
  console.log('🔄  Building player_match_stats...');
  let pmsCount = 0;
  let pmsBatch = [];

  for (const a of appearancesRaw) {
    const game = gamesMap.get(a.game_id);
    if (!game) continue;
    const seasonId = makeSeasonId(game.competition_id, parseInt(game.season, 10));
    const matchId = `${game.competition_id}_${game.season}_${game.game_id}`;
    const isHome = String(a.player_club_id) === String(game.home_club_id);

    // Look up position from lineups
    const lineupRows = lineupsMap.get(a.game_id) || [];
    const lineupEntry = lineupRows.find(l => String(l.player_id) === String(a.player_id));
    const posCode = lineupEntry ? (POSITION_MAP[lineupEntry.position] || 'CM') : 'CM';
    const posGroup = POSITION_GROUP_MAP[posCode] || 'Midfield';
    const isStarter = lineupEntry?.type === 'starting_lineup';
    const goals = parseInt(a.goals, 10) || 0;
    const assists = parseInt(a.assists, 10) || 0;
    const yellows = parseInt(a.yellow_cards, 10) || 0;
    const reds = parseInt(a.red_cards, 10) || 0;
    const mins = parseInt(a.minutes_played, 10) || 0;

    const synth = generatePlayerStats(posGroup, goals, assists, yellows, reds, mins);

    pmsBatch.push({
      match_id: matchId,
      tm_game_id: parseInt(a.game_id, 10),
      player_id: `p_${a.player_id}`,
      player_name: a.player_name || '',
      team_id: `t_${a.player_club_id}`,
      team_name: teamMeta[a.player_club_id]?.short_name || '',
      competition_id: game.competition_id,
      season_id: seasonId,
      is_home: isHome,
      position_played: posCode,
      is_starter: isStarter,
      minutes_played: mins,
      goals, assists, yellow_cards: yellows, red_cards: reds,
      ...synth,
    });

    if (pmsBatch.length >= BATCH_SIZE) {
      await PlayerMatchStats.insertMany(pmsBatch, { ordered: false }).catch(() => {});
      pmsCount += pmsBatch.length;
      pmsBatch = [];
      if (pmsCount % 50000 === 0) process.stdout.write(`   📊 player_match_stats: ${pmsCount.toLocaleString()}\r`);
    }
  }
  if (pmsBatch.length > 0) {
    await PlayerMatchStats.insertMany(pmsBatch, { ordered: false }).catch(() => {});
    pmsCount += pmsBatch.length;
  }
  console.log(`✅  Seeded ${pmsCount.toLocaleString()} player_match_stats`);

  // ═══════════════════════════════════════════════════════════
  // Phase 8: Seed SPATIAL_EVENTS (the big one)
  // ═══════════════════════════════════════════════════════════
  console.log(`🔄  Seeding spatial_events (~${(matchDocs.length * SPATIAL_EVENTS_PER_MATCH).toLocaleString()} docs)...`);
  console.log('   This will take 20-60 minutes. Go grab a coffee. ☕\n');
  const spatT0 = Date.now();
  let spatCount = 0;
  let spatBatch = [];

  for (let mi = 0; mi < matchDocs.length; mi++) {
    const match = matchDocs[mi];
    const homeStarters = match.lineups?.home?.starting_xi || [];
    const awaySstarters = match.lineups?.away?.starting_xi || [];
    const homeSubs      = match.lineups?.home?.substitutes || [];
    const awaySubs      = match.lineups?.away?.substitutes || [];
    const eventsForMatch = rng(800, 1200);

    // Build weighted player pool so substitutes get proportional event share.
    // Starters ≈ 90 min, subs get their estimated minutes on (default 25).
    const buildPool = (starters, subs, team_id) => {
      const pool = [];
      for (const p of starters) {
        if (!p.player_id) continue;
        const minsOff = p.substituted_off ?? 90;
        const weight  = Math.max(10, Math.round(minsOff));
        const entry   = {
          player_id: p.player_id,
          name: p.name,
          short_name: p.name?.split(' ').pop() || p.name,
          team_id,
          position_group: POSITION_GROUP_MAP[p.position] || 'Midfield',
        };
        for (let w = 0; w < Math.ceil(weight / 10); w++) pool.push(entry);
      }
      for (const p of subs) {
        if (!p.player_id || !p.substituted_on) continue;  // skip unused subs
        const minsOn  = p.substituted_on ?? 65;
        const minsOff = 90;
        const weight  = Math.max(5, Math.round((minsOff - minsOn)));
        const entry   = {
          player_id: p.player_id,
          name: p.name,
          short_name: p.name?.split(' ').pop() || p.name,
          team_id,
          position_group: POSITION_GROUP_MAP[p.position] || 'Midfield',
        };
        for (let w = 0; w < Math.ceil(weight / 10); w++) pool.push(entry);
      }
      return pool;
    };

    const homePlayers = buildPool(homeStarters, homeSubs, match.home_team.team_id);
    const awayPlayers = buildPool(awaySstarters, awaySubs, match.away_team.team_id);
    const homeSet     = new Set(homePlayers.map(p => p.player_id));

    const allPlayers = [...homePlayers, ...awayPlayers];
    if (allPlayers.length === 0) continue;

    for (let ei = 0; ei < eventsForMatch; ei++) {
      const player = allPlayers[ei % allPlayers.length];
      const teamSide = homeSet.has(player.player_id) ? 'home' : 'away';

      spatBatch.push(createSpatialEvent(match.match_id, match.competition_id, match.season_id, player, teamSide, ei));

      if (spatBatch.length >= SPATIAL_BATCH_SIZE) {
        await SpatialEvent.insertMany(spatBatch, { ordered: false });
        spatCount += spatBatch.length;
        spatBatch = [];
        if (spatCount % 500000 === 0) {
          const est = matchDocs.length * SPATIAL_EVENTS_PER_MATCH;
          const pct = ((spatCount / est) * 100).toFixed(1);
          console.log(`   📊 Progress: ${spatCount.toLocaleString()} / ~${est.toLocaleString()} (${pct}%) [${elapsed(spatT0)}]`);
        }
      }
    }
  }
  if (spatBatch.length > 0) {
    await SpatialEvent.insertMany(spatBatch, { ordered: false });
    spatCount += spatBatch.length;
  }
  console.log(`✅  Seeded ${spatCount.toLocaleString()} spatial_events [${elapsed(spatT0)}]`);

  // ═══════════════════════════════════════════════════════════
  // Phase 9: Create Indexes
  // ═══════════════════════════════════════════════════════════
  console.log('\n📇  Creating indexes...');
  const ixT0 = Date.now();

  await db.collection('competitions').createIndex({ competition_id: 1 }, { unique: true });
  await db.collection('seasons').createIndex({ season_id: 1 }, { unique: true });
  await db.collection('seasons').createIndex({ competition_id: 1, start_year: -1 });
  await db.collection('teams').createIndex({ team_id: 1 }, { unique: true });
  await db.collection('teams').createIndex({ tm_club_id: 1 });
  await db.collection('teams').createIndex({ short_name: 1 });
  await db.collection('players').createIndex({ player_id: 1 }, { unique: true });
  await db.collection('players').createIndex({ tm_player_id: 1 });
  await db.collection('players').createIndex({ name: 'text', short_name: 'text' });
  await db.collection('players').createIndex({ primary_position: 1 });
  await db.collection('matches').createIndex({ match_id: 1 }, { unique: true });
  await db.collection('matches').createIndex({ tm_game_id: 1 });
  await db.collection('matches').createIndex({ competition_id: 1, season_id: 1, matchday: 1 });
  await db.collection('matches').createIndex({ date: -1 });
  await db.collection('matches').createIndex({ 'home_team.team_id': 1, season_id: 1 });
  await db.collection('matches').createIndex({ 'away_team.team_id': 1, season_id: 1 });
  await db.collection('player_match_stats').createIndex({ match_id: 1, player_id: 1 });
  await db.collection('player_match_stats').createIndex({ player_id: 1, season_id: 1 });
  await db.collection('player_match_stats').createIndex({ team_id: 1, match_id: 1 });
  await db.collection('player_match_stats').createIndex({ season_id: 1, goals: -1 });
  await db.collection('player_match_stats').createIndex({ season_id: 1, rating: -1 });
  await db.collection('spatial_events').createIndex({ match_id: 1, player_id: 1 });
  await db.collection('spatial_events').createIndex({ match_id: 1, event_type: 1 });
  await db.collection('spatial_events').createIndex({ match_id: 1, team_id: 1 });
  await db.collection('spatial_events').createIndex({ player_id: 1, season_id: 1, event_type: 1 });

  console.log(`✅  All indexes created [${elapsed(ixT0)}]`);

  // ═══════════════════════════════════════════════════════════
  // DONE
  // ═══════════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════');
  console.log(`🎉  Database seeding complete! Total time: ${elapsed(t0)}`);
  console.log('═══════════════════════════════════════════════════\n');

  await mongoose.disconnect();
  process.exit(0);
}

main().catch(err => {
  console.error('💀  Fatal error:', err);
  process.exit(1);
});
