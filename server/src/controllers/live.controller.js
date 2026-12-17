// ============================================================
// src/controllers/live.controller.js
// ============================================================
// Match calendar data controller.
//
// Strategy:
//   DB dates (2014-08-01 → 2025-05-31):  MongoDB matches collection
//   Live dates (2025-06-01+):             TheSportsDB (primary, keyless)
//                                          + football-data.org (supplement if available)
//
// All responses use the same normalised shape so the frontend
// doesn't need to care about the source.
// ============================================================

import https from 'https';
import mongoose from 'mongoose';
import redisClient from '../config/redisClient.js';

const db = () => mongoose.connection.db;


const FD_BASE   = 'https://api.football-data.org/v4';
const FD_KEY    = process.env.FOOTBALL_DATA_KEY;
// Note: TheSportsDB deprecated key "3" (returns 403); free test key is "123"
const TSDB_BASE = 'https://www.thesportsdb.com/api/v1/json/123';

// In-memory fallback cache when Redis is unavailable
const memCache = new Map();

// DB date range (matches collection)
const DB_START = '2014-08-01';
const DB_END   = '2025-05-31';

// football-data.org comp codes (subscribed)
const FD_COMPS = ['PL', 'PD', 'BL1', 'SA', 'FL1', 'CL'];

// TheSportsDB league name → comp code
const TSDB_LEAGUES = {
  'English Premier League': 'PL',
  'La Liga':                'PD',
  'Bundesliga':             'BL1',
  'Serie A':                'SA',
  'Ligue 1':                'FL1',
  'UEFA Champions League':  'CL',
};

// DB comp ID → FD code (for standings/fixtures)
const DB_TO_FD = { GB1:'PL', L1:'BL1', ES1:'PD', FR1:'FL1', IT1:'SA', CL:'CL' };

// ── HTTP ──────────────────────────────────────────────────────
function fetchJson(url, extraHeaders, timeoutMs) {
  const headers = Object.assign({
    'User-Agent': 'PitchVision/1.0',
    'Accept-Encoding': 'identity',
  }, extraHeaders || {});

  return new Promise((resolve) => {
    const req = https.get(url, { headers, timeout: timeoutMs || 7000 }, res => {
      let raw = '';
      res.on('data', c => { raw += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, data: null }); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 408, data: null }); });
    req.on('error', () => resolve({ status: 500, data: null }));
  });
}

// ── Cache (Redis primary, in-memory fallback) ─────────────────
async function cacheGet(key) {
  try {
    if (redisClient?.status === 'ready') {
      const v = await redisClient.get(key);
      if (v) return JSON.parse(v);
    }
  } catch {}
  const entry = memCache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry.data;
  memCache.delete(key);
  return null;
}

async function cacheSet(key, value, ttl) {
  memCache.set(key, { data: value, expiresAt: Date.now() + ttl * 1000 });
  try {
    if (redisClient?.status === 'ready') {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttl);
    }
  } catch {}
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ── Normalise shapes ──────────────────────────────────────────
function normaliseFdMatch(m) {
  const status = m.status || 'UNKNOWN';
  const isLive = status === 'IN_PLAY' || status === 'PAUSED';
  const isDone = status === 'FINISHED';
  return {
    match_id:    String(m.id),
    source:      'football-data.org',
    competition: { code: m.competition?.code, name: m.competition?.name },
    matchday:    m.matchday,
    utcDate:     m.utcDate,
    status, isLive, isDone,
    homeTeam: { id: String(m.homeTeam?.id), name: m.homeTeam?.name, short: m.homeTeam?.shortName || m.homeTeam?.tla, crest: m.homeTeam?.crest },
    awayTeam: { id: String(m.awayTeam?.id), name: m.awayTeam?.name, short: m.awayTeam?.shortName || m.awayTeam?.tla, crest: m.awayTeam?.crest },
    score: {
      home: (isDone || isLive) ? (m.score?.fullTime?.home ?? null) : null,
      away: (isDone || isLive) ? (m.score?.fullTime?.away ?? null) : null,
      halfTime: { home: m.score?.halfTime?.home ?? null, away: m.score?.halfTime?.away ?? null },
    },
    spatialAvailable: false,
  };
}

