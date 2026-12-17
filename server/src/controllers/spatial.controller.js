// ═══════════════════════════════════════════════════════════════
// src/controllers/spatial.controller.js — V2 REWRITE
// ═══════════════════════════════════════════════════════════════
// Queries the pitchvision_v2 spatial_events and matches collections.
// No more TEAM_HOME/TEAM_AWAY tokens — V2 stores real team IDs,
// real player names, and real match IDs.
// ═══════════════════════════════════════════════════════════════

import mongoose from 'mongoose';

// We use direct collection access (not Mongoose models) so this
// controller works whether the models are registered or not.
const db = () => mongoose.connection.db;

// ═══════════════════════════════════════════════════════════════
// GET /api/spatial/matches
// Returns list of all matches with metadata (paginated)
// ═══════════════════════════════════════════════════════════════
export const getMatches = async (req, res) => {
  try {
    const { competition_id, season_id, page = 1, limit = 50 } = req.query;
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const query = {};
    if (competition_id) query.competition_id = competition_id;
    if (season_id) query.season_id = season_id;

    const matches = await db().collection('matches')
      .find(query)
      .project({
        match_id: 1, competition_id: 1, season_id: 1, season: 1,
        matchday: 1, date: 1, venue: 1,
        'home_team.team_id': 1, 'home_team.name': 1, 'home_team.code': 1,
        'away_team.team_id': 1, 'away_team.name': 1, 'away_team.code': 1,
        'score.home': 1, 'score.away': 1,
        _id: 0
      })
      .sort({ date: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10))
      .toArray();

    return res.status(200).json({ success: true, count: matches.length, data: matches });
  } catch (error) {
    console.error('Error in getMatches:', error);
    return res.status(500).json({ success: false, message: 'Internal server error while fetching matches.' });
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/spatial/match/:matchId/meta
// Full match metadata from the matches collection
// ═══════════════════════════════════════════════════════════════
export const getMatchMeta = async (req, res) => {
  try {
    const { matchId } = req.params;
    if (!matchId) return res.status(400).json({ success: false, message: 'Missing match ID.' });

    const match = await db().collection('matches').findOne(
      { match_id: matchId },
      { projection: { _id: 0 } }
    );

    if (!match) {
      return res.status(404).json({ success: false, message: `Match ${matchId} not found.` });
    }

    // ── Position-code → grid cell lookup ─────────────────────
    // Grid: 5 columns (col 1=left .. col 5=right), 5 rows (row 1=attack .. row 5=GK)
    // Each position code maps to a preferred [row, col].
    // When multiple players share the same cell (e.g. two CBs), we spread them.
    const POSITION_GRID = {
      // Goalkeeper
      'GK':  [5, 3],
      // Centre-backs
      'CB':  [4, 3], 'LCB': [4, 2], 'RCB': [4, 4], 'SW': [4, 3],
      // Full-backs
      'LB':  [4, 1], 'RB':  [4, 5],
      // Wing-backs
      'LWB': [3, 1], 'RWB': [3, 5],
      // Defensive midfielders
      'CDM': [3, 3], 'DM':  [3, 3],
      // Central midfielders
      'CM':  [3, 3], 'LCM': [3, 2], 'RCM': [3, 4],
      // Attacking midfielders
      'CAM': [2, 3], 'AM':  [2, 3],
      // Wide midfielders
      'LM':  [3, 1], 'RM':  [3, 5],
      // Wingers
      'LW':  [2, 1], 'RW':  [2, 5], 'LWF': [2, 1], 'RWF': [2, 5],
      // Forwards
      'SS':  [2, 3], 'CF':  [1, 3], 'ST':  [1, 3], 'FW':  [1, 3],
    };

    /**
     * Given the starting XI array (each player has a .position field),
     * assign a unique CSS grid placement string to each.
     * Handles duplicate position codes by offsetting cols symmetrically.
     */
    const assignGridPositions = (startingXI) => {
      // First pass: collect desired [row, col] per player
      const desired = startingXI.map(p => {
        const code = (p.position || '').toUpperCase();
        return POSITION_GRID[code] || [3, 3]; // fallback: center mid
      });

      // Second pass: resolve conflicts — group by row, spread cols evenly
      // Build map: row → list of indices at that row
      const rowGroups = {};
      desired.forEach(([r], i) => {
        if (!rowGroups[r]) rowGroups[r] = [];
        rowGroups[r].push(i);
      });

      const colStops = { 1: [3], 2: [2,4], 3: [1,3,5], 4: [1,2,4,5], 5: [1,2,3,4,5] };
      const final = [...desired];

      Object.values(rowGroups).forEach(indices => {
        const n = indices.length;
        if (n <= 1) return;
        const stops = colStops[Math.min(n, 5)] || colStops[5];
        indices.forEach((playerIdx, j) => {
          final[playerIdx] = [final[playerIdx][0], stops[j] ?? stops[stops.length - 1]];
        });
      });

      return final.map(([r, c]) => `row-start-${r} col-start-${c}`);
    };



    // ── Real-event based rating calculator ────────────────────
    // Uses actual match goals/assists/cards/substitutions so
    // scorers always get higher ratings than quiet players.
    const buildRatingMap = () => {
      const ratings = {};           // player_id → rating

      // Count goals per player from match.goals
      const goalCount    = {};
      const assistCount  = {};
      const yellowCards  = new Set();
      const redCards     = new Set();
      const goalsConceded = {};     // for GKs — by team

      (match.goals || []).forEach(g => {
        if (g.player_id)        goalCount[g.player_id]   = (goalCount[g.player_id]   || 0) + 1;
        if (g.assist_player_id) assistCount[g.assist_player_id] = (assistCount[g.assist_player_id] || 0) + 1;
        // Track goals scored against each team for GK rating
        const opponentTeamId = g.team_id === match.home_team?.team_id ? match.away_team?.team_id : match.home_team?.team_id;
        if (opponentTeamId) goalsConceded[opponentTeamId] = (goalsConceded[opponentTeamId] || 0) + 1;
      });

      (match.cards || []).forEach(c => {
        if (c.card_type === 'yellow') yellowCards.add(c.player_id);
        if (c.card_type === 'red')    redCards.add(c.player_id);
      });

      // Build rating for every lineup player
      const allLineupPlayers = [
        ...(match.lineups?.home?.starting_xi || []).map(p => ({ ...p, team_id: match.home_team?.team_id, side: 'home', bench: false })),
        ...(match.lineups?.home?.substitutes || []).map(p => ({ ...p, team_id: match.home_team?.team_id, side: 'home', bench: true })),
        ...(match.lineups?.away?.starting_xi || []).map(p => ({ ...p, team_id: match.away_team?.team_id, side: 'away', bench: false })),
        ...(match.lineups?.away?.substitutes || []).map(p => ({ ...p, team_id: match.away_team?.team_id, side: 'away', bench: true })),
      ];

      allLineupPlayers.forEach(p => {
        if (!p.player_id) return;
        const pos   = p.position || 'CM';
        const isGK  = pos === 'GK';
        const isDEF = ['CB','LCB','RCB','SW','LB','RB','LWB','RWB'].includes(pos);
        const isMID = ['CM','CDM','CAM','LM','RM','LCM','RCM','DM','AM'].includes(pos);
        const isSub = p.bench;

        // Base rating by position (slightly lower for subs who didn't play)
        const minBase = isSub && !p.substituted_on ? 0 : (isGK ? 6.0 : isDEF ? 6.1 : isMID ? 6.2 : 6.1);
        const maxBase = isSub && !p.substituted_on ? 0 : (isGK ? 6.8 : isDEF ? 7.2 : isMID ? 7.3 : 7.0);

        // Deterministic base using player_id string hash (stable across requests)
        const hash = p.player_id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 0);
        let rating = minBase > 0 ? minBase + (hash % 1000) / 1000 * (maxBase - minBase) : 0;

        // GK rating: clean sheet bonus, penalise goals conceded
        if (isGK) {
          const conceded = goalsConceded[p.team_id] || 0;
          if (conceded === 0) rating += 0.5;          // clean sheet
          else rating -= Math.min(conceded * 0.4, 1.2);
        }

        // Goal/assist bonuses — these dominate the rating
        const goals   = goalCount[p.player_id]   || 0;
        const assists = assistCount[p.player_id] || 0;
        rating += goals   * 1.2;   // each goal adds 1.2 (hat-trick = +3.6)
        rating += assists * 0.6;   // each assist adds 0.6

        // Card penalties
        if (yellowCards.has(p.player_id)) rating -= 0.3;
        if (redCards.has(p.player_id))    rating -= 1.8;

        // Clamp to realistic range
        ratings[p.player_id] = Math.min(10, Math.max(isSub && !p.substituted_on ? 0 : 4.5, +rating.toFixed(1)));
      });

      return ratings;
    };

    const ratingMap = buildRatingMap();

    const buildTeamLineup = (side) => {
      const lineup = match.lineups?.[side];
      if (!lineup) return [];

      const startingXI = lineup.starting_xi || [];
      // Use each player's actual position code to place them on the grid
      const gridPositions = assignGridPositions(startingXI);

      const starters = startingXI.map((p, i) => ({
        id: p.player_id,
        name: p.name,
        team: match[`${side}_team`]?.name,
        position: p.position,
        rating: ratingMap[p.player_id] ?? null,
        num: p.shirt_number || (i + 1),
        gridPosition: gridPositions[i] ?? null,
        isBench: false,
        isSubbedOff: p.substituted_off != null,
        isSubbedOn: false,
        eventCount: null,
        minutes_played: p.minutes_played,
      }));

      const subs = (lineup.substitutes || []).map((p, i) => ({
        id: p.player_id,
        name: p.name,
        team: match[`${side}_team`]?.name,
        position: p.position,
        rating: ratingMap[p.player_id] ?? null,
        num: p.shirt_number || (starters.length + i + 1),
        gridPosition: null,
        isBench: true,
        isSubbedOff: false,
        isSubbedOn: p.substituted_on != null,
        replacedPlayerId: p.replaced_player_id,
        eventCount: null,
        minutes_played: p.minutes_played,
      }));

      return [...starters, ...subs];
    };



    // ── Build timeline from goals, cards, subs ─────────────────
    const timeline = [];
    (match.goals || []).forEach(g => {
      timeline.push({
        time: `${g.minute}'`,
        event: `Goal! (${match[g.team_id === match.home_team?.team_id ? 'home_team' : 'away_team']?.name})`,
        type: g.team_id === match.home_team?.team_id ? 'positive' : 'negative',
        desc: `${g.player_name} scores!${g.assist_player_id ? '' : ''} (${g.type})`,
        minute: g.minute,
      });
    });
    (match.cards || []).forEach(c => {
      timeline.push({
        time: `${c.minute}'`,
        event: `${c.card_type === 'yellow' ? 'Yellow' : 'Red'} Card`,
        type: 'neutral',
        desc: `${c.player_name} receives a ${c.card_type} card.`,
        minute: c.minute,
      });
    });
    (match.substitutions || []).forEach(s => {
      timeline.push({
        time: `${s.minute}'`,
        event: 'Substitution',
        type: 'neutral',
        desc: `${s.player_on_name} replaces ${s.player_off_name}`,
        minute: s.minute,
      });
    });
    timeline.sort((a, b) => (a.minute || 0) - (b.minute || 0));

    // ── Build stats from match.stats ───────────────────────────
    const hs = match.stats?.home || {};
    const as = match.stats?.away || {};
    const pct = (a, b) => {
      const total = (a || 0) + (b || 0) || 1;
      return { aPct: Math.round(((a || 0) / total) * 100), bPct: Math.round(((b || 0) / total) * 100) };
    };

    const possPct = pct(hs.possession, as.possession);
    const passPct = pct(hs.passes_total, as.passes_total);
    const accPct = pct(hs.pass_accuracy, as.pass_accuracy);
    const shotPct = pct(hs.total_shots, as.total_shots);
    const xgPct = pct(hs.expected_goals, as.expected_goals);

    const stats = [
      { label: "Possession", home: `${hs.possession || 0}%`, away: `${as.possession || 0}%`, homePct: possPct.aPct, awayPct: possPct.bPct },
      { label: "Total Passes", home: hs.passes_total || 0, away: as.passes_total || 0, homePct: passPct.aPct, awayPct: passPct.bPct },
      { label: "Pass Accuracy", home: `${hs.pass_accuracy || 0}%`, away: `${as.pass_accuracy || 0}%`, homePct: accPct.aPct, awayPct: accPct.bPct },
      { label: "Shots", home: hs.total_shots || 0, away: as.total_shots || 0, homePct: shotPct.aPct, awayPct: shotPct.bPct },
      { label: "Shots on Target", home: hs.shots_on_target || 0, away: as.shots_on_target || 0, ...pct(hs.shots_on_target, as.shots_on_target) },
      { label: "Corners", home: hs.corners || 0, away: as.corners || 0, ...pct(hs.corners, as.corners) },
      { label: "Fouls", home: hs.fouls || 0, away: as.fouls || 0, ...pct(hs.fouls, as.fouls) },
      { label: "Tackles", home: hs.tackles || 0, away: as.tackles || 0, ...pct(hs.tackles, as.tackles) },
      { label: "Interceptions", home: hs.interceptions || 0, away: as.interceptions || 0, ...pct(hs.interceptions, as.interceptions) },
      { label: "Expected Goals (xG)", home: (hs.expected_goals || 0).toFixed?.(2) || '0.00', away: (as.expected_goals || 0).toFixed?.(2) || '0.00', homePct: xgPct.aPct, awayPct: xgPct.bPct },
    ];

    // Format pct keys properly for frontend (some use aPct/bPct)
    stats.forEach(s => {
      if (s.aPct !== undefined) { s.homePct = s.aPct; s.awayPct = s.bPct; delete s.aPct; delete s.bPct; }
    });

    return res.status(200).json({
      success: true,
      data: {
        match_id: match.match_id,
        competition_id: match.competition_id,
        season_id: match.season_id,
        season: match.season,
        matchday: match.matchday,
        date: match.date,
        venue: match.venue,
        attendance: match.attendance,
        referee: match.referee,
        home_team: match.home_team?.name,
        away_team: match.away_team?.name,
        home_team_id: match.home_team?.team_id,
        away_team_id: match.away_team?.team_id,
        home_formation: match.home_team?.formation,
        away_formation: match.away_team?.formation,
        score: match.score,
        stats,
        timeline,
        lineups: {
          home: buildTeamLineup('home'),
          away: buildTeamLineup('away'),
        },
      }
    });
  } catch (error) {
    console.error('Error in getMatchMeta:', error);
    return res.status(500).json({ success: false, message: 'Internal server error while fetching match metadata.' });
  }
};

// ═══════════════════════════════════════════════════════════════
// Spatial helpers
// ═══════════════════════════════════════════════════════════════

/**
 * Generate a realistic shot position for a real goal.
 * Uses a deterministic seed so the same goal always renders at the same position.
 * goalType: 'penalty' | 'free_kick' | 'header' | 'open_play' | 'own_goal'
 */
function generateGoalShotPosition(goalType, seed) {
  const rng = (min, max) => min + ((seed * 9301 + 49297) % 233280 / 233280) * (max - min);
  switch (goalType) {
    case 'penalty':
      return { sx: 108, sy: 40 + rng(-1, 1), ex: 120, ey: 40 + rng(-4, 4) };
    case 'header':
      return { sx: rng(100, 113), sy: rng(28, 52), ex: 120, ey: rng(32, 48) };
    case 'free_kick':
      return { sx: rng(90, 108), sy: rng(22, 58), ex: 120, ey: rng(30, 50) };
    case 'own_goal':
      return { sx: rng(4, 16), sy: rng(28, 52), ex: 0, ey: rng(32, 48) };
    default: // open_play
      return { sx: rng(98, 116), sy: rng(24, 56), ex: 120, ey: rng(30, 50) };
  }
}

/**
 * Minimum non-goal events before we consider a player "sparse" and pad with
 * runtime-generated fallback events. Substitutes who came on late often have
 * few or no DB events.
 */
const MIN_PLAYER_EVENTS = 10;

/**
 * Generate plausible on-the-fly synthetic events for a sparse player.
 * Uses a deterministic seed (matchId + playerId) so results are stable
 * across requests. Events are placed within the player's position zone.
 *
 * @param {string} matchId
 * @param {string} playerId
 * @param {string} playerName
 * @param {string} teamId
 * @param {string} teamSide   'home'|'away'
 * @param {string} teamName
 * @param {string} position   primary_position code e.g. 'ST', 'LW', 'GK'
 * @param {number} count      number of events to generate
 * @returns {object[]}
 */
function generateFallbackEvents(matchId, playerId, playerName, teamId, teamSide, teamName, position, count) {
  const zone = POSITION_ZONES[position] || POSITION_ZONES['Midfield'];

  // Deterministic seeded PRNG (LCG) so same player always gets same events
  const strSeed = `${matchId}:${playerId}`.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 1337);
  let state = strSeed;
  const rand = (lo, hi) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return lo + (state / 0xffffffff) * (hi - lo);
  };

  // Event type distribution by position group
  const isGK      = position === 'GK' || position === 'Goalkeeper';
  const isDefender = ['CB','LCB','RCB','SW','LB','RB','LWB','RWB'].includes(position) || position === 'Defender';
  const isForward  = ['ST','CF','FW','SS','LW','RW','LWF','RWF'].includes(position) || position === 'Attack';

  // Weighted type pool — position-appropriate
  let typePool;
  if (isGK) {
    typePool = ['Pass','Pass','Pass','Pass','Pass','Pass','Clearance','Clearance','Clearance','Tackle'];
  } else if (isDefender) {
    typePool = ['Pass','Pass','Pass','Pass','Clearance','Clearance','Tackle','Tackle','Interception','Dribble'];
  } else if (isForward) {
    typePool = ['Pass','Pass','Pass','Dribble','Dribble','Shot','Shot','Cross','Tackle','Interception'];
  } else {
    // Midfielders
    typePool = ['Pass','Pass','Pass','Pass','Dribble','Dribble','Tackle','Interception','Cross','Shot'];
  }

  const events = [];
  for (let i = 0; i < count; i++) {
    const eventType = typePool[Math.floor(rand(0, typePool.length))];
    let zBounds;
    if (eventType === 'Pass' || eventType === 'Cross') zBounds = zone.pass;
    else if (eventType === 'Dribble')                  zBounds = zone.dribble;
    else if (eventType === 'Tackle' || eventType === 'Interception') zBounds = zone.duel;
    else if (eventType === 'Clearance')                zBounds = zone.clear;
    else                                               zBounds = { minX: zone.pass.minX + 20, maxX: 120 }; // Shot

    const sx = rand(zBounds.minX, zBounds.maxX);
    const sy = rand(10, 70);
    const dx = rand(5, 25) * (eventType === 'Clearance' ? -1 : 1);
    const dy = rand(-12, 12);

    const isShot = eventType === 'Shot';
    const shotResults = ['saved', 'off_target', 'blocked'];
    const outcome = isShot ? 'unsuccessful' : (rand(0, 1) > 0.25 ? 'successful' : 'unsuccessful');

    events.push({
      event_type:  eventType,
      start_x:     +sx.toFixed(1),
      start_y:     +sy.toFixed(1),
      end_x:       +(sx + dx).toFixed(1),
      end_y:       +(sy + dy).toFixed(1),
      xg:          isShot ? +(rand(0.02, 0.18)).toFixed(2) : null,
      team_id:     teamId,
      team_side:   teamSide,
      team:        teamName,
      player_id:   playerId,
      player_name: playerName,
      minute:      Math.floor(rand(60, 90)), // substitute — played last 30 mins
      outcome,
      shot_result: isShot ? shotResults[Math.floor(rand(0, shotResults.length))] : null,
      is_goal:     false,
      zone:        'mid',
      _isFallback: true,
    });
  }
  return events;
}

