// ════════════════════════════════════════════════════════════
// src/hooks/useSpatialData.js
// ════════════════════════════════════════════════════════════
// Custom hook for fetching, caching, and filtering spatial event data.
// Supports multi-select filtering: any combination of event types.
// ════════════════════════════════════════════════════════════

import { useState, useMemo, useCallback } from 'react';
import { useApi } from './useApi';

// Canonical filter keys — used as identifiers in the activeFilters Set
export const EVENT_FILTERS = {
  ALL:         'All',
  PASS:        'Pass',
  SHOT:        'Shot',
  DRIBBLE:     'Dribble',
  CROSS:       'Cross',
  DUEL:        'Duel',        // Tackle + Interception + Clearance
  HEATMAP:     'Heatmap',
};

// Metadata for each filter option (used by the dropdown UI)
export const FILTER_OPTIONS = [
  { key: EVENT_FILTERS.PASS,    label: 'Passes',       color: '#3b82f6', icon: '→' },
  { key: EVENT_FILTERS.SHOT,    label: 'Shots',        color: '#FFE600', icon: '◎' },
  { key: EVENT_FILTERS.CROSS,   label: 'Crosses',      color: '#22d3ee', icon: '↗' },
  { key: EVENT_FILTERS.DRIBBLE, label: 'Dribbles',     color: '#f97316', icon: '~' },
  { key: EVENT_FILTERS.DUEL,    label: 'Duels',        color: '#a855f7', icon: '◆' },
  { key: EVENT_FILTERS.HEATMAP, label: 'Heatmap',      color: '#ff6b35', icon: '▓' },
];

// Event_type values that map to the DUEL bucket
const DUEL_EVENT_TYPES = new Set(['Tackle', 'Interception', 'Clearance']);

/**
 * Returns true if the event matches any of the selected filter keys.
 * When `activeFilters` is empty, all events pass (= "All Events" mode).
 */
function eventMatchesFilters(e, activeFilters) {
  if (activeFilters.size === 0) return true; // empty = All Events

  // Special handling: HEATMAP alone behaves like ALL (renders all positions)
  const hasOnlyHeatmap = activeFilters.size === 1 && activeFilters.has(EVENT_FILTERS.HEATMAP);
  if (hasOnlyHeatmap) return true;

  for (const key of activeFilters) {
    if (key === EVENT_FILTERS.HEATMAP) continue; // heatmap doesn't filter events
    if (key === EVENT_FILTERS.PASS    && e.event_type === 'Pass')        return true;
    if (key === EVENT_FILTERS.SHOT    && e.event_type === 'Shot')        return true;
    if (key === EVENT_FILTERS.CROSS   && e.event_type === 'Cross')       return true;
    if (key === EVENT_FILTERS.DRIBBLE && e.event_type === 'Dribble')     return true;
    if (key === EVENT_FILTERS.DUEL    && DUEL_EVENT_TYPES.has(e.event_type)) return true;
  }
  return false;
}

/**
 * Custom hook for spatial event data with multi-select filtering.
 *
 * `activeFilters` is a Set<string> of EVENT_FILTERS keys.
 *   - Empty Set  → All Events (default)
 *   - {HEATMAP}  → Heatmap mode (all positions as heat)
 *   - {PASS, SHOT} → Show only passes and shots simultaneously
 *
 * @param {string|null} matchId
 * @param {string|null} filterPlayerId
 */
export function useSpatialData(matchId, filterPlayerId = null) {
  // ── Filter State: Set of active filter keys ───────────────
  // Empty = All Events (no restriction)
  const [activeFilters, setActiveFilters] = useState(new Set());
  const [teamFilter, setTeamFilter] = useState(null);

  // ── Toggle a single filter key ────────────────────────────
  const toggleFilter = useCallback((key) => {
    setActiveFilters(prev => {
      const next = new Set(prev);

      // HEATMAP is exclusive — selecting it clears everything else
      if (key === EVENT_FILTERS.HEATMAP) {
        if (next.has(key)) {
          next.delete(key); // deselect → back to All Events
        } else {
          next.clear();
          next.add(key);
        }
        return next;
      }

      // If heatmap was previously active, clear it when switching to event types
      if (next.has(EVENT_FILTERS.HEATMAP)) next.delete(EVENT_FILTERS.HEATMAP);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  // ── Data Fetching ─────────────────────────────────────────
  const url = matchId
    ? filterPlayerId
      ? `/spatial/match/${matchId}?player_id=${filterPlayerId}`
      : `/spatial/match/${matchId}`
    : null;
  const { data, loading, error, refetch } = useApi(url, { matchId, filterPlayerId });

  // ── Derived: Raw events ───────────────────────────────────
  const events = useMemo(() => {
    if (!data) return [];
    return Array.isArray(data) ? data : (data.data ?? []);
  }, [data]);

  // ── Derived: Unique team names ────────────────────────────
  const uniqueTeams = useMemo(() => {
    const s = new Set(events.map(e => e.team).filter(Boolean));
    return Array.from(s);
  }, [events]);

  // ── Derived: Per-type counts for dropdown badges ──────────
  const eventTypeCounts = useMemo(() => {
    const c = { Pass: 0, Shot: 0, Dribble: 0, Cross: 0, Duel: 0 };
    events.forEach(e => {
      if (e.event_type === 'Pass')           c.Pass++;
      else if (e.event_type === 'Shot')      c.Shot++;
      else if (e.event_type === 'Dribble')   c.Dribble++;
      else if (e.event_type === 'Cross')     c.Cross++;
      else if (DUEL_EVENT_TYPES.has(e.event_type)) c.Duel++;
    });
    return c;
  }, [events]);

  // ── Derived: Filtered events ──────────────────────────────
  const isHeatmapMode = activeFilters.has(EVENT_FILTERS.HEATMAP) && activeFilters.size === 1;

  const filteredEvents = useMemo(() => {
    let result = events;

    // NOTE: Player filtering is done server-side via ?player_id= query param.
    // We intentionally do NOT re-filter here — when player.id is empty/null
    // the client-side filter would incorrectly drop all events except injected
    // real goals, producing "1 event" bugs.

    // Multi-select event type filter
    if (activeFilters.size > 0 && !isHeatmapMode) {
      result = result.filter(e => eventMatchesFilters(e, activeFilters));
    }

    // Team filter (only when not in player-specific view)
    if (teamFilter && !filterPlayerId) {
      result = result.filter(e => e.team === teamFilter);
    }

    return result;
  }, [events, activeFilters, teamFilter, filterPlayerId, isHeatmapMode]);


  // ── Reset ──────────────────────────────────────────────────
  const resetFilters = useCallback(() => {
    setActiveFilters(new Set());
    setTeamFilter(null);
  }, []);

  return {
    events,
    filteredEvents,
    eventCount: filteredEvents.length,
    uniqueTeams,
    eventTypeCounts,
    loading,
    error,
    activeFilters,
    toggleFilter,
    isHeatmapMode,
    teamFilter,
    setTeamFilter,
    resetFilters,
    refetch,
  };
}