function normaliseTsdbEvent(e) {
  const compCode = TSDB_LEAGUES[e.strLeague];
  const isDone = ['FT', 'AOT', 'APen'].includes(e.strStatus);
  const isLive = ['1H', 'HT', '2H', 'ET', 'EP'].includes(e.strStatus);
  const hs = e.intHomeScore != null ? parseInt(e.intHomeScore) : null;
  const as = e.intAwayScore != null ? parseInt(e.intAwayScore) : null;
  return {
    match_id:    e.idEvent,
    source:      'thesportsdb',
    competition: { code: compCode, name: e.strLeague },
    matchday:    parseInt(e.intRound) || null,
    utcDate:     e.dateEvent + 'T' + (e.strTime || '00:00:00'),
    status:      isDone ? 'FINISHED' : isLive ? 'IN_PLAY' : 'SCHEDULED',
    isLive, isDone,
    homeTeam: { id: e.idHomeTeam, name: e.strHomeTeam, short: (e.strHomeTeam || '').split(' ').slice(0, 2).join(' '), crest: e.strHomeTeamBadge },
    awayTeam: { id: e.idAwayTeam, name: e.strAwayTeam, short: (e.strAwayTeam || '').split(' ').slice(0, 2).join(' '), crest: e.strAwayTeamBadge },
    score: {
      home: (isDone || isLive) ? hs : null,
      away: (isDone || isLive) ? as : null,
      halfTime: { home: null, away: null },
    },
    spatialAvailable: false,
  };
}

function normaliseDbMatch(m) {
  const isDone = (m.score?.home != null && m.score?.away != null);
  return {
    match_id:    String(m.match_id || m._id),
    source:      'database',
    competition: { code: DB_TO_FD[m.competition_id] || m.competition_id, name: m.competition_id },
    matchday:    m.matchday,
    utcDate:     m.date ? (typeof m.date === 'string' ? m.date : m.date.toISOString()) : null,
    status:      isDone ? 'FINISHED' : 'SCHEDULED',
    isLive:      false,
    isDone,
    homeTeam: { id: String(m.home_team?.team_id || m.home_team), name: m.home_team?.name || String(m.home_team), short: m.home_team?.short_name || m.home_team?.name, crest: null },
    awayTeam: { id: String(m.away_team?.team_id || m.away_team), name: m.away_team?.name || String(m.away_team), short: m.away_team?.short_name || m.away_team?.name, crest: null },
    score: {
      home: m.score?.home ?? null,
      away: m.score?.away ?? null,
      halfTime: { home: m.score?.ht_home ?? null, away: m.score?.ht_away ?? null },
    },
    spatialAvailable: true, // DB matches have spatial data
  };
}

