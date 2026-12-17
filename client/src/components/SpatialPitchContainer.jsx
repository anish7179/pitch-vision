// ════════════════════════════════════════════════════════════
// src/components/SpatialPitchContainer.jsx
// ════════════════════════════════════════════════════════════
// Spatial pitch canvas with:
//   - Multi-select event filter dropdown (default = All Events)
//   - Team selector (hidden in player-specific mode)
//   - Canvas-overlay legend (shown when All Events active)
// ════════════════════════════════════════════════════════════

import React, { useRef, useState, useEffect, useMemo } from 'react';
import { useSpatialData, EVENT_FILTERS, FILTER_OPTIONS } from '../hooks/useSpatialData';
import { scaleAllEvents } from '../utils/pitchScaler';
import { Activity, ChevronDown, Filter, X } from 'lucide-react';
import PitchRenderer from './PitchRenderer';

export default function SpatialPitchContainer({ matchId, filterPlayerId = null, playerPosition = null }) {
  const containerRef  = useRef(null);
  const dropdownRef   = useRef(null);
  const [dimensions, setDimensions]   = useState({ width: 0, height: 0 });
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const {
    filteredEvents,
    loading,
    error,
    eventCount,
    uniqueTeams,
    activeFilters,
    toggleFilter,
    isHeatmapMode,
    teamFilter,
    setTeamFilter,
    eventTypeCounts,
    resetFilters,
  } = useSpatialData(matchId, filterPlayerId);

  // ── Close dropdown on outside click ───────────────────────
  useEffect(() => {
    if (!dropdownOpen) return;
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [dropdownOpen]);

  // ── ResizeObserver ─────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const effectiveH = h > 0 ? h : Math.round(w * (80 / 120));
      if (w > 0 && effectiveH > 0) setDimensions({ width: w, height: effectiveH });
    };
    const obs = new ResizeObserver(update);
    obs.observe(el);
    update();
    const t1 = setTimeout(update, 50);
    const t2 = setTimeout(update, 200);
    const t3 = setTimeout(update, 500);
    return () => { obs.disconnect(); clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [matchId, loading]);

  // ── Scale to pixel space ───────────────────────────────────
  const scaledEvents = useMemo(() => {
    if (dimensions.width === 0 || dimensions.height === 0) return [];
    return scaleAllEvents(filteredEvents, dimensions.width, dimensions.height);
  }, [filteredEvents, dimensions.width, dimensions.height]);

  // ── Dropdown label ─────────────────────────────────────────
  const dropdownLabel = useMemo(() => {
    if (activeFilters.size === 0) return 'All Events';
    const names = FILTER_OPTIONS
      .filter(o => activeFilters.has(o.key))
      .map(o => o.label);
    if (names.length === 1) return names[0];
    if (names.length === 2) return names.join(' + ');
    return `${names.length} filters`;
  }, [activeFilters]);

  // ── Legend (shown only in All-Events / no Heatmap mode) ───
  const showLegend = activeFilters.size === 0;

  const LEGEND = [
    { color: '#3b82f6', label: 'Pass',         shape: 'arrow'       },
    { color: '#22d3ee', label: 'Cross',         shape: 'arc'         },
    { color: '#f97316', label: 'Dribble',       shape: 'arrow'       },
    { color: '#a855f7', label: 'Clearance',     shape: 'arrow'       },
    { color: '#ef4444', label: 'Tackle',        shape: 'diamond'     },
    { color: '#f59e0b', label: 'Interception',  shape: 'triangle'    },
    { color: '#FFE600', label: 'Goal',          shape: 'circle'      },
    { color: '#ef4444', label: 'Shot (miss)',   shape: 'circle-open' },
  ];

  // ── Loading state ──────────────────────────────────────────
  if (loading) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-100 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-8">
        <div className="w-10 h-10 border-4 border-green-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-gray-500 font-display font-bold uppercase tracking-widest text-sm">
          Loading Spatial Data...
        </p>
      </div>
    );
  }

  // ── Error state ────────────────────────────────────────────
  if (error) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-100 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-8 text-center">
        <Activity className="text-red-500 mb-4" size={48} />
        <p className="text-red-500 font-display font-bold uppercase tracking-widest text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 w-full">

      {/* ── Controls Row ───────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">

        {/* Multi-select filter dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            id="spatial-filter-dropdown-btn"
            onClick={() => setDropdownOpen(v => !v)}
            className={`
              flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest
              border transition-all select-none
              ${activeFilters.size > 0
                ? 'bg-zinc-800 border-zinc-600 text-white shadow-sm'
                : 'bg-gray-100 dark:bg-zinc-800 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-300'}
            `}
          >
            {/* Active filter color dots */}
            {activeFilters.size > 0 && (
              <span className="flex gap-0.5">
                {FILTER_OPTIONS.filter(o => activeFilters.has(o.key)).map(o => (
                  <span
                    key={o.key}
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: o.color }}
                  />
                ))}
              </span>
            )}
            <span>{dropdownLabel}</span>
            <ChevronDown
              size={12}
              className={`transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {/* Dropdown panel */}
          {dropdownOpen && (
            <div className="
              absolute top-full left-0 mt-1.5 z-50 min-w-[200px]
              bg-white dark:bg-zinc-900
              border border-gray-200 dark:border-zinc-700
              rounded-xl shadow-xl overflow-hidden
              animate-in fade-in slide-in-from-top-1 duration-100
            ">
              {/* All Events option */}
              <button
                className={`
                  w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold uppercase tracking-widest
                  transition-colors text-left
                  ${activeFilters.size === 0
                    ? 'bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-400'
                    : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800'}
                `}
                onClick={() => { resetFilters(); setDropdownOpen(false); }}
              >
                <span className="w-4 h-4 rounded flex items-center justify-center border-2 border-current text-[9px]">
                  {activeFilters.size === 0 ? '✓' : ''}
                </span>
                <span>All Events</span>
                <span className="ml-auto text-[10px] opacity-60 font-normal normal-case tracking-normal">
                  {eventCount} total
                </span>
              </button>

              <div className="h-px bg-gray-100 dark:bg-zinc-800 mx-3" />

              {/* Individual event type options */}
              {FILTER_OPTIONS.map(opt => {
                const isActive = activeFilters.has(opt.key);

                // Map filter key → eventTypeCounts key
                const countKey = {
                  [EVENT_FILTERS.PASS]:    'Pass',
                  [EVENT_FILTERS.SHOT]:    'Shot',
                  [EVENT_FILTERS.CROSS]:   'Cross',
                  [EVENT_FILTERS.DRIBBLE]: 'Dribble',
                  [EVENT_FILTERS.DUEL]:    'Duel',
                }[opt.key];
                const count = countKey ? (eventTypeCounts?.[countKey] ?? 0) : null;

                return (
                  <button
                    key={opt.key}
                    className={`
                      w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold uppercase tracking-widest
                      transition-colors text-left group
                      ${isActive
                        ? 'bg-zinc-50 dark:bg-zinc-800'
                        : 'text-gray-600 dark:text-zinc-400 hover:bg-gray-50 dark:hover:bg-zinc-800'}
                    `}
                    onClick={() => toggleFilter(opt.key)}
                  >
                    {/* Checkbox */}
                    <span
                      className="w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border-2 transition-all text-[9px] text-white font-black"
                      style={{
                        borderColor: isActive ? opt.color : undefined,
                        backgroundColor: isActive ? opt.color : undefined,
                      }}
                    >
                      {isActive ? '✓' : ''}
                    </span>

                    {/* Color dot + label */}
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                    <span style={{ color: isActive ? opt.color : undefined }}>
                      {opt.label}
                    </span>

                    {/* Count badge */}
                    {count != null && (
                      <span className="ml-auto text-[10px] font-semibold normal-case tracking-normal opacity-60">
                        {count}
                      </span>
                    )}

                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active filter chips (quick-clear) */}
        {activeFilters.size > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.filter(o => activeFilters.has(o.key)).map(o => (
              <span
                key={o.key}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-widest text-white"
                style={{ backgroundColor: o.color + 'cc' }}
              >
                {o.label}
                <button
                  onClick={() => toggleFilter(o.key)}
                  className="hover:opacity-70 transition-opacity ml-0.5"
                  aria-label={`Remove ${o.label} filter`}
                >
                  <X size={9} />
                </button>
              </span>
            ))}
            {activeFilters.size > 1 && (
              <button
                onClick={resetFilters}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-zinc-400 hover:text-gray-700 dark:hover:text-zinc-200 bg-gray-100 dark:bg-zinc-800 transition-colors"
              >
                <X size={9} /> Clear all
              </button>
            )}
          </div>
        )}

        {/* Team filter */}
        {!filterPlayerId && uniqueTeams.length > 1 && (
          <div className="flex items-center gap-2 ml-1">
            <Filter size={13} className="text-gray-400 dark:text-zinc-500 flex-shrink-0" />
            <select
              value={teamFilter || ''}
              onChange={(e) => setTeamFilter(e.target.value || null)}
              className="appearance-none bg-gray-100 dark:bg-zinc-800 text-gray-900 dark:text-white font-bold uppercase tracking-widest px-3 py-1.5 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-green-500 cursor-pointer border border-gray-200 dark:border-zinc-700"
            >
              <option value="">All Teams</option>
              {uniqueTeams.map(team => (
                <option key={team} value={team}>{team}</option>
              ))}
            </select>
          </div>
        )}

        {/* Event count */}
        <span className="ml-auto text-xs font-bold text-gray-400 dark:text-zinc-500 uppercase tracking-widest">
          {eventCount.toLocaleString()} events
        </span>
      </div>

      {/* ── Pitch Canvas ──────────────────────────────────────── */}
      <div
        ref={containerRef}
        className="w-full bg-[#141414] rounded-2xl overflow-hidden shadow-xl border border-slate-200 dark:border-zinc-800 relative"
        style={{ aspectRatio: '120 / 80', minHeight: '220px' }}
      >
        {scaledEvents.length === 0 && filteredEvents.length > 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-[3px] border-green-400/50 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-green-400/50 font-display font-bold uppercase tracking-widest text-sm">
              Rendering Spatial Data...
            </p>
          </div>
        ) : scaledEvents.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Activity className="text-green-400/30 mb-3" size={48} />
            <p className="text-green-400/50 font-display font-bold uppercase tracking-widest text-sm">
              No Spatial Events Found
            </p>
          </div>
        ) : (
          <PitchRenderer
            events={scaledEvents}
            width={dimensions.width}
            height={dimensions.height}
            renderMode={isHeatmapMode ? 'heatmap' : 'events'}
            playerPosition={playerPosition}
          />
        )}

        {/* Canvas legend overlay — shown in All Events mode */}
        {showLegend && scaledEvents.length > 0 && (
          <div className="absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 bg-black/55 backdrop-blur-sm rounded-lg px-2.5 py-1.5 pointer-events-none">
            {LEGEND.map(item => (
              <div key={item.label} className="flex items-center gap-1">
                <LegendIcon shape={item.shape} color={item.color} />
                <span className="text-[9px] font-bold uppercase tracking-wider text-white/65">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── SVG legend icons ───────────────────────────────────────
function LegendIcon({ shape, color }) {
  switch (shape) {
    case 'arrow':
      return (
        <svg width="14" height="10" viewBox="0 0 14 10">
          <line x1="1" y1="5" x2="10" y2="5" stroke={color} strokeWidth="1.5" />
          <polygon points="10,5 7,3 7,7" fill={color} />
        </svg>
      );
    case 'arc':
      return (
        <svg width="14" height="10" viewBox="0 0 14 10">
          <path d="M1,8 Q7,0 13,5" fill="none" stroke={color} strokeWidth="1.5" />
          <polygon points="13,5 10,3 11,6" fill={color} />
        </svg>
      );
    case 'diamond':
      return (
        <svg width="10" height="10" viewBox="0 0 10 10">
          <polygon points="5,0 10,5 5,10 0,5" fill={color} opacity="0.85" />
        </svg>
      );
    case 'triangle':
      return (
        <svg width="10" height="10" viewBox="0 0 10 10">
          <polygon points="5,1 9,9 1,9" fill="none" stroke={color} strokeWidth="1.5" />
        </svg>
      );
    case 'circle':
      return (
        <svg width="10" height="10" viewBox="0 0 10 10">
          <circle cx="5" cy="5" r="4" fill={color} />
        </svg>
      );
    case 'circle-open':
      return (
        <svg width="10" height="10" viewBox="0 0 10 10">
          <circle cx="5" cy="5" r="4" fill={color} opacity="0.55" stroke="white" strokeWidth="0.8" />
        </svg>
      );
    default:
      return <span style={{ width: 10, height: 10, background: color, display: 'inline-block', borderRadius: 2 }} />;
  }
}