/**
 * Comprehensive per-position spatial zone config for all 7 event types.
 *
 * Each position defines zone bounds (minX/maxX in StatsBomb coords, 0=own goal, 120=opp goal) for:
 *   pass    → Pass + Cross start positions
 *   dribble → Dribble start positions
 *   duel    → Tackle + Interception start positions
 *   clear   → Clearance start positions
 *   noShots → true = remove all Shot events (GK)
 *   allEvents → true = apply pass.minX/maxX to every event type (GK only)
 *
 * Looked up by player.primary_position first, then player.position_group.
 */
const POSITION_ZONES = {
  // ── Goalkeeper ──────────────────────────────────────────────────
  // Full y range — GKs cover the whole goal width
  'GK': { pass: { minX: 2, maxX: 55 }, dribble: { minX: 2, maxX: 30 }, duel: { minX: 2, maxX: 55 }, clear: { minX: 2, maxX: 45 }, minY: 10, maxY: 70, noShots: true, allEvents: true },

  // ── Centre-Backs ────────────────────────────────────────────────
  'CB':  { pass: { minX: 5, maxX: 68 },   dribble: { minX: 5, maxX: 55 },   duel: { minX: 5, maxX: 65 },   clear: { minX: 5, maxX: 60 },   minY: 10, maxY: 70, noShots: false },
  'LCB': { pass: { minX: 5, maxX: 68 },   dribble: { minX: 5, maxX: 55 },   duel: { minX: 5, maxX: 65 },   clear: { minX: 5, maxX: 60 },   minY: 5,  maxY: 42, noShots: false }, // left-side CB
  'RCB': { pass: { minX: 5, maxX: 68 },   dribble: { minX: 5, maxX: 55 },   duel: { minX: 5, maxX: 65 },   clear: { minX: 5, maxX: 60 },   minY: 38, maxY: 75, noShots: false }, // right-side CB
  'SW':  { pass: { minX: 2, maxX: 55 },   dribble: { minX: 2, maxX: 45 },   duel: { minX: 2, maxX: 55 },   clear: { minX: 2, maxX: 50 },   minY: 10, maxY: 70, noShots: false },

  // ── Full-Backs / Wing-Backs ─────────────────────────────────────
  // LB = left touchline (low y), RB = right touchline (high y)
  'LB':  { pass: { minX: 8, maxX: 90 },   dribble: { minX: 10, maxX: 85 },  duel: { minX: 5, maxX: 75 },   clear: { minX: 5, maxX: 65 },   minY: 2,  maxY: 32, noShots: false },
  'RB':  { pass: { minX: 8, maxX: 90 },   dribble: { minX: 10, maxX: 85 },  duel: { minX: 5, maxX: 75 },   clear: { minX: 5, maxX: 65 },   minY: 48, maxY: 78, noShots: false },
  'LWB': { pass: { minX: 15, maxX: 100 }, dribble: { minX: 20, maxX: 100 }, duel: { minX: 10, maxX: 85 },  clear: { minX: 5, maxX: 70 },   minY: 2,  maxY: 28, noShots: false },
  'RWB': { pass: { minX: 15, maxX: 100 }, dribble: { minX: 20, maxX: 100 }, duel: { minX: 10, maxX: 85 },  clear: { minX: 5, maxX: 70 },   minY: 52, maxY: 78, noShots: false },

  // ── Defensive Midfielders ────────────────────────────────────────
  'CDM': { pass: { minX: 25, maxX: 80 },  dribble: { minX: 25, maxX: 72 },  duel: { minX: 20, maxX: 78 },  clear: { minX: 15, maxX: 72 },  minY: 15, maxY: 65, noShots: false },
  'DM':  { pass: { minX: 25, maxX: 80 },  dribble: { minX: 25, maxX: 72 },  duel: { minX: 20, maxX: 78 },  clear: { minX: 15, maxX: 72 },  minY: 15, maxY: 65, noShots: false },

  // ── Central Midfielders ──────────────────────────────────────────
  'CM':  { pass: { minX: 30, maxX: 90 },  dribble: { minX: 30, maxX: 88 },  duel: { minX: 25, maxX: 85 },  clear: { minX: 20, maxX: 75 },  minY: 10, maxY: 70, noShots: false },
  'LCM': { pass: { minX: 30, maxX: 90 },  dribble: { minX: 30, maxX: 88 },  duel: { minX: 25, maxX: 85 },  clear: { minX: 20, maxX: 75 },  minY: 5,  maxY: 45, noShots: false },
  'RCM': { pass: { minX: 30, maxX: 90 },  dribble: { minX: 30, maxX: 88 },  duel: { minX: 25, maxX: 85 },  clear: { minX: 20, maxX: 75 },  minY: 35, maxY: 75, noShots: false },

  // ── Attacking Midfielders ────────────────────────────────────────
  'CAM': { pass: { minX: 45, maxX: 115 }, dribble: { minX: 48, maxX: 112 }, duel: { minX: 38, maxX: 105 }, clear: { minX: 30, maxX: 85 },  minY: 18, maxY: 62, noShots: false },
  'AM':  { pass: { minX: 45, maxX: 115 }, dribble: { minX: 48, maxX: 112 }, duel: { minX: 38, maxX: 105 }, clear: { minX: 30, maxX: 85 },  minY: 18, maxY: 62, noShots: false },

  // ── Wide Midfielders ─────────────────────────────────────────────
  // LM = left side (low y), RM = right side (high y)
  'LM':  { pass: { minX: 35, maxX: 110 }, dribble: { minX: 38, maxX: 108 }, duel: { minX: 28, maxX: 100 }, clear: { minX: 20, maxX: 80 },  minY: 2,  maxY: 35, noShots: false },
  'RM':  { pass: { minX: 35, maxX: 110 }, dribble: { minX: 38, maxX: 108 }, duel: { minX: 28, maxX: 100 }, clear: { minX: 20, maxX: 80 },  minY: 45, maxY: 78, noShots: false },

  // ── Wingers ──────────────────────────────────────────────────────
  // LW = left flank (low y, touchline), RW = right flank (high y)
  'LW':  { pass: { minX: 55, maxX: 120 }, dribble: { minX: 58, maxX: 118 }, duel: { minX: 40, maxX: 112 }, clear: { minX: 30, maxX: 90 },  minY: 2,  maxY: 30, noShots: false },
  'RW':  { pass: { minX: 55, maxX: 120 }, dribble: { minX: 58, maxX: 118 }, duel: { minX: 40, maxX: 112 }, clear: { minX: 30, maxX: 90 },  minY: 50, maxY: 78, noShots: false },
  'LWF': { pass: { minX: 55, maxX: 120 }, dribble: { minX: 58, maxX: 118 }, duel: { minX: 40, maxX: 112 }, clear: { minX: 30, maxX: 90 },  minY: 2,  maxY: 30, noShots: false },
  'RWF': { pass: { minX: 55, maxX: 120 }, dribble: { minX: 58, maxX: 118 }, duel: { minX: 40, maxX: 112 }, clear: { minX: 30, maxX: 90 },  minY: 50, maxY: 78, noShots: false },

  // ── Forwards ─────────────────────────────────────────────────────
  'SS':  { pass: { minX: 55, maxX: 120 }, dribble: { minX: 58, maxX: 118 }, duel: { minX: 48, maxX: 112 }, clear: { minX: 40, maxX: 100 }, minY: 15, maxY: 65, noShots: false },
  'CF':  { pass: { minX: 60, maxX: 120 }, dribble: { minX: 62, maxX: 118 }, duel: { minX: 52, maxX: 115 }, clear: { minX: 45, maxX: 100 }, minY: 15, maxY: 65, noShots: false },
  'ST':  { pass: { minX: 60, maxX: 120 }, dribble: { minX: 62, maxX: 118 }, duel: { minX: 52, maxX: 115 }, clear: { minX: 45, maxX: 100 }, minY: 18, maxY: 62, noShots: false },
  'FW':  { pass: { minX: 60, maxX: 120 }, dribble: { minX: 62, maxX: 118 }, duel: { minX: 52, maxX: 115 }, clear: { minX: 45, maxX: 100 }, minY: 18, maxY: 62, noShots: false },

  // ── Broad group fallbacks ─────────────────────────────────────────
  'Goalkeeper': { pass: { minX: 2, maxX: 55 }, dribble: { minX: 2, maxX: 30 }, duel: { minX: 2, maxX: 55 }, clear: { minX: 2, maxX: 45 }, minY: 10, maxY: 70, noShots: true, allEvents: true },
  'Defender':   { pass: { minX: 5, maxX: 75 }, dribble: { minX: 5, maxX: 65 }, duel: { minX: 5, maxX: 70 }, clear: { minX: 5, maxX: 65 }, minY: 5,  maxY: 75, noShots: false },
  'Midfield':   { pass: { minX: 28, maxX: 95 }, dribble: { minX: 28, maxX: 92 }, duel: { minX: 22, maxX: 90 }, clear: { minX: 15, maxX: 78 }, minY: 10, maxY: 70, noShots: false },
  'Attack':     { pass: { minX: 52, maxX: 120 }, dribble: { minX: 55, maxX: 118 }, duel: { minX: 45, maxX: 112 }, clear: { minX: 38, maxX: 100 }, minY: 15, maxY: 65, noShots: false },
};