// ── Controller: GET /api/live/matches?date=YYYY-MM-DD ─────────
export async function getMatchesByDate(req, res) {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ success: false, error: 'Invalid date format' });
    }

    const isPast = date < new Date().toISOString().slice(0, 10);
    const calKey = 'live:cal:' + date;
    const calTtl = isPast ? 86400 : 300;

    const calCached = await cacheGet(calKey);
    if (calCached) return res.json({ success: true, source: 'cache', date, matches: calCached });

    const isDbDate = date >= DB_START && date <= DB_END;
    let allMatches = [];
    let dataSource = '';

    // ── DB dates: query MongoDB ───────────────────────────────
    if (isDbDate) {
      try {
        const dayStart = new Date(date + 'T00:00:00.000Z');
        const dayEnd   = new Date(date + 'T23:59:59.999Z');

        const dbMatches = await db().collection('matches')
          .find({ date: { $gte: dayStart, $lte: dayEnd } })
          .project({ _id: 0, match_id: 1, competition_id: 1, matchday: 1, date: 1,
            home_team: 1, away_team: 1, score: 1, season_id: 1 })
          .limit(50)
          .toArray();

        allMatches = dbMatches.map(normaliseDbMatch);
        dataSource = 'database';
      } catch (dbErr) {
        console.error('[live] DB query error:', dbErr.message);
      }
    }

    // ── Live dates (or DB returned 0): football-data.org primary ──
    // Note: FD v4 `dateTo` is exclusive, so query [date, date + 1 day)
    if (allMatches.length === 0 && FD_KEY) {
      const nextDay = addDays(date, 1);
      const { status, data } = await fetchJson(
        FD_BASE + '/matches?dateFrom=' + date + '&dateTo=' + nextDay,
        { 'X-Auth-Token': FD_KEY }, 7000
      );

      if (status === 200 && data?.matches) {
        allMatches = data.matches
          .filter(m => FD_COMPS.includes(m.competition?.code) && m.utcDate?.slice(0, 10) === date)
          .map(normaliseFdMatch);
        dataSource = 'football-data.org';
      }
    }

    // ── Fallback: TheSportsDB (if FD failed or returned 0) ──────
    if (allMatches.length === 0) {
      const { status, data } = await fetchJson(
        TSDB_BASE + '/eventsday.php?d=' + date + '&s=Soccer'
      );

      if (status === 200 && data?.events) {
        const leagueNames = Object.keys(TSDB_LEAGUES);
        allMatches = data.events
          .filter(e => leagueNames.includes(e.strLeague))
          .map(normaliseTsdbEvent);
        if (allMatches.length > 0) dataSource = 'thesportsdb';
      }
    }

    // Sort: live → finished → scheduled, then by kickoff
    allMatches.sort((a, b) => {
      const order = { IN_PLAY: 0, PAUSED: 1, FINISHED: 2, SCHEDULED: 3, TIMED: 3, UNKNOWN: 4 };
      const ao = order[a.status] ?? 4;
      const bo = order[b.status] ?? 4;
      if (ao !== bo) return ao - bo;
      return new Date(a.utcDate) - new Date(b.utcDate);
    });

    await cacheSet(calKey, allMatches, calTtl);
    return res.json({ success: true, source: dataSource, date, matches: allMatches });

  } catch (err) {
    console.error('[live] getMatchesByDate:', err.message);
    res.status(500).json({ success: false, error: 'Failed to fetch matches' });
  }
}

// ── ESPN enrichment helpers for live match detail ─────────────
const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const COMP_TO_ESPN = {
  PL: 'eng.1', PD: 'esp.1', BL1: 'ger.1', SA: 'ita.1', FL1: 'fra.1', CL: 'uefa.champions',
};

const ESPN_POS_MAP = {
  G: 'GK', GK: 'GK',
  CD: 'CB', 'CD-L': 'LCB', 'CD-R': 'RCB', SW: 'SW',
  LB: 'LB', RB: 'RB', LWB: 'LWB', RWB: 'RWB', D: 'CB',
  DM: 'CDM', 'DM-L': 'LCM', 'DM-R': 'RCM', CDM: 'CDM',
  CM: 'CM', 'CM-L': 'LCM', 'CM-R': 'RCM', M: 'CM',
  LM: 'LM', RM: 'RM',
  AM: 'CAM', 'AM-L': 'LW', 'AM-R': 'RW', CAM: 'CAM',
  LW: 'LW', RW: 'RW', LF: 'LW', RF: 'RW',
  F: 'ST', 'F-L': 'LW', 'F-R': 'RW', CF: 'CF', 'CF-L': 'SS', 'CF-R': 'SS', ST: 'ST',
};

