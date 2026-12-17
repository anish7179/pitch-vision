// ═══════════════════════════════════════════════════════════════
// src/utils/espn.service.js — ESPN Unofficial API Proxy Service
// ═══════════════════════════════════════════════════════════════
// Fetches real-time football data from ESPN's undocumented public
// API endpoints. Includes in-memory TTL caching to avoid hammering
// ESPN servers and respect their implicit rate limits.
//
// ESPN API is free, requires no authentication, and returns JSON.
// However, it can change at any time without notice.
//
// ARCHITECTURE:
//   - Simple in-memory Map cache with TTL expiry
//   - Redis cache is attempted first if available (graceful fallback)
//   - Each function maps ESPN's deeply nested response into a flat,
//     frontend-friendly shape
// ═══════════════════════════════════════════════════════════════

import redisClient from '../config/redisClient.js';

const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';

// ── League ID Mapping ────────────────────────────────────────
// Maps PitchVision V2 competition IDs to ESPN league slugs
export const LEAGUE_MAP = {
  'GB1':  'eng.1',
  'ES1':  'esp.1',
  'L1':   'ger.1',
  'IT1':  'ita.1',
  'FR1':  'fra.1',
  'CL':   'uefa.champions',
  'EL':   'uefa.europa',
  // Allow direct ESPN slugs as pass-through
  'eng.1': 'eng.1',
  'esp.1': 'esp.1',
  'ger.1': 'ger.1',
  'ita.1': 'ita.1',
  'fra.1': 'fra.1',
};

// ── In-Memory TTL Cache ──────────────────────────────────────
// Fallback when Redis is unavailable. Each entry stores { data, expiresAt }.
const memCache = new Map();
const DEFAULT_TTL = 5 * 60; // 5 minutes in seconds

async function cacheGet(key) {
  // Try Redis first
  try {
    if (redisClient?.status === 'ready') {
      const cached = await redisClient.get(key);
      if (cached) return JSON.parse(cached);
    }
  } catch { /* Redis unavailable, fall through */ }

  // Fallback to in-memory
  const entry = memCache.get(key);
  if (entry && Date.now() < entry.expiresAt) {
    return entry.data;
  }
  if (entry) memCache.delete(key);
  return null;
}

async function cacheSet(key, data, ttl = DEFAULT_TTL) {
  // Try Redis first
  try {
    if (redisClient?.status === 'ready') {
      await redisClient.set(key, JSON.stringify(data), 'EX', ttl);
    }
  } catch { /* Redis unavailable, fall through */ }

  // Always store in memory as fallback
  memCache.set(key, { data, expiresAt: Date.now() + ttl * 1000 });
}