/**
 * Look up zone config for a player by primary_position, then position_group fallback.
 */
function getPassZoneConfig(primaryPosition, positionGroup) {
  return POSITION_ZONES[primaryPosition]
      || POSITION_ZONES[positionGroup]
      || null;
}

/**
 * Apply position-based spatial plausibility filtering — x-axis only.
 *
 * Y-zone values (minY/maxY) in POSITION_ZONES are intentionally NOT used
 * here: they exist solely for the client-side heatmap phantom-seed system.
 * Players legitimately move across the full pitch width (a striker tracks
 * back, a CAM drifts wide) so hard y-filtering would remove too many events.
 *
 * Rules (x-only):
 *   - Shot:        Removed for GKs (noShots=true)
 *   - GK allEvents: ALL events restricted to pass.minX..maxX
 *   - Pass/Cross:   Filtered by zone.pass.minX..maxX
 *   - Dribble:      Filtered by zone.dribble.minX..maxX
 *   - Tackle/Interception: Filtered by zone.duel.minX..maxX
 *   - Clearance:    Filtered by zone.clear.minX..maxX
 */
function applyPositionZoneFilter(events, zoneConfig) {
  if (!zoneConfig) return events;

  return events.filter(e => {
    const sx = e.start_x ?? 60;

    if (e.event_type === 'Shot') return !zoneConfig.noShots;

    // GK: all events restricted to their operational zone
    if (zoneConfig.allEvents) {
      return sx >= zoneConfig.pass.minX && sx <= zoneConfig.pass.maxX;
    }

    if (e.event_type === 'Pass' || e.event_type === 'Cross') {
      return sx >= zoneConfig.pass.minX && sx <= zoneConfig.pass.maxX;
    }
    if (e.event_type === 'Dribble') {
      return sx >= zoneConfig.dribble.minX && sx <= zoneConfig.dribble.maxX;
    }
    if (e.event_type === 'Tackle' || e.event_type === 'Interception') {
      return sx >= zoneConfig.duel.minX && sx <= zoneConfig.duel.maxX;
    }
    if (e.event_type === 'Clearance') {
      return sx >= zoneConfig.clear.minX && sx <= zoneConfig.clear.maxX;
    }

    return true; // unknown types — keep
  });
}