function normTeamName(s) {
  return (s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|sc|ac|as|us|rc|cd|ud|sd|fk|sk|sv|vfl|vfb|tsg|rb|ssc|ss|afc|bfc|sl|ogc|osc|aj|fsv|club)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function teamsMatch(a, b) {
  const na = normTeamName(a), nb = normTeamName(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const ta = na.split(' ').filter(w => w.length >= 3);
  const tb = nb.split(' ').filter(w => w.length >= 3);
  return ta.some(w => tb.includes(w));
}

function parseClockMin(displayVal, clockVal) {
  if (displayVal) {
    const m = String(displayVal).match(/^(\d+)/);
    if (m) return parseInt(m[1], 10);
  }
  if (typeof clockVal === 'number' && clockVal > 0) return Math.ceil(clockVal / 60);
  return 0;
}

async function fetchEspnSummary(compCode, utcDate, homeNames, awayNames) {
  const slug = COMP_TO_ESPN[compCode];
  if (!slug || !utcDate) return null;

  const yyyymmdd = utcDate.slice(0, 10).replace(/-/g, '');
  const sbKey = `live:espn:sb:${slug}:${yyyymmdd}`;
  let sb = await cacheGet(sbKey);
  if (!sb) {
    const res = await fetchJson(`${ESPN_BASE}/${slug}/scoreboard?dates=${yyyymmdd}`, null, 7000);
    if (res.status === 200 && res.data?.events) {
      sb = res.data;
      await cacheSet(sbKey, sb, 300);
    }
  }
  const events = sb?.events || [];
  const matched = events.find(ev => {
    const comps = ev.competitions?.[0]?.competitors || [];
    const eh = comps.find(c => c.homeAway === 'home')?.team?.displayName || '';
    const ea = comps.find(c => c.homeAway === 'away')?.team?.displayName || '';
    return homeNames.some(h => teamsMatch(h, eh)) && awayNames.some(a => teamsMatch(a, ea));
  });
  if (!matched) return null;

  const sumKey = `live:espn:sum:${slug}:${matched.id}`;
  const cached = await cacheGet(sumKey);
  if (cached) return cached;

  const sumRes = await fetchJson(`${ESPN_BASE}/${slug}/summary?event=${matched.id}`, null, 12000);
  if (sumRes.status === 200 && sumRes.data) {
    await cacheSet(sumKey, sumRes.data, 300);
    return sumRes.data;
  }
  return null;
}

function mapEspnToMatchDetail(sum, baseMatch) {
  const comp = sum.header?.competitions?.[0];
  const espnHome = comp?.competitors?.find(c => c.homeAway === 'home');
  const espnAway = comp?.competitors?.find(c => c.homeAway === 'away');
  const homeEspnId = espnHome?.id || espnHome?.team?.id;

  // Sub minute map per athlete displayName / id for TacticalLineup badges
  const subOffMins = {};
  const subOnMins = {};
  const timeline = [];

  for (const ke of (sum.keyEvents || [])) {
    const t = (ke.type?.type || ke.type?.text || '').toLowerCase();
    const min = parseClockMin(ke.clock?.displayValue, ke.clock?.value);
    const timeStr = ke.clock?.displayValue || (min ? `${min}'` : '');
    const teamId = ke.team?.id;
    const isHomeEvent = homeEspnId && teamId && String(teamId) === String(homeEspnId);
    const teamName = ke.team?.displayName || (isHomeEvent ? baseMatch.home_team : baseMatch.away_team);
    const participants = (ke.participants || []).map(p => p.athlete?.displayName).filter(Boolean);

    if (ke.scoringPlay || t.includes('goal')) {
      const isOwnGoal = t.includes('own-goal');
      const scorer = participants[0] || ke.shortText || 'Goal';
      const assist = participants[1];
      timeline.push({
        time: timeStr,
        event: isOwnGoal ? `Own Goal (${teamName})` : `Goal! (${teamName})`,
        type: isHomeEvent ? 'positive' : 'negative',
        desc: ke.text || (assist ? `${scorer} (Assist: ${assist})` : scorer),
        minute: min,
      });
    } else if (t.includes('yellow-card') || t.includes('red-card')) {
      const isRed = t.includes('red-card');
      const player = participants[0] || '';
      timeline.push({
        time: timeStr,
        event: isRed ? 'Red Card' : 'Yellow Card',
        type: 'neutral',
        desc: ke.text || `${player} (${teamName})`,
        minute: min,
      });
    } else if (t.includes('substitution')) {
      const playerOn = participants[0];
      const playerOff = participants[1];
      if (playerOn && min) subOnMins[playerOn] = min;
      if (playerOff && min) subOffMins[playerOff] = min;
      timeline.push({
        time: timeStr,
        event: 'Substitution',
        type: 'neutral',
        desc: playerOn && playerOff ? `${playerOn} replaces ${playerOff} (${teamName})` : (ke.text || ke.shortText || 'Substitution'),
        minute: min,
      });
    }
  }
  timeline.sort((a, b) => (a.minute || 0) - (b.minute || 0));

  // Lineups
  const mapRoster = (rosterObj, teamName) => {
    if (!rosterObj?.roster) return [];
    return rosterObj.roster.map((r, idx) => {
      const name = r.athlete?.displayName || r.athlete?.shortName || 'Unknown';
      const rawPos = (r.position?.abbreviation || '').toUpperCase();
      const pos = r.starter ? (ESPN_POS_MAP[rawPos] || 'CM') : (rawPos === 'SUB' ? null : rawPos);
      const pid = String(r.athlete?.id || `${teamName}-${idx}`);
      const subMin = r.starter ? subOffMins[name] : subOnMins[name];
      return {
        id: pid,
        name,
        team: teamName,
        position: pos,
        rating: null,
        num: r.jersey ? parseInt(r.jersey, 10) || r.jersey : (idx + 1),
        isBench: !r.starter,
        isSubbedOff: !!r.subbedOut,
        isSubbedOn: !!r.subbedIn,
        minutes_played: subMin || null,
      };
    });
  };

  const homeRoster = (sum.rosters || []).find(r => r.homeAway === 'home');
  const awayRoster = (sum.rosters || []).find(r => r.homeAway === 'away');
  const lineups = (homeRoster || awayRoster) ? {
    home: mapRoster(homeRoster, baseMatch.home_team),
    away: mapRoster(awayRoster, baseMatch.away_team),
  } : null;

  // Boxscore stats
  const hBox = (sum.boxscore?.teams || []).find(t => t.homeAway === 'home')?.statistics || [];
  const aBox = (sum.boxscore?.teams || []).find(t => t.homeAway === 'away')?.statistics || [];
  const statVal = (arr, name) => {
    const item = arr.find(s => s.name === name);
    return item ? parseFloat(item.displayValue) : null;
  };
  const pct = (a, b) => {
    const na = a || 0, nb = b || 0;
    const total = na + nb || 1;
    return { homePct: Math.round((na / total) * 100), awayPct: Math.round((nb / total) * 100) };
  };

  const statDefs = [
    { name: 'possessionPct', label: 'Possession', suffix: '%' },
    { name: 'totalShots', label: 'Shots' },
    { name: 'shotsOnTarget', label: 'Shots on Target' },
    { name: 'totalPasses', label: 'Total Passes' },
    { name: 'passPct', label: 'Pass Accuracy', scale100: true, suffix: '%' },
    { name: 'wonCorners', label: 'Corners' },
    { name: 'foulsCommitted', label: 'Fouls' },
    { name: 'totalTackles', label: 'Tackles' },
    { name: 'interceptions', label: 'Interceptions' },
    { name: 'saves', label: 'Saves' },
  ];

  const stats = [];
  if (hBox.length && aBox.length) {
    for (const def of statDefs) {
      let hv = statVal(hBox, def.name);
      let av = statVal(aBox, def.name);
      if (hv == null && av == null) continue;
      if (def.scale100) {
        if (hv != null && hv <= 1) hv = Math.round(hv * 100);
        if (av != null && av <= 1) av = Math.round(av * 100);
      }
      const p = pct(hv, av);
      stats.push({
        label: def.label,
        home: def.suffix ? `${hv ?? 0}${def.suffix}` : (hv ?? 0),
        away: def.suffix ? `${av ?? 0}${def.suffix}` : (av ?? 0),
        homePct: p.homePct,
        awayPct: p.awayPct,
      });
    }
  }

  return {
    venue: sum.gameInfo?.venue?.fullName || baseMatch.venue,
    attendance: sum.gameInfo?.attendance || null,
    home_formation: homeRoster?.formation || null,
    away_formation: awayRoster?.formation || null,
    timeline,
    lineups,
    stats,
  };
}

// ── Controller: GET /api/live/match/:id ──────────────────────
export async function getMatchDetail(req, res) {
  try {
    const { id } = req.params;
    const key = 'live:match:v2:' + id;
    const cached = await cacheGet(key);
    if (cached) return res.json({ success: true, source: 'cache', data: cached, match: cached });

    let base = null;
    let homeNames = [];
    let awayNames = [];

    if (FD_KEY) {
      const { status, data } = await fetchJson(FD_BASE + '/matches/' + id, { 'X-Auth-Token': FD_KEY }, 8000);
      if (status === 200 && data?.homeTeam && data?.awayTeam) {
        const norm = normaliseFdMatch(data);
        homeNames = [data.homeTeam.name, data.homeTeam.shortName, data.homeTeam.tla].filter(Boolean);
        awayNames = [data.awayTeam.name, data.awayTeam.shortName, data.awayTeam.tla].filter(Boolean);
        base = {
          match_id: norm.match_id,
          source: 'football-data.org',
          competition_id: norm.competition?.code,
          competition_name: norm.competition?.name,
          matchday: norm.matchday,
          date: norm.utcDate,
          venue: data.venue || null,
          status: norm.status,
          isLive: norm.isLive,
          isDone: norm.isDone,
          home_team: norm.homeTeam.name,
          away_team: norm.awayTeam.name,
          home_crest: norm.homeTeam.crest,
          away_crest: norm.awayTeam.crest,
          score: {
            home: norm.score.home ?? 0,
            away: norm.score.away ?? 0,
            halfTime: norm.score.halfTime,
          },
          spatialAvailable: false,
        };
      }
    }

    // Fallback to TheSportsDB event lookup if id isn't an FD match ID
    if (!base) {
      const { status, data } = await fetchJson(`${TSDB_BASE}/lookupevent.php?id=${id}`, null, 7000);
      const ev = data?.events?.[0];
      if (status === 200 && ev) {
        const norm = normaliseTsdbEvent(ev);
        homeNames = [ev.strHomeTeam].filter(Boolean);
        awayNames = [ev.strAwayTeam].filter(Boolean);
        base = {
          match_id: norm.match_id,
          source: 'thesportsdb',
          competition_id: norm.competition?.code,
          competition_name: norm.competition?.name,
          matchday: norm.matchday,
          date: norm.utcDate,
          venue: ev.strVenue || null,
          status: norm.status,
          isLive: norm.isLive,
          isDone: norm.isDone,
          home_team: norm.homeTeam.name,
          away_team: norm.awayTeam.name,
          home_crest: norm.homeTeam.crest,
          away_crest: norm.awayTeam.crest,
          score: {
            home: norm.score.home ?? 0,
            away: norm.score.away ?? 0,
            halfTime: norm.score.halfTime,
          },
          spatialAvailable: false,
        };
      }
    }

    if (!base) {
      return res.status(404).json({ success: false, message: `Match ${id} not found.` });
    }

    // Enrich with ESPN summary (lineups, timeline, stats, venue, formation)
    const espnSum = await fetchEspnSummary(base.competition_id, base.date, homeNames, awayNames);
    const enriched = espnSum ? mapEspnToMatchDetail(espnSum, base) : {
      venue: base.venue,
      home_formation: null,
      away_formation: null,
      timeline: [],
      lineups: null,
      stats: [],
    };

    const payload = {
      ...base,
      ...enriched,
      source: espnSum ? `${base.source} + espn` : base.source,
    };

    const ttl = (!espnSum && base.isDone) ? 30 : (base.isLive ? 60 : base.isDone ? 3600 : 300);
    await cacheSet(key, payload, ttl);
    return res.json({ success: true, source: payload.source, data: payload, match: payload });
  } catch (err) {
    console.error('[live] getMatchDetail:', err.message);
    res.status(500).json({ success: false, error: 'Failed to fetch match detail' });
  }
}

// ── Controller: GET /api/live/competitions ───────────────────
export async function getCompetitions(req, res) {
  try {
    const key = 'live:competitions';
    const cached = await cacheGet(key);
    if (cached) return res.json({ success: true, competitions: cached });
    if (!FD_KEY) return res.status(503).json({ success: false, error: 'No API key' });

    const { status, data } = await fetchJson(FD_BASE + '/competitions', { 'X-Auth-Token': FD_KEY }, 6000);
    if (status !== 200) return res.status(status).json({ success: false });

    const comps = (data.competitions || [])
      .filter(c => FD_COMPS.includes(c.code))
      .map(c => ({ id: c.id, code: c.code, name: c.name, emblem: c.emblem, currentSeason: c.currentSeason }));

    await cacheSet(key, comps, 21600);
    return res.json({ success: true, competitions: comps });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