// ── ESPN Fetch Helper ────────────────────────────────────────
async function espnFetch(url, cacheKey, ttl = DEFAULT_TTL) {
  // Check cache
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  // Fetch from ESPN
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'PitchVision/1.0',
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`ESPN API returned ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();
  await cacheSet(cacheKey, data, ttl);
  return data;
}

// ── Resolve league slug ──────────────────────────────────────
function resolveLeague(league) {
  return LEAGUE_MAP[league] || league || 'eng.1';
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API: getTeams(league)
// Returns all teams in a league with logos, colors, IDs
// ═══════════════════════════════════════════════════════════════
export async function getEspnTeams(league) {
  const slug = resolveLeague(league);
  const url = `${ESPN_BASE}/${slug}/teams`;
  const cacheKey = `espn:teams:${slug}`;

  const raw = await espnFetch(url, cacheKey, 60 * 60); // Cache 1 hour

  // ESPN response shape: { sports: [{ leagues: [{ teams: [{ team: {...} }] }] }] }
  const leagueData = raw?.sports?.[0]?.leagues?.[0];
  if (!leagueData?.teams) return [];

  return leagueData.teams.map(({ team: t }) => ({
    espn_id: t.id,
    name: t.displayName || t.name,
    short_name: t.shortDisplayName || t.nickname,
    abbreviation: t.abbreviation,
    slug: t.slug,
    color: t.color ? `#${t.color}` : '#16a34a',
    alternate_color: t.alternateColor ? `#${t.alternateColor}` : '#000000',
    logo: t.logos?.[0]?.href || null,
    logo_dark: t.logos?.find(l => l.rel?.includes('dark'))?.href || t.logos?.[0]?.href || null,
    is_active: t.isActive,
  }));
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API: getTeamRoster(league, espnTeamId)
// Returns current squad with jersey, position, age, stats, headshot
// ═══════════════════════════════════════════════════════════════
export async function getEspnRoster(league, espnTeamId) {
  const slug = resolveLeague(league);
  const url = `${ESPN_BASE}/${slug}/teams/${espnTeamId}/roster`;
  const cacheKey = `espn:roster:${slug}:${espnTeamId}`;

  const raw = await espnFetch(url, cacheKey, 30 * 60); // Cache 30 min

  const athletes = raw?.athletes || [];
  const season = raw?.season || {};

  // Map position abbreviation to PitchVision position groups
  const posMap = { 'G': 'Goalkeeper', 'D': 'Defender', 'M': 'Midfielder', 'F': 'Attacker' };

  const squad = athletes.map(a => {
    // Extract season stats from the statistics object
    const stats = {};
    const splits = a.statistics?.splits;
    if (splits?.categories) {
      for (const cat of splits.categories) {
        for (const stat of (cat.stats || [])) {
          stats[stat.name] = stat.value;
        }
      }
    }

    return {
      espn_id: a.id,
      name: a.displayName || a.fullName,
      short_name: a.shortName,
      jersey: a.jersey || null,
      age: a.age || null,
      position: posMap[a.position?.abbreviation] || a.position?.displayName || 'Unknown',
      position_abbr: a.position?.abbreviation || '',
      nationality: a.citizenship || null,
      flag: a.flag?.href || null,
      headshot: a.headshot?.href || null,
      height: a.displayHeight || null,
      weight: a.displayWeight || null,
      status: a.status?.type || 'active',
      injuries: a.injuries || [],
      season_stats: {
        appearances: stats.appearances || 0,
        goals: stats.totalGoals || 0,
        assists: stats.goalAssists || 0,
        yellow_cards: stats.yellowCards || 0,
        red_cards: stats.redCards || 0,
        shots: stats.totalShots || 0,
        shots_on_target: stats.shotsOnTarget || 0,
        fouls_committed: stats.foulsCommitted || 0,
        saves: stats.saves || 0,
        goals_conceded: stats.goalsConceded || 0,
      },
    };
  });

  return { season, squad };
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API: getScoreboard(league, date?)
// Returns today's matches (or specified date) with live scores
// ═══════════════════════════════════════════════════════════════
export async function getEspnScoreboard(league, date) {
  const slug = resolveLeague(league);
  let url = `${ESPN_BASE}/${slug}/scoreboard`;
  if (date) url += `?dates=${date}`; // Format: YYYYMMDD

  const cacheKey = `espn:scoreboard:${slug}:${date || 'today'}`;
  const raw = await espnFetch(url, cacheKey, 60); // Cache 1 min for live data

  const events = raw?.events || [];
  const leagueMeta = raw?.leagues?.[0] || {};

  return {
    league: {
      name: leagueMeta.name,
      abbreviation: leagueMeta.abbreviation,
      logo: leagueMeta.logos?.[0]?.href,
      season: leagueMeta.season,
    },
    matches: events.map(evt => {
      const comp = evt.competitions?.[0] || {};
      const home = comp.competitors?.find(c => c.homeAway === 'home');
      const away = comp.competitors?.find(c => c.homeAway === 'away');
      const status = comp.status || evt.status || {};

      return {
        id: evt.id,
        name: evt.name,
        short_name: evt.shortName,
        date: evt.date,
        venue: comp.venue?.fullName || comp.venue?.displayName || null,
        status: {
          state: status.type?.state, // 'pre', 'in', 'post'
          detail: status.type?.detail,
          short_detail: status.type?.shortDetail,
          clock: status.displayClock,
          completed: status.type?.completed || false,
        },
        home_team: home ? {
          espn_id: home.team?.id,
          name: home.team?.displayName || home.team?.name,
          short_name: home.team?.shortDisplayName,
          abbreviation: home.team?.abbreviation,
          logo: home.team?.logo,
          color: home.team?.color ? `#${home.team.color}` : null,
          score: home.score,
          form: home.form,
          record: home.records?.[0]?.summary,
          winner: home.winner,
        } : null,
        away_team: away ? {
          espn_id: away.team?.id,
          name: away.team?.displayName || away.team?.name,
          short_name: away.team?.shortDisplayName,
          abbreviation: away.team?.abbreviation,
          logo: away.team?.logo,
          color: away.team?.color ? `#${away.team.color}` : null,
          score: away.score,
          form: away.form,
          record: away.records?.[0]?.summary,
          winner: away.winner,
        } : null,
      };
    }),
  };
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API: getStandings(league)
// Returns current league standings
// ═══════════════════════════════════════════════════════════════
export async function getEspnStandings(league) {
  const slug = resolveLeague(league);
  const url = `${ESPN_BASE}/${slug}/standings`;
  const cacheKey = `espn:standings:${slug}`;

  const raw = await espnFetch(url, cacheKey, 15 * 60); // Cache 15 min

  // ESPN standings can be empty early in season
  const children = raw?.children || [];
  if (children.length === 0) return { standings: [], season: null };

  const group = children[0]; // Usually the main league group
  const entries = group?.standings?.entries || [];
  const season = group?.season || {};

  return {
    season,
    standings: entries.map((entry, idx) => {
      const team = entry.team || {};
      const statsMap = {};
      for (const s of (entry.stats || [])) {
        statsMap[s.name] = s.value;
      }

      return {
        position: idx + 1,
        espn_id: team.id,
        name: team.displayName || team.name,
        short_name: team.shortDisplayName,
        abbreviation: team.abbreviation,
        logo: team.logos?.[0]?.href || null,
        played: statsMap.gamesPlayed || 0,
        wins: statsMap.wins || 0,
        draws: statsMap.ties || 0,
        losses: statsMap.losses || 0,
        goals_for: statsMap.pointsFor || 0,
        goals_against: statsMap.pointsAgainst || 0,
        goal_difference: statsMap.pointDifferential || 0,
        points: statsMap.points || 0,
      };
    }),
  };
}

export default {
  getEspnTeams,
  getEspnRoster,
  getEspnScoreboard,
  getEspnStandings,
  LEAGUE_MAP,
};