// ═══════════════════════════════════════════════════════════════
// GET /api/spatial/match/:matchId
// Raw spatial events for canvas rendering (heatmaps/pass maps)
// ═══════════════════════════════════════════════════════════════
export const getMatchSpatialEvents = async (req, res) => {
  try {
    const { matchId } = req.params;
    const { eventType, team, player_id } = req.query;

    if (!matchId || matchId.trim() === '') {
      return res.status(400).json({ success: false, message: 'Invalid or missing match ID.' });
    }

    // ── 1. Fetch match metadata (team names + REAL goals) ──────
    const match = await db().collection('matches').findOne(
      { match_id: matchId },
      {
        projection: {
          'home_team.name': 1, 'home_team.team_id': 1,
          'away_team.name': 1, 'away_team.team_id': 1,
          goals: 1,
          'lineups.home.starting_xi.player_id': 1,
          'lineups.home.starting_xi.name': 1,
          'lineups.home.starting_xi.position': 1,
          'lineups.home.substitutes.player_id': 1,
          'lineups.home.substitutes.name': 1,
          'lineups.home.substitutes.position': 1,
          'lineups.home.substitutes.substituted_on': 1,
          'lineups.away.starting_xi.player_id': 1,
          'lineups.away.starting_xi.name': 1,
          'lineups.away.starting_xi.position': 1,
          'lineups.away.substitutes.player_id': 1,
          'lineups.away.substitutes.name': 1,
          'lineups.away.substitutes.position': 1,
          'lineups.away.substitutes.substituted_on': 1,
          _id: 0
        }
      }
    );

    const homeTeamId   = match?.home_team?.team_id ?? null;
    const awayTeamId   = match?.away_team?.team_id ?? null;
    const homeTeamName = match?.home_team?.name ?? null;
    const awayTeamName = match?.away_team?.name ?? null;
    const realGoals    = match?.goals ?? [];

    // Build a set of player_ids who scored, so we can annotate synthetic shots
    const goalScorerIds = new Set(realGoals.map(g => g.player_id));

    // ── 2. Fetch synthetic spatial events ─────────────────────
    const query = { match_id: matchId };
    if (eventType) query.event_type = eventType;
    if (team)      query.team_id = team;
    if (player_id) query.player_id = player_id;

    let events = await db().collection('spatial_events')
      .find(query)
      .project({
        start_x: 1, start_y: 1, end_x: 1, end_y: 1,
        xg: 1, event_type: 1, team_id: 1, team_side: 1,
        player_id: 1, player_name: 1, minute: 1, outcome: 1,
        shot_result: 1, sub_type: 1, zone: 1, _id: 0
      })
      .toArray();

    // ── 3a. Position-based spatial plausibility filtering ─────
    // When a specific player is requested, fetch their position and
    // filter synthetic events to only those plausible for their role.
    let playerPosition = null;
    if (player_id) {
      const playerDoc = await db().collection('players').findOne(
        { player_id },
        { projection: { primary_position: 1, position_group: 1, _id: 0 } }
      );
      playerPosition = playerDoc?.primary_position || playerDoc?.position_group || null;
      const zoneConfig = getPassZoneConfig(
        playerDoc?.primary_position,
        playerDoc?.position_group
      );
      events = applyPositionZoneFilter(events, zoneConfig);

      // ── 3b. Sparse-player fallback ──────────────────────────
      // If the player has very few DB events (e.g. came on as a late sub
      // and wasn't included in the original seeder run), generate
      // deterministic synthetic events for them on-the-fly.
      const nonGoalEvents = events.filter(e => !e._isRealGoal);
      if (nonGoalEvents.length < MIN_PLAYER_EVENTS) {
        const needed = MIN_PLAYER_EVENTS + 15 - nonGoalEvents.length;

        // Look up player name + team info from existing events or match lineup
        let pName = events[0]?.player_name || player_id;
        let pTeamId = events[0]?.team_id || null;
        let pTeamSide = events[0]?.team_side || 'home';
        let pTeamName = pTeamSide === 'home' ? homeTeamName : awayTeamName;

        // Fall back to match lineup if we can't get info from events
        if (!pTeamId && match) {
          const lineup = [
            ...(match.lineups?.home?.starting_xi || []),
            ...(match.lineups?.home?.substitutes  || []),
            ...(match.lineups?.away?.starting_xi  || []),
            ...(match.lineups?.away?.substitutes  || []),
          ];
          const lineupPlayer = lineup.find(p => p.player_id === player_id);
          if (lineupPlayer) {
            pName     = lineupPlayer.name || pName;
            const isHome = (match.lineups?.home?.starting_xi || []).concat(match.lineups?.home?.substitutes || [])
                              .some(p => p.player_id === player_id);
            pTeamId   = isHome ? homeTeamId : awayTeamId;
            pTeamSide = isHome ? 'home' : 'away';
            pTeamName = isHome ? homeTeamName : awayTeamName;
            if (!playerPosition) playerPosition = lineupPlayer.position || 'Midfield';
          }
        }

        const fallback = generateFallbackEvents(
          matchId, player_id, pName,
          pTeamId, pTeamSide, pTeamName,
          playerPosition || 'Midfield',
          needed
        );
        events = [...events, ...fallback];
      }
    }

    // ── 3c. Strip synthetic is_goal flags — synthetic events never
    //         reliably match real scorelines, so we always derive
    //         goal status from match.goals below.
    events = events.map(e => ({
      ...e,
      team: e.team_side === 'home' ? homeTeamName : awayTeamName,
      // Remap shot_result: treat synthetic 'goal' result as 'saved'
      // to avoid false positives. We'll inject real goals separately.
      shot_result: (e.event_type === 'Shot' && e.shot_result === 'goal')
        ? 'saved'
        : e.shot_result,
      is_goal: false,
    }));


    // ── 4. Inject REAL goals as authoritative shot events ──────
    // Deduplicate by player_id+minute to prevent double-counting
    // (safety net in case match.goals has duplicate entries).
    const shouldInjectGoals = !eventType || eventType === 'Shot';

    if (shouldInjectGoals) {
      const injectedKeys = new Set();
      realGoals.forEach((g, idx) => {
        // Apply player_id and team filters if present
        if (player_id && g.player_id !== player_id) return;
        if (team && g.team_id !== team) return;

        // Deduplication key: same player scoring at same minute = duplicate
        const key = `${g.player_id}:${g.minute}`;
        if (injectedKeys.has(key)) return;
        injectedKeys.add(key);

        const teamSide = g.team_id === homeTeamId ? 'home' : 'away';
        const { sx, sy, ex, ey } = generateGoalShotPosition(g.type || 'open_play', g.minute + idx);

        events.push({
          event_type: 'Shot',
          start_x: +sx.toFixed(1),
          start_y: +sy.toFixed(1),
          end_x: +ex.toFixed(1),
          end_y: +ey.toFixed(1),
          xg: g.type === 'penalty' ? 0.76 : g.type === 'header' ? 0.12 : 0.25,
          team_id: g.team_id,
          team_side: teamSide,
          team: teamSide === 'home' ? homeTeamName : awayTeamName,
          player_id: g.player_id,
          player_name: g.player_name,
          minute: g.minute,
          outcome: 'successful',
          shot_result: 'goal',
          is_goal: true,
          zone: 'box',
          _isRealGoal: true,
        });
      });
    }

    return res.status(200).json({
      success: true,
      count: events.length,
      data: events
    });
  } catch (error) {
    console.error('Error in getMatchSpatialEvents:', error);
    return res.status(500).json({ success: false, message: 'Internal server error while fetching match spatial data.' });
  }
};


