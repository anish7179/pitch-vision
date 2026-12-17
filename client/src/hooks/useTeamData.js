// ============================================
// src/hooks/useTeamData.js
// ============================================
// Hook to fetch and manage team profile data including
// squads, standings, and fixtures across different seasons.
//
// ESPN INTEGRATION:
// For current season, fetches ESPN team data in parallel
// to get real logos, colors, and rosters with headshots.
// Falls back to V2 MongoDB for historical seasons.
// ============================================

import { useState, useCallback, useMemo, useEffect } from 'react';
import { useApi } from './useApi';
import apiClient from '../api/axios';

// ESPN league mapping (mirrors server-side LEAGUE_MAP)
const LEAGUE_MAP = {
  'GB1': 'eng.1', 'ES1': 'esp.1', 'L1': 'ger.1',
  'IT1': 'ita.1', 'FR1': 'fra.1',
};

export function useTeamData(teamId, initialSeason) {
  const currentYear = new Date().getFullYear();
  const [season, setSeason] = useState(initialSeason || currentYear);
  const [espnTeams, setEspnTeams] = useState(null);
  const [espnRoster, setEspnRoster] = useState(null);
  const [espnLeague, setEspnLeague] = useState('eng.1');

  // Determine if current season → use ESPN
  const isCurrentSeason = season >= currentYear - 1;

  // ── Helper: Score how well an ESPN team name matches a slug ──
  const scoreTeamMatch = (espnName, slug) => {
    const name = (espnName || '').toLowerCase().trim();
    // Extract team name part from slug: "esp.real_madrid" → "real madrid"
    const slugParts = slug.includes('.') ? slug.split('.').slice(1).join('.') : slug;
    const normalized = slugParts.replace(/^t_/, '').replace(/_/g, ' ').toLowerCase().trim();
    
    if (!name || !normalized) return 0;
    
    // Exact match (highest priority)
    if (name === normalized) return 100;
    
    // ESPN name contains the full slug name (e.g. "real madrid" in "real madrid")
    if (name.includes(normalized)) return 90;
    
    // Slug contains the full ESPN name (e.g. "arsenal" in "eng.arsenal")
    if (normalized.includes(name)) return 85;
    
    // Word-level matching: count how many words from the slug appear in the ESPN name
    const slugWords = normalized.split(/\s+/).filter(w => w.length > 2);
    const nameWords = name.split(/\s+/);
    let matchedWords = 0;
    for (const sw of slugWords) {
      if (nameWords.some(nw => nw === sw || nw.includes(sw) || sw.includes(nw))) {
        matchedWords++;
      }
    }
    
    if (matchedWords === 0) return 0;
    // Score by how many slug words matched, scaled to prevent false positives
    return Math.round((matchedWords / slugWords.length) * 70);
  };

  // ── Fetch ESPN teams list to find this team's ESPN ID ──────
  useEffect(() => {
    if (!isCurrentSeason || !teamId) return;

    // Fetch ESPN teams for all major leagues to find the team
    const fetchEspnTeams = async () => {
      const leagues = ['eng.1', 'esp.1', 'ger.1', 'ita.1', 'fra.1'];
      let bestMatch = null;
      let bestScore = 0;
      let bestLeague = null;
      let bestTeams = null;

      for (const league of leagues) {
        try {
          const res = await apiClient.get(`/espn/teams/${league}`);
          const teams = res.data?.data || [];
          
          for (const t of teams) {
            const score = scoreTeamMatch(t.name, teamId);
            if (score > bestScore) {
              bestScore = score;
              bestMatch = t;
              bestLeague = league;
              bestTeams = teams;
            }
          }
        } catch { /* League fetch failed, try next */ }
      }

      // Only accept matches with a reasonable confidence score
      if (bestMatch && bestScore >= 50) {
        setEspnTeams(bestTeams);
        setEspnLeague(bestLeague);
        // Fetch roster for this team
        try {
          const rosterRes = await apiClient.get(`/espn/roster/${bestLeague}/${bestMatch.espn_id}`);
          setEspnRoster(rosterRes.data?.data || null);
        } catch { /* ESPN roster not available */ }
      }
    };

    fetchEspnTeams();
  }, [teamId, isCurrentSeason]);

  // ── V2 API fetch ──────────────────────────────────────────
  // Find the ESPN team match for passing espn_id to the backend
  const espnTeam = useMemo(() => {
    if (!espnTeams || !teamId) return null;
    let bestMatch = null;
    let bestScore = 0;
    for (const t of espnTeams) {
      const score = scoreTeamMatch(t.name, teamId);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = t;
      }
    }
    return bestScore >= 50 ? bestMatch : null;
  }, [espnTeams, teamId]);

  const espnParams = espnTeam
    ? `&espn_id=${espnTeam.espn_id}&league=${espnLeague}`
    : '';

  const { data, loading, error, isQuotaExhausted, refetch } = useApi(
    teamId ? `/football/teams/${teamId}?season=${season}${espnParams}` : null,
    { teamId, season, espnId: espnTeam?.espn_id }
  );

  const changeSeason = useCallback((newSeason) => {
    const s = parseInt(newSeason, 10);
    setSeason(s);
    // Reset ESPN data when switching to historical season
    if (s < currentYear - 1) {
      setEspnRoster(null);
    }
  }, [currentYear]);

  // Format the returned data with ESPN enrichment
  const formattedData = useMemo(() => {
    if (!data) return null;

    // Enrich team data with ESPN logos/colors
    let teamData = data.team || null;
    if (teamData && espnTeam) {
      teamData = {
        ...teamData,
        logo: espnTeam.logo || teamData.logo,
        logo_dark: espnTeam.logo_dark,
        primary_color: espnTeam.color || teamData.primary_color,
        secondary_color: espnTeam.alternate_color || teamData.secondary_color,
        espn_id: espnTeam.espn_id,
      };
    }

    // Use ESPN roster data if available (for current season)
    let squad = data.squad || [];
    if (espnRoster?.squad?.length > 0 && isCurrentSeason) {
      squad = espnRoster.squad.map(p => ({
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
    }

    return {
      team: teamData,
      squad,
      standings: data.standings || [],
      recentFixtures: data.recentFixtures || [],
      season: data.season || season,
    };
  }, [data, season, espnTeam, espnRoster, isCurrentSeason]);

  return {
    data: formattedData,
    loading,
    error,
    isQuotaExhausted,
    season,
    changeSeason,
    refetch,
    espnTeam,
    isCurrentSeason,
  };
}
