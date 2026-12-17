import React, { useState, useEffect } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useSocket } from '../hooks/useSocket';
import { Activity, Users, BarChart3, ArrowLeftRight, Clock, MapPin, User } from 'lucide-react';
import { useComparison } from '../hooks/useComparison';
import SpatialPitchContainer from '../components/SpatialPitchContainer';
import TacticalLineup from '../components/TacticalLineup';
import { useApi } from '../hooks/useApi';

export default function MatchDetail() {
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  const { id } = useParams();
  const location = useLocation();
  const hintedLive = Boolean(location.state?.isLiveMatch);
  const [activeTab, setActiveTab] = useState('TIMELINE');

  // Try spatial DB first unless we know this is a live/recent fixture; fall back to /live/match/:id on 404
  const spatialUrl = hintedLive ? null : `/spatial/match/${id}/meta`;
  const { data: spatialMeta, loading: spatialLoading, error: spatialError } = useApi(spatialUrl);
  const shouldFetchLive = hintedLive || (!spatialLoading && !!spatialError && !spatialMeta);
  const { data: liveMeta, loading: liveLoading } = useApi(shouldFetchLive ? `/live/match/${id}` : null);

  const matchMeta = spatialMeta || liveMeta;
  const isLoading = !matchMeta && ((Boolean(spatialUrl) && spatialLoading) || (shouldFetchLive && liveLoading));

  const homeTeam = matchMeta?.home_team || 'Home Team';
  const awayTeam = matchMeta?.away_team || 'Away Team';
  const matchDate = matchMeta?.date ? new Date(matchMeta.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date TBD';
  const venue = matchMeta?.venue || 'Stadium Arena';
  const statusLabel = (matchMeta?.status === 'IN_PLAY' || matchMeta?.status === 'PAUSED')
    ? 'Live'
    : (matchMeta?.status === 'SCHEDULED' || matchMeta?.status === 'TIMED')
      ? 'Scheduled'
      : 'Full Time';

  // Compare Hook Setup
  const {
    selectedPlayers,
    isFull,
    canCompare,
    isSelected,
    togglePlayer,
    removePlayer,
    clearAll,
  } = useComparison(4, 2);

  // ── Socket.io Real-Time Updates ────────────────────────────────
  const { joinMatch, leaveMatch, useSocketEvent } = useSocket();
  const [liveScore, setLiveScore] = useState({ home: 0, away: 0 });

  useEffect(() => {
    if (matchMeta?.score) {
      setLiveScore(matchMeta.score);
    }
  }, [matchMeta?.score]);

  useEffect(() => {
    joinMatch(id);
    return () => leaveMatch(id);
  }, [id, joinMatch, leaveMatch]);

  useSocketEvent('match:scoreUpdate', (data) => {
    if (data.matchId === id) {
      setLiveScore({ home: data.goals.home, away: data.goals.away });
    }
  });

  const stats = matchMeta?.stats || [];
  const timeline = matchMeta?.timeline || [];

  if (isLoading) {
    return (
      <div className="w-full flex flex-col gap-6 p-4 md:p-8 pt-20 max-w-7xl mx-auto font-sans">
        <div className="h-44 rounded-2xl bg-white/5 animate-pulse border border-white/10" />
        <div className="h-14 rounded-2xl bg-white/5 animate-pulse border border-white/10" />
        <div className="h-64 rounded-2xl bg-white/5 animate-pulse border border-white/10" />
      </div>
    );
  }

  return (
    <motion.div 
      initial="hidden" 
      animate="show" 
      variants={containerVariants}
      className="w-full flex flex-col p-4 md:p-8 pt-20 max-w-7xl mx-auto font-sans"
    >
      {/* Match Scoreboard Header */}
      <motion.div variants={itemVariants} className="w-full glass-panel rounded-2xl px-6 py-7 mb-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-64 h-64 bg-emerald-500/8 rounded-full blur-3xl -translate-y-1/2 -translate-x-1/2 pointer-events-none"></div>
        <div className="absolute bottom-0 right-0 w-64 h-64 bg-cyan-500/8 rounded-full blur-3xl translate-y-1/2 translate-x-1/2 pointer-events-none"></div>
        <div className="relative z-10">
          {/* Meta row */}
          <div className="flex justify-center mb-5">
            <div className="flex items-center gap-2 text-[11px] font-mono font-semibold text-zinc-500 uppercase tracking-widest">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              {matchDate}
              {venue && <><span className="text-zinc-700">•</span><MapPin size={11} className="text-zinc-600" /><span>{venue}</span></>}
            </div>
          </div>
          {/* Score row */}
          <div className="flex items-center justify-between gap-4 max-w-2xl mx-auto">
            {/* Home */}
            <div className="flex-1 text-right">
              <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight leading-none">{homeTeam}</h2>
              {matchMeta?.home_formation && <span className="text-[11px] font-mono text-emerald-500/60 mt-1 block">{matchMeta.home_formation}</span>}
            </div>
            {/* Score chip */}
            <div className="flex flex-col items-center shrink-0">
              <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-xl px-5 py-2.5 shadow-inner">
                <span className="text-4xl font-black text-emerald-400 tabular-nums leading-none">{liveScore.home}</span>
                <span className="text-2xl font-black text-zinc-700 mx-1 leading-none">–</span>
                <span className="text-4xl font-black text-cyan-400 tabular-nums leading-none">{liveScore.away}</span>
              </div>
              <span className="text-[10px] font-mono font-bold text-zinc-600 uppercase tracking-widest mt-2">{statusLabel}</span>
            </div>
            {/* Away */}
            <div className="flex-1 text-left">
              <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight leading-none">{awayTeam}</h2>
              {matchMeta?.away_formation && <span className="text-[11px] font-mono text-cyan-500/60 mt-1 block">{matchMeta.away_formation}</span>}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <motion.div variants={itemVariants} className="w-full glass-panel rounded-2xl p-2 mb-8 flex overflow-x-auto no-scrollbar shadow-md sticky top-20 z-40">
        {[
          { id: 'TIMELINE', icon: <Clock size={16} /> },
          { id: 'LINEUPS & SQUADS', icon: <Users size={16} /> },
          { id: 'STATISTICS', icon: <BarChart3 size={16} /> },
          { id: 'COMPARE PLAYERS', icon: <ArrowLeftRight size={16} /> }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-6 py-3.5 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
              activeTab === tab.id 
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20 font-extrabold' 
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800/50'
            }`}
          >
            {tab.icon}
            {tab.id}
          </button>
        ))}
      </motion.div>

      {/* Content Area */}
      <motion.div variants={itemVariants} className="w-full grow">
        <AnimatePresence mode="wait">
          
          {/* TIMELINE TAB */}
          {activeTab === 'TIMELINE' && (
            <motion.div
              key="timeline"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-2xl mx-auto w-full"
            >
              {timeline.length === 0 ? (
                <div className="text-center text-zinc-500 font-mono py-20 glass-panel rounded-2xl text-sm">
                  No events recorded.
                </div>
              ) : (
                <div className="flex flex-col">
                  {timeline.map((log, idx) => {
                    const isGoal = log.type === 'positive' || log.type === 'negative';
                    const isCard = log.event?.toLowerCase().includes('card');
                    const isSub  = log.event?.toLowerCase().includes('sub');
                    const accentColor = isGoal
                      ? (log.type === 'positive' ? '#34d399' : '#f87171')
                      : isCard
                        ? (log.event?.toLowerCase().includes('red') ? '#ef4444' : '#fbbf24')
                        : '#71717a';
                    const icon = isGoal ? '⚽' : isCard ? '🟨' : isSub ? '🔄' : '•';
                    return (
                      <div
                        key={idx}
                        className="flex items-center gap-0 group"
                        style={{
                          borderLeft: `3px solid ${accentColor}22`,
                          transition: 'border-color 0.15s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.borderLeftColor = accentColor + '99'}
                        onMouseLeave={e => e.currentTarget.style.borderLeftColor = accentColor + '22'}
                      >
                        {/* Minute badge */}
                        <div style={{
                          minWidth: 48, padding: '12px 10px 12px 14px',
                          fontSize: 12, fontWeight: 800, fontFamily: 'monospace',
                          color: accentColor, lineHeight: 1, textAlign: 'right',
                          flexShrink: 0,
                        }}>
                          {log.time}
                        </div>

                        {/* Icon dot */}
                        <div style={{
                          width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                          background: accentColor + '18',
                          border: `1.5px solid ${accentColor}40`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 13, margin: '0 12px',
                        }}>{icon}</div>

                        {/* Text */}
                        <div style={{ flex: 1, padding: '10px 14px 10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.85)', lineHeight: 1.3 }}>
                            {log.event}
                          </div>
                          {log.desc && (
                            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.38)', marginTop: 2, lineHeight: 1.3 }}>
                              {log.desc}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* LINEUPS TAB */}
          {activeTab === 'LINEUPS & SQUADS' && (
            <motion.div 
              key="lineups"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="w-full relative"
            >
              {!matchMeta?.lineups ? (
                <div className="text-center text-zinc-500 font-mono py-20 glass-panel rounded-2xl text-sm max-w-2xl mx-auto">
                  Lineups are not available for this match yet.
                </div>
              ) : (
                <TacticalLineup 
                  matchData={matchMeta} 
                  matchId={id} 
                  onPlayerClick={(player) => !isFull && togglePlayer(player)} 
                  isSelected={isSelected} 
                />
              )}

              {/* Floating Compare Action Bar */}
              <AnimatePresence>
                {matchMeta?.spatialAvailable === false && (
                <div className="glass-panel border border-cyan-500/20 rounded-2xl p-4 text-xs font-mono text-cyan-300/80">
                  Spatial pitch heatmaps are available for historical archive matches (2014–2025). Live and current-season matches display events, lineups, and box-score stats.
                </div>
              )}

              {selectedPlayers.length > 0 && matchMeta?.spatialAvailable !== false && (
                  <motion.div
                    initial={{ y: 100, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 100, opacity: 0 }}
                    className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 glass-panel border border-emerald-500/50 rounded-2xl p-4 shadow-2xl flex items-center gap-6"
                  >
                    <div className="flex flex-col">
                      <span className="font-bold text-slate-900 dark:text-white text-sm font-mono">{selectedPlayers.length} / 4 Players Selected</span>
                      <span className="text-xs text-slate-500 dark:text-zinc-400">{isFull ? 'Maximum limit reached' : 'Select at least 2 to compare'}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={clearAll} className="px-4 py-2 text-xs font-mono font-bold text-slate-500 hover:text-red-500 transition-colors uppercase">
                        Clear
                      </button>
                      <button
                        onClick={() => setActiveTab('COMPARE PLAYERS')}
                        disabled={!canCompare}
                        className={`px-6 py-2.5 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition-all shadow-md ${canCompare ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-emerald-500/20' : 'bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed opacity-50'}`}
                      >
                        Compare Heatmaps
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* STATISTICS TAB */}
          {activeTab === 'STATISTICS' && (
            <motion.div 
              key="stats"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl mx-auto flex flex-col gap-10 w-full"
            >
              <div className="glass-panel rounded-3xl p-6 md:p-10 shadow-xl relative overflow-hidden">
                <div className="flex justify-between items-center mb-8 relative z-10">
                  <h3 className="text-2xl font-display font-black text-emerald-500 uppercase tracking-tight">{homeTeam}</h3>
                  <div className="bg-slate-100 dark:bg-zinc-900 p-3 rounded-full border border-slate-200 dark:border-zinc-800">
                    <Activity size={20} className="text-slate-500 dark:text-zinc-400" />
                  </div>
                  <h3 className="text-2xl font-display font-black text-cyan-400 uppercase tracking-tight">{awayTeam}</h3>
                </div>
                
                <div className="flex flex-col gap-8 relative z-10">
                  {stats.length === 0 ? (
                    <div className="text-center text-zinc-500 font-mono py-10 text-sm">
                      Match statistics are not available for this match yet.
                    </div>
                  ) : stats.map((stat, i) => (
                    <div key={i} className="flex flex-col gap-2">
                      <div className="flex justify-between items-end text-xs font-mono font-bold uppercase tracking-wider">
                        <span className="text-emerald-500 font-display text-lg leading-none">{stat.home}</span>
                        <span className="text-slate-500 dark:text-zinc-400 text-[11px] tracking-widest">{stat.label}</span>
                        <span className="text-cyan-400 font-display text-lg leading-none">{stat.away}</span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-zinc-900 rounded-full h-3 flex overflow-hidden shadow-inner border border-slate-300 dark:border-zinc-800">
                        <motion.div 
                          initial={{ width: 0 }} 
                          animate={{ width: `${stat.homePct}%` }} 
                          transition={{ duration: 1.2, ease: "easeOut", delay: i * 0.08 }}
                          className="bg-emerald-500 h-full rounded-r-md" 
                        />
                        <motion.div 
                          initial={{ width: 0 }} 
                          animate={{ width: `${stat.awayPct}%` }} 
                          transition={{ duration: 1.2, ease: "easeOut", delay: i * 0.08 }}
                          className="bg-cyan-400 h-full rounded-l-md" 
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* COMPARE PLAYERS TAB */}
          {activeTab === 'COMPARE PLAYERS' && (
            <motion.div 
              key="compare"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col gap-8 w-full"
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-2xl font-display font-black text-slate-900 dark:text-white uppercase tracking-tight">Spatial Comparison</h3>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setActiveTab('LINEUPS & SQUADS')}
                    className="px-4 py-2 bg-slate-100 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-white text-xs font-mono font-bold rounded-xl hover:border-emerald-500 transition-colors tracking-wider uppercase shadow-sm"
                  >
                    Select Players
                  </button>
                  {matchMeta?.spatialAvailable === false && (
                <div className="glass-panel border border-cyan-500/20 rounded-2xl p-4 text-xs font-mono text-cyan-300/80">
                  Spatial pitch heatmaps are available for historical archive matches (2014–2025). Live and current-season matches display events, lineups, and box-score stats.
                </div>
              )}

              {selectedPlayers.length > 0 && matchMeta?.spatialAvailable !== false && (
                    <button onClick={clearAll} className="px-4 py-2 bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-mono font-bold rounded-xl hover:bg-red-500 hover:text-white transition-colors tracking-wider uppercase shadow-sm">
                      Clear All
                    </button>
                  )}
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {selectedPlayers.length === 0 ? (
                  <div className="col-span-full py-20 flex flex-col items-center justify-center glass-panel rounded-3xl text-center p-6">
                    <User size={56} className="text-slate-400 dark:text-zinc-600 mb-4" />
                    <h4 className="text-2xl font-display font-black text-slate-900 dark:text-white uppercase tracking-tight">No Players Selected</h4>
                    <p className="text-slate-500 dark:text-zinc-400 mt-2 mb-6 text-xs font-mono max-w-md">Return to the Lineups tab and select up to 4 players to visualize side-by-side spatial KDE heatmaps.</p>
                    <button 
                      onClick={() => setActiveTab('LINEUPS & SQUADS')}
                      className="px-6 py-3 bg-emerald-500 text-white rounded-xl font-mono font-bold uppercase tracking-wider text-xs hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/25"
                    >
                      Pick From Lineup
                    </button>
                  </div>
                ) : (
                  selectedPlayers.map((player) => (
                    <div key={player.id} className="glass-card rounded-2xl p-6 flex flex-col items-center relative overflow-hidden group shadow-md">
                      <div className={`absolute top-0 left-0 w-full h-1 ${player.team === homeTeam ? 'bg-emerald-500' : 'bg-cyan-400'}`}></div>
                      <div className="w-20 h-20 bg-slate-100 dark:bg-zinc-900 rounded-full mb-4 flex items-center justify-center text-slate-900 dark:text-white shadow-inner border border-slate-200 dark:border-zinc-800 font-display font-black text-3xl">
                        {player.num}
                      </div>
                      <h4 className="font-display font-bold text-lg text-slate-900 dark:text-white text-center mb-1 line-clamp-1">{player.name}</h4>
                      <span className={`text-[10px] font-mono font-bold uppercase tracking-widest px-2.5 py-0.5 rounded ${player.team === homeTeam ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30' : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30'}`}>
                        {player.team}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {matchMeta?.spatialAvailable === false && (
                <div className="glass-panel border border-cyan-500/20 rounded-2xl p-4 text-xs font-mono text-cyan-300/80">
                  Spatial pitch heatmaps are available for historical archive matches (2014–2025). Live and current-season matches display events, lineups, and box-score stats.
                </div>
              )}

              {selectedPlayers.length > 0 && matchMeta?.spatialAvailable !== false && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
                  {selectedPlayers.map(player => (
                    <div key={`spatial-${player.id}`} className="flex flex-col glass-panel rounded-2xl overflow-visible relative shadow-md p-3">
                      {/* Player label overlay */}
                      <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
                        <div className="bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-lg flex items-center gap-2 border border-white/10 shadow-lg">
                          <span className="text-[10px] font-mono font-bold text-white/90 uppercase tracking-wider leading-none">
                            {player.name}
                          </span>
                          {player.position && (
                            <span className="text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded"
                              style={{ background: player.team === homeTeam ? 'rgba(16,185,129,0.25)' : 'rgba(34,211,238,0.20)', color: player.team === homeTeam ? '#34d399' : '#22d3ee', border: `1px solid ${player.team === homeTeam ? 'rgba(52,211,153,0.35)' : 'rgba(34,211,238,0.30)'}` }}>
                              {player.position}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="w-full">
                        <SpatialPitchContainer
                          matchId={id}
                          filterPlayerId={player.id}
                          playerPosition={player.position}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