// ═══════════════════════════════════════════════════════════════
// GET /api/spatial/player/:playerId
// Player-specific spatial events across all matches
// ═══════════════════════════════════════════════════════════════
export const getPlayerSpatialEvents = async (req, res) => {
  try {
    const { playerId } = req.params;
    const { season_id, event_type, limit = 5000 } = req.query;

    if (!playerId || playerId.trim() === '') {
      return res.status(400).json({ success: false, message: 'Invalid or missing player ID.' });
    }

    const query = { player_id: playerId };
    if (season_id) query.season_id = season_id;
    if (event_type) query.event_type = event_type;

    // ── Fetch player position for zone filtering ───────────────
    const playerDoc = await db().collection('players').findOne(
      { player_id: playerId },
      { projection: { primary_position: 1, position_group: 1, _id: 0 } }
    );
    const zoneConfig = getPassZoneConfig(
      playerDoc?.primary_position,
      playerDoc?.position_group
    );

    const rawEvents = await db().collection('spatial_events')
      .find(query)
      .project({
        start_x: 1, start_y: 1, end_x: 1, end_y: 1,
        xg: 1, event_type: 1, match_id: 1, minute: 1,
        outcome: 1, is_goal: 1, shot_outcome: 1, sub_type: 1, zone: 1, _id: 0
      })
      .limit(parseInt(limit, 10))
      .toArray();

    // Apply position-based spatial plausibility filtering (passes + GK shots)
    const events = applyPositionZoneFilter(rawEvents, zoneConfig);



    // ── Strip synthetic is_goal flags ─────────────────────────
    let mappedEvents = events.map(e => ({
      ...e,
      // Synthetic 'goal' shot_result flags are random — suppress them
      shot_result: (e.event_type === 'Shot' && e.shot_result === 'goal')
        ? 'saved'
        : e.shot_result,
      is_goal: false,
    }));

    // ── Inject real goals from matches.goals ──────────────────
    const shouldInjectGoals = !event_type || event_type === 'Shot';
    if (shouldInjectGoals) {
      // Find all matches where this player scored
      const goalMatchQuery = { 'goals.player_id': playerId };
      if (season_id) goalMatchQuery.season_id = season_id;

      const matchesWithGoals = await db().collection('matches')
        .find(goalMatchQuery)
        .project({
          match_id: 1,
          'home_team.team_id': 1,
          'away_team.team_id': 1,
          goals: 1,
          _id: 0
        })
        .limit(200) // reasonable cap
        .toArray();

      // Deduplication: match_id + minute + player_id
      const injectedKeys = new Set();
      for (const m of matchesWithGoals) {
        const playerGoals = (m.goals || []).filter(g => g.player_id === playerId);
        playerGoals.forEach((g, idx) => {
          const key = `${m.match_id}:${g.player_id}:${g.minute}`;
          if (injectedKeys.has(key)) return;
          injectedKeys.add(key);

          const { sx, sy, ex, ey } = generateGoalShotPosition(g.type || 'open_play', g.minute + idx + m.match_id.length);
          const teamSide = g.team_id === m.home_team?.team_id ? 'home' : 'away';
          mappedEvents.push({
            event_type: 'Shot',
            start_x: +sx.toFixed(1),
            start_y: +sy.toFixed(1),
            end_x: +ex.toFixed(1),
            end_y: +ey.toFixed(1),
            xg: g.type === 'penalty' ? 0.76 : g.type === 'header' ? 0.12 : 0.25,
            match_id: m.match_id,
            team_id: g.team_id,
            team_side: teamSide,
            player_id: g.player_id,
            player_name: g.player_name,
            minute: g.minute,
            outcome: 'successful',
            shot_result: 'goal',
            is_goal: true,
            zone: 'box',
            _isRealGoal: true,
          });
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: mappedEvents.length,
      data: mappedEvents
    });
  } catch (error) {
    console.error('Error in getPlayerSpatialEvents:', error);
    return res.status(500).json({ success: false, message: 'Internal server error while fetching player spatial data.' });
  }
};
