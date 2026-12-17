// ============================================
// src/hooks/usePlayerProfile.js
// ============================================
// Hook to fetch and manage player profile data including
// statistics and transfers across seasons.
// ============================================

import { useState, useCallback, useMemo } from 'react';
import { useApi } from './useApi';

export function usePlayerProfile(playerId, initialSeason) {
  const currentYear = 2026; // 26/27 is the current ongoing season
  const [season, setSeason] = useState(initialSeason || currentYear);

  const { data, loading, error, isQuotaExhausted, refetch } = useApi(
    playerId ? `/football/players/${playerId}?season=${season}` : null,
    { playerId, season }
  );

  const changeSeason = useCallback((newSeason) => {
    setSeason(parseInt(newSeason, 10));
  }, []);

  const formattedData = useMemo(() => {
    if (!data) return null;

    const rawStats = data.statistics || [];
    const player = data.player || null;

    // V2 returns per-match stats: [{ match_id, team, goals, assists, minutes, ... }]
    // The UI expects V1 aggregated format: [{ team: { name }, league: { name }, games: { appearences, position, number }, goals: { total, assists } }]
    // Aggregate them here.
    let aggregatedStats = [];
    if (rawStats.length > 0 && rawStats[0].match_id) {
      // V2 format — aggregate per-match stats
      const totalGames = rawStats.length;
      const totalGoals = rawStats.reduce((sum, s) => sum + (s.goals || 0), 0);
      const totalAssists = rawStats.reduce((sum, s) => sum + (s.assists || 0), 0);
      const totalMinutes = rawStats.reduce((sum, s) => sum + (s.minutes || 0), 0);
      const totalYellow = rawStats.reduce((sum, s) => sum + (s.yellow_cards || 0), 0);
      const totalRed = rawStats.reduce((sum, s) => sum + (s.red_cards || 0), 0);
      const totalShots = rawStats.reduce((sum, s) => sum + (s.shots || 0), 0);
      const totalPasses = rawStats.reduce((sum, s) => sum + (s.passes || 0), 0);
      const totalTackles = rawStats.reduce((sum, s) => sum + (s.tackles || 0), 0);
      const totalDribbles = rawStats.reduce((sum, s) => sum + (s.dribbles || 0), 0);
      const totalKeyPasses = rawStats.reduce((sum, s) => sum + (s.key_passes || 0), 0);
      const avgRating = rawStats.reduce((sum, s) => sum + (s.rating || 0), 0) / totalGames;
      const primaryTeam = rawStats[0]?.team || '';

      aggregatedStats = [{
        team: { name: primaryTeam, logo: null },
        league: { name: rawStats[0]?.competition || '' },
        games: {
          appearences: totalGames,
          minutes: totalMinutes,
          position: player?.primary_position || player?.position || 'Unknown',
          number: null,
          rating: avgRating.toFixed(1),
        },
        goals: {
          total: totalGoals,
          assists: totalAssists,
        },
        cards: {
          yellow: totalYellow,
          red: totalRed,
        },
        shots: { total: totalShots },
        passes: { total: totalPasses, key: totalKeyPasses },
        tackles: { total: totalTackles },
        dribbles: { attempts: totalDribbles },
      }];
    } else {
      // V1 format or empty — pass through as-is
      aggregatedStats = rawStats;
    }

    return {
      player,
      statistics: aggregatedStats,
      transfers: data.transfers || [],
      season: data.season || season,
    };
  }, [data, season]);

  return {
    data: formattedData,
    loading,
    error,
    isQuotaExhausted,
    season,
    changeSeason,
    refetch,
  };
}
