// ═══════════════════════════════════════════════════════════════
// src/controllers/football.controller.js — V2 REWRITE
// ═══════════════════════════════════════════════════════════════
// All endpoints now query the pitchvision_v2 MongoDB collections
// (competitions, seasons, teams, players, matches, player_match_stats).
// No more API-Football proxy, no more StatsBomb JSON files.
//
// ESPN INTEGRATION:
// For current-season squad data, falls back to ESPN's unofficial API
// which provides real headshots, jersey numbers, and live stats.
// ═══════════════════════════════════════════════════════════════

import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler.js';
import { getEspnTeams, getEspnRoster, LEAGUE_MAP } from '../utils/espn.service.js';

const db = () => mongoose.connection.db;

// ═══════════════════════════════════════════════════════════════
// GET /api/football/competitions
// All competitions from the V2 database
// ═══════════════════════════════════════════════════════════════
export const getCompetitions = async (req, res, next) => {
  try {
    const competitions = await db().collection('competitions')
      .find({})
      .project({ _id: 0 })
      .sort({ name: 1 })
      .toArray();

    res.status(200).json({
      success: true,
      data: competitions,
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    console.error('getCompetitions error:', err.message);
    next(new AppError('Failed to fetch competitions', 500));
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/matches/:comp_id/:season_id
// All matches for a competition + season
// ═══════════════════════════════════════════════════════════════
export const getMatchesByCompetition = async (req, res, next) => {
  try {
    const { comp_id, season_id } = req.params;
    
    const matches = await db().collection('matches')
      .find({ competition_id: comp_id, season_id: season_id })
      .project({
        match_id: 1, competition_id: 1, season_id: 1, season: 1,
        matchday: 1, stage: 1, group: 1, date: 1, venue: 1, attendance: 1,
        home_team: 1, away_team: 1, score: 1,
        _id: 0
      })
      .sort({ matchday: 1, date: 1 })
      .toArray();

    if (matches.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No matches found for competition ${comp_id} season ${season_id}`,
      });
    }

    res.status(200).json({
      success: true,
      data: matches,
      meta: { source: 'pitchvision_v2', count: matches.length },
    });
  } catch (err) {
    console.error('getMatchesByCompetition error:', err.message);
    next(new AppError('Failed to fetch matches', 500));
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/scorecard/:id
// Full match scorecard (lineups, goals, cards, subs, stats)
// ═══════════════════════════════════════════════════════════════
export const getScorecard = async (req, res, next) => {
  try {
    const matchId = req.params.id;

    const match = await db().collection('matches').findOne(
      { match_id: matchId },
      { projection: { _id: 0 } }
    );

    // Fallback: try by tm_game_id (numeric API-Football style ID)
    if (!match) {
      const numericId = parseInt(matchId, 10);
      if (!isNaN(numericId)) {
        const altMatch = await db().collection('matches').findOne(
          { tm_game_id: numericId },
          { projection: { _id: 0 } }
        );
        if (altMatch) {
          return res.status(200).json({
            success: true,
            data: { scorecard: altMatch, isLive: false },
            meta: { source: 'pitchvision_v2' },
          });
        }
      }
      throw new AppError(`Match ${matchId} not found.`, 404);
    }

    res.status(200).json({
      success: true,
      data: { scorecard: match, isLive: false },
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/scorecard/:id/events
// Match events timeline (goals, cards, substitutions)
// ═══════════════════════════════════════════════════════════════
export const getFixtureEvents = async (req, res, next) => {
  try {
    const matchId = req.params.id;

    const match = await db().collection('matches').findOne(
      { match_id: matchId },
      { projection: { goals: 1, cards: 1, substitutions: 1, _id: 0 } }
    );

    if (!match) throw new AppError(`Match ${matchId} not found.`, 404);

    // Merge all events into a single timeline
    const events = [];
    (match.goals || []).forEach(g => events.push({ ...g, type: 'goal', sort_minute: g.minute }));
    (match.cards || []).forEach(c => events.push({ ...c, type: 'card', sort_minute: c.minute }));
    (match.substitutions || []).forEach(s => events.push({ ...s, type: 'substitution', sort_minute: s.minute }));
    events.sort((a, b) => (a.sort_minute || 0) - (b.sort_minute || 0));

    res.status(200).json({
      success: true,
      data: { events },
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/scorecard/:id/lineups
// Match lineups
// ═══════════════════════════════════════════════════════════════
export const getFixtureLineups = async (req, res, next) => {
  try {
    const matchId = req.params.id;

    const match = await db().collection('matches').findOne(
      { match_id: matchId },
      { projection: { lineups: 1, home_team: 1, away_team: 1, _id: 0 } }
    );

    if (!match) throw new AppError(`Match ${matchId} not found.`, 404);

    res.status(200).json({
      success: true,
      data: {
        lineups: match.lineups,
        home_team: match.home_team,
        away_team: match.away_team,
      },
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/scorecard/:id/stats
// Match team statistics
// ═══════════════════════════════════════════════════════════════
export const getFixtureStats = async (req, res, next) => {
  try {
    const matchId = req.params.id;

    const match = await db().collection('matches').findOne(
      { match_id: matchId },
      { projection: { stats: 1, home_team: 1, away_team: 1, score: 1, _id: 0 } }
    );

    if (!match) throw new AppError(`Match ${matchId} not found.`, 404);

    res.status(200).json({
      success: true,
      data: {
        statistics: match.stats,
        home_team: match.home_team,
        away_team: match.away_team,
        score: match.score,
      },
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/fixtures
// Query matches by date, league, team
// ═══════════════════════════════════════════════════════════════
export const getFixtures = async (req, res, next) => {
  try {
    const { date, league, season, team, limit = 50 } = req.query;
    const query = {};

    if (league) query.competition_id = league;
    if (season) query.season_id = { $regex: season };
    if (team) {
      query.$or = [
        { 'home_team.team_id': team },
        { 'away_team.team_id': team },
        { 'home_team.name': { $regex: team, $options: 'i' } },
        { 'away_team.name': { $regex: team, $options: 'i' } },
      ];
    }
    if (date) {
      const d = new Date(date);
      const nextDay = new Date(d);
      nextDay.setDate(nextDay.getDate() + 1);
      query.date = { $gte: d, $lt: nextDay };
    }

    const matches = await db().collection('matches')
      .find(query)
      .project({
        match_id: 1, competition_id: 1, season_id: 1, date: 1,
        home_team: 1, away_team: 1, score: 1, venue: 1, matchday: 1,
        _id: 0
      })
      .sort({ date: -1 })
      .limit(parseInt(limit, 10))
      .toArray();

    res.status(200).json({
      success: true,
      data: { response: matches },
      meta: { source: 'pitchvision_v2', count: matches.length },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/standings?comp=GB1&season=2023
// League standings — DB for 2014-2024, live FD API for 2025+
// ═══════════════════════════════════════════════════════════════
export const getStandings = async (req, res, next) => {
  try {
    const { league, comp, season } = req.query;
    const compId = comp || league;
    if (!compId) throw new AppError('comp or league query parameter is required', 400);

    const seasonYear = season ? parseInt(season, 10) : null;

    // ── Live seasons (25/26 = 2025, 26/27 = 2026) → football-data.org ────
    const DB_END_YEAR = 2024; // last seeded season start year
    const FD_KEY = process.env.FOOTBALL_DATA_KEY;

    // DB comp ID → FD competition code
    const FD_CODE_MAP = {
      'GB1': 'PL', 'L1': 'BL1', 'ES1': 'PD',
      'FR1': 'FL1', 'IT1': 'SA', 'CL': 'CL',
    };

    if (seasonYear && seasonYear > DB_END_YEAR && FD_KEY) {
      const fdCode = FD_CODE_MAP[compId];
      if (!fdCode) {
        return res.status(200).json({ success: true, data: [], meta: { source: 'live_api', season_id: `${compId}_${seasonYear}`, count: 0 } });
      }

      const https = (await import('https')).default;
      const fdData = await new Promise((resolve) => {
        const url = `https://api.football-data.org/v4/competitions/${fdCode}/standings?season=${seasonYear}`;
        const req2 = https.get(url, { headers: { 'X-Auth-Token': FD_KEY }, timeout: 8000 }, (r) => {
          let raw = ''; r.on('data', c => { raw += c; }); r.on('end', () => {
            try { resolve(JSON.parse(raw)); } catch { resolve(null); }
          });
        });
        req2.on('timeout', () => { req2.destroy(); resolve(null); });
        req2.on('error', () => resolve(null));
      });

      if (fdData && fdData.standings && fdData.standings.length > 0) {
        // FD returns TOTAL, HOME, AWAY tables — use TOTAL
        const totalTable = fdData.standings.find(t => t.type === 'TOTAL') || fdData.standings[0];
        const standings = (totalTable.table || []).map((row, i) => ({
          position:        row.position || i + 1,
          team_id:         String(row.team?.id),
          name:            row.team?.shortName || row.team?.name,
          full_name:       row.team?.name,
          crest:           row.team?.crest,
          played:          row.playedGames,
          wins:            row.won,
          draws:           row.draw,
          losses:          row.lost,
          goals_for:       row.goalsFor,
          goals_against:   row.goalsAgainst,
          goal_difference: row.goalDifference,
          points:          row.points,
        }));
        return res.status(200).json({
          success: true, data: standings,
          meta: { source: 'football-data.org', season_id: `${fdCode}_${seasonYear}`, count: standings.length },
        });
      }

      // FD returned no data — return empty
      return res.status(200).json({ success: true, data: [], meta: { source: 'live_api_empty', season_id: `${compId}_${seasonYear}`, count: 0 } });
    }

    // ── DB seasons (2014–2024) ─────────────────────────────────
    let seasonFilter = season;
    if (!seasonFilter) {
      const latestSeason = await db().collection('seasons')
        .findOne({ competition_id: compId }, { sort: { start_year: -1 }, projection: { season_id: 1 } });
      seasonFilter = latestSeason?.season_id;
    }
    if (seasonFilter && !seasonFilter.includes('_')) {
      seasonFilter = `${compId}_${seasonFilter}-${String(parseInt(seasonFilter, 10) + 1).slice(2)}`;
    }

    const teams = await db().collection('teams')
      .find({ 'seasons.season_id': seasonFilter })
      .project({ _id: 0 })
      .toArray();

    const standings = teams
      .map(t => {
        const seasonData = t.seasons.find(s => s.season_id === seasonFilter);
        if (!seasonData) return null;
        const w = seasonData.wins || 0;
        const d = seasonData.draws || 0;
        const l = seasonData.losses || 0;
        const gf = seasonData.goals_for || 0;
        const ga = seasonData.goals_against || 0;
        return {
          team_id: t.team_id, name: t.short_name || t.name, full_name: t.name,
          code: t.code, primary_color: t.primary_color,
          played: w + d + l, wins: w, draws: d, losses: l,
          goals_for: gf, goals_against: ga,
          goal_difference: gf - ga, points: w * 3 + d,
          manager: seasonData.manager,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.points - a.points || b.goal_difference - a.goal_difference || b.goals_for - a.goals_for);

    standings.forEach((s, i) => { s.position = i + 1; });

    res.status(200).json({
      success: true, data: standings,
      meta: { source: 'pitchvision_v2', season_id: seasonFilter, count: standings.length },
    });
  } catch (err) {
    next(err);
  }
};


// ═══════════════════════════════════════════════════════════════
// GET /api/football/teams/:id
// Team profile with season history
// ═══════════════════════════════════════════════════════════════
export const getTeamInfo = async (req, res, next) => {
  try {
    const teamId = req.params.id;

    // Try by team_id first, then by tm_club_id
    let team = await db().collection('teams').findOne(
      { team_id: teamId },
      { projection: { _id: 0 } }
    );

    if (!team) {
      const numId = parseInt(teamId, 10);
      if (!isNaN(numId)) {
        team = await db().collection('teams').findOne(
          { tm_club_id: numId },
          { projection: { _id: 0 } }
        );
      }
      // Also try with "t_" prefix
      if (!team) {
        team = await db().collection('teams').findOne(
          { team_id: `t_${teamId}` },
          { projection: { _id: 0 } }
        );
      }
      // ESPN slug resolution: "eng.arsenal" → extract "arsenal" → fuzzy match by name
      if (!team && teamId.includes('.')) {
        const slugParts = teamId.split('.');
        const teamSlugName = slugParts.slice(1).join('.').replace(/_/g, ' ');
        
        // Well-known abbreviation map for slugs that don't match V2 names
        const SLUG_ALIASES = {
          'psg': 'Paris Saint-Germain',
          'barca': 'Barcelona',
          'atletico_madrid': 'Atlético Madrid',
          'atletico madrid': 'Atlético Madrid',
          'spurs': 'Tottenham',
          'wolves': 'Wolverhampton',
          'man_city': 'Manchester City',
          'man_utd': 'Manchester United',
        };

        const resolvedName = SLUG_ALIASES[slugParts.slice(1).join('_')] || SLUG_ALIASES[teamSlugName] || teamSlugName;

        if (resolvedName) {
          // Case-insensitive partial name match
          team = await db().collection('teams').findOne(
            { name: { $regex: new RegExp(resolvedName, 'i') } },
            { projection: { _id: 0 } }
          );
        }
      }
    }

    if (!team) throw new AppError(`Team ${teamId} not found.`, 404);

    // Get recent matches for this team
    const seasonQuery = req.query.season;
    let recentMatches = [];
    if (seasonQuery) {
      const seasonId = seasonQuery.includes('_') ? seasonQuery : null;
      const matchQuery = {
        $or: [
          { 'home_team.team_id': team.team_id },
          { 'away_team.team_id': team.team_id },
        ],
      };
      if (seasonId) matchQuery.season_id = seasonId;

      recentMatches = await db().collection('matches')
        .find(matchQuery)
        .project({
          match_id: 1, date: 1, competition_id: 1, season_id: 1,
          home_team: 1, away_team: 1, score: 1, venue: 1,
          _id: 0
        })
        .sort({ date: -1 })
        .limit(20)
        .toArray();
    }

    // ── Squad: Try ESPN first for current season, fall back to V2 ──
    let squad = [];
    let squadSource = 'pitchvision_v2';
    const currentYear = new Date().getFullYear();
    const isCurrentSeason = !seasonQuery || parseInt(seasonQuery, 10) >= currentYear - 1;

    // Try ESPN roster for current season
    if (isCurrentSeason && req.query.espn_id) {
      try {
        // Use the espn_id passed from frontend, or try matching by name
        const espnLeague = req.query.league || 'eng.1';
        const rosterData = await getEspnRoster(espnLeague, req.query.espn_id);
        if (rosterData?.squad?.length > 0) {
          squad = rosterData.squad.map(p => ({
            id: p.espn_id,
            name: p.name,
            short_name: p.short_name,
            position: p.position,
            number: p.jersey || '-',
            age: p.age || 'N/A',
            photo: p.headshot || null,
            nationality: p.nationality,
            flag: p.flag,
            season_stats: p.season_stats,
            source: 'espn',
          }));
          squadSource = 'espn';
        }
      } catch (espnErr) {
        console.warn('ESPN roster fallback failed:', espnErr.message);
      }
    }

    // Fall back to V2 MongoDB (filter by season!)
    if (squad.length === 0) {
      // Build season filter for career array
      const careerQuery = { 'career.team_id': team.team_id };
      if (seasonQuery) {
        // Build the season_id pattern to match against career entries
        const seasonPattern = seasonQuery.includes('_')
          ? seasonQuery
          : `${seasonQuery}`;
        careerQuery['career'] = {
          $elemMatch: {
            team_id: team.team_id,
            season_id: { $regex: seasonPattern },
          },
        };
        delete careerQuery['career.team_id'];
      }

      const squadPlayers = await db().collection('players')
        .find(careerQuery)
        .project({
          player_id: 1, name: 1, primary_position: 1, position_group: 1,
          date_of_birth: 1, image_url: 1, _id: 0
        })
        .sort({ position_group: 1, name: 1 })
        .toArray();

      squad = squadPlayers.map((p) => {
        let posGroup = p.position_group || 'Attacker';
        if (posGroup === 'Attack') posGroup = 'Attacker';
        if (posGroup === 'Defense') posGroup = 'Defender';
        if (posGroup === 'Midfield') posGroup = 'Midfielder';
        if (posGroup === 'Goalkeeper' || p.primary_position === 'GK') posGroup = 'Goalkeeper';

        let age = 'N/A';
        if (p.date_of_birth) {
          const dob = new Date(p.date_of_birth);
          if (!isNaN(dob.getTime())) {
            age = Math.floor((new Date() - dob) / (365.25 * 24 * 60 * 60 * 1000));
          }
        }

        return {
          id: p.player_id,
          name: p.name,
          position: posGroup,
          number: '-',
          age,
          photo: p.image_url,
          source: 'v2',
        };
      });
    }

    res.status(200).json({
      success: true,
      data: {
        team: {
          id: team.tm_club_id,
          team_id: team.team_id,
          name: team.name,
          short_name: team.short_name,
          code: team.code,
          country: team.country,
          logo: team.logo_url,
          venue: { name: team.stadium, capacity: team.stadium_capacity },
          primary_color: team.primary_color,
          secondary_color: team.secondary_color,
        },
        squad,
        standings: [],
        recentFixtures: recentMatches,
        seasons: team.seasons,
        season: parseInt(seasonQuery, 10) || null,
      },
      meta: { source: squadSource, count: squad.length },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/players/:id
// Player profile with career history
// ═══════════════════════════════════════════════════════════════
export const getPlayerStats = async (req, res, next) => {
  try {
    const playerId = req.params.id;

    let player = await db().collection('players').findOne(
      { player_id: playerId },
      { projection: { _id: 0 } }
    );

    if (!player) {
      const numId = parseInt(playerId, 10);
      if (!isNaN(numId)) {
        player = await db().collection('players').findOne(
          { tm_player_id: numId },
          { projection: { _id: 0 } }
        );
      }
      if (!player) {
        player = await db().collection('players').findOne(
          { player_id: `p_${playerId}` },
          { projection: { _id: 0 } }
        );
      }
    }

    if (!player) throw new AppError(`Player ${playerId} not found.`, 404);

    // Get recent match stats for this player
    const season = req.query.season;
    let matchStats = [];
    const statsQuery = { player_id: player.player_id };
    if (season) {
      // Build season_id pattern
      statsQuery.season_id = { $regex: season };
    }

    matchStats = await db().collection('player_match_stats')
      .find(statsQuery)
      .sort({ tm_game_id: -1 })
      .limit(50)
      .toArray();

    // Calculate age from date_of_birth
    let age = null;
    if (player.date_of_birth) {
      const dob = new Date(player.date_of_birth);
      if (!isNaN(dob.getTime())) {
        age = Math.floor((new Date() - dob) / (365.25 * 24 * 60 * 60 * 1000));
      }
    }

    res.status(200).json({
      success: true,
      data: {
        player: {
          id: player.tm_player_id,
          player_id: player.player_id,
          name: player.name,
          firstname: player.first_name,
          lastname: player.short_name,
          nationality: player.nationality,
          height: player.height_cm ? `${player.height_cm} cm` : null,
          weight: null,
          age,
          photo: player.image_url,
          birth: { date: player.date_of_birth },
          position: player.primary_position,
          position_group: player.position_group,
          preferred_foot: player.preferred_foot,
          market_value: player.market_value,
        },
        career: player.career || [],
        aggregate_stats: player.aggregate_stats || {},
        statistics: matchStats.map(ms => ({
          match_id: ms.match_id,
          team: ms.team_name,
          competition: ms.competition_id,
          season: ms.season_id,
          rating: ms.rating,
          minutes: ms.minutes_played,
          goals: ms.goals,
          assists: ms.assists,
          yellow_cards: ms.yellow_cards,
          red_cards: ms.red_cards,
          passes: ms.passes_total,
          pass_accuracy: ms.pass_accuracy,
          tackles: ms.tackles_total,
          interceptions: ms.interceptions,
          dribbles: ms.dribbles_successful,
          shots: ms.shots_total,
          shots_on_target: ms.shots_on_target,
          key_passes: ms.key_passes,
        })),
        transfers: [],
        season: season ? parseInt(season, 10) : null,
      },
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/squads/:teamId
// Squad list for a team (all players who played for this team)
// ═══════════════════════════════════════════════════════════════
export const getSquad = async (req, res, next) => {
  try {
    const teamId = req.params.teamId;
    const season = req.query.season;

    // Normalize team_id
    const normalizedTeamId = teamId.startsWith('t_') ? teamId : `t_${teamId}`;

    const query = { 'career.team_id': normalizedTeamId };
    if (season) {
      // Filter players who played for this team in this season
      query['career.season_id'] = { $regex: season };
    }

    const players = await db().collection('players')
      .find(query)
      .project({
        player_id: 1, name: 1, short_name: 1, primary_position: 1,
        position_group: 1, nationality: 1, date_of_birth: 1,
        image_url: 1, market_value: 1, aggregate_stats: 1,
        _id: 0
      })
      .sort({ position_group: 1, name: 1 })
      .toArray();

    res.status(200).json({
      success: true,
      data: { response: [{ players }] },
      meta: { source: 'pitchvision_v2', count: players.length },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/transfers/:playerId
// Transfer history (from player career changes)
// ═══════════════════════════════════════════════════════════════
export const getTransfers = async (req, res, next) => {
  try {
    const playerId = req.params.playerId;
    const normalizedId = playerId.startsWith('p_') ? playerId : `p_${playerId}`;

    const player = await db().collection('players').findOne(
      { player_id: normalizedId },
      { projection: { career: 1, name: 1, _id: 0 } }
    );

    if (!player) throw new AppError(`Player ${playerId} not found.`, 404);

    // Derive transfer history from career entries (team changes)
    const transfers = [];
    const career = player.career || [];
    const sorted = [...career].sort((a, b) => (a.season_id || '').localeCompare(b.season_id || ''));

    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].team_id !== sorted[i - 1].team_id) {
        transfers.push({
          date: sorted[i].season_id?.split('_')[1] || '',
          from: { team_id: sorted[i - 1].team_id, name: sorted[i - 1].team_name },
          to: { team_id: sorted[i].team_id, name: sorted[i].team_name },
          type: 'transfer',
        });
      }
    }

    res.status(200).json({
      success: true,
      data: { response: [{ player: { name: player.name }, transfers }] },
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/live
// No live matches in V2 (historical only) — return empty
// ═══════════════════════════════════════════════════════════════
export const getLiveMatches = async (req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      data: { count: 0, matches: [] },
      meta: { source: 'pitchvision_v2', description: 'V2 database is historical only. No live matches.' },
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════════
// GET /api/football/player/:player_id/history
// Player career history from V2 players collection
// ═══════════════════════════════════════════════════════════════
export const getPlayerHistory = async (req, res, next) => {
  try {
    const { player_id } = req.params;
    const normalizedId = player_id.startsWith('p_') ? player_id : `p_${player_id}`;

    const player = await db().collection('players').findOne(
      { player_id: normalizedId },
      { projection: { career: 1, _id: 0 } }
    );

    if (!player) {
      // Try text search on name
      const byName = await db().collection('players')
        .find({ $text: { $search: player_id } })
        .project({ career: 1, name: 1, _id: 0 })
        .limit(1)
        .toArray();

      if (byName.length > 0) {
        return res.status(200).json({
          success: true,
          data: byName[0].career || [],
          meta: { source: 'pitchvision_v2', matched_by: 'text_search' },
        });
      }

      return res.status(200).json({
        success: true,
        data: [],
        meta: { source: 'pitchvision_v2', message: 'Player not found' },
      });
    }

    res.status(200).json({
      success: true,
      data: player.career || [],
      meta: { source: 'pitchvision_v2' },
    });
  } catch (err) {
    console.error('Failed to fetch player history:', err.message);
    next(new AppError('Failed to fetch player history', 500));
  }
};
