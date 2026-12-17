import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, AlertTriangle, Zap, MapPin, Users, UserCheck, UserPlus } from 'lucide-react';
import { useTeamData } from '../hooks/useTeamData';
import apiClient from '../api/axios';

export default function TeamDetail() {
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
  const [activeTab, setActiveTab] = useState('SQUAD');
  const [following, setFollowing] = useState(false);
  const [scoreboard, setScoreboard] = useState(null);
  
  const { data, loading, error, isQuotaExhausted, season, changeSeason, isCurrentSeason } = useTeamData(id);

  const getLeagueSlug = (country) => {
    const map = {
      'England': 'eng.1',
      'Spain': 'esp.1',
      'Germany': 'ger.1',
      'Italy': 'ita.1',
      'France': 'fra.1',
    };
    return map[country] || 'eng.1';
  };

  useEffect(() => {
    if (!isCurrentSeason || !data?.team) return;
    const slug = getLeagueSlug(data.team.country);
    apiClient.get(`/espn/scoreboard/${slug}`)
      .then(res => {
        const matches = res.data?.data?.matches || [];
        const teamNameFull = (data.team.name || '').toLowerCase().trim();
        // Use full team name matching, not first-word matching
        // This prevents "Real Madrid" from matching "Real Betis" or "Real Sociedad"
        const teamMatches = matches.filter(m => {
          const homeName = (m.home_team?.name || '').toLowerCase();
          const awayName = (m.away_team?.name || '').toLowerCase();
          // Check if team name contains the full name or vice versa
          return homeName.includes(teamNameFull) || teamNameFull.includes(homeName) ||
                 awayName.includes(teamNameFull) || teamNameFull.includes(awayName);
        });
        setScoreboard(teamMatches.length > 0 ? teamMatches : matches.slice(0, 3));
      })
      .catch(() => {});
  }, [isCurrentSeason, data?.team?.name, data?.team?.country]);

  if (loading) {
    return (
      <div className="w-full h-[60vh] flex flex-col items-center justify-center font-mono uppercase tracking-wider text-emerald-500 font-bold">
        <div className="w-10 h-10 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        Loading Team Profile...
      </div>
    );
  }

  if (isQuotaExhausted) {
    return (
      <div className="w-full h-[60vh] flex flex-col items-center justify-center font-sans font-bold text-center px-4">
        <AlertTriangle size={48} className="text-amber-500 mb-4" />
        <h2 className="text-2xl text-slate-900 dark:text-white uppercase tracking-tight mb-2">Quota Limit Reached</h2>
        <p className="text-slate-500 dark:text-zinc-400 max-w-md text-xs font-mono">The daily API request limit has been reached for fresh fetches.</p>
      </div>
    );
  }

  if (error || !data?.team) {
    return (
      <div className="w-full h-[60vh] flex items-center justify-center font-mono font-bold text-red-500 uppercase tracking-wider text-center px-4">
        {error || 'Team profile not found'}
      </div>
    );
  }

  const { team, squad } = data;
  const venue = team?.venue;

  const squadByPos = squad.reduce((acc, player) => {
    const pos = player.position || 'Unknown';
    if (!acc[pos]) acc[pos] = [];
    acc[pos].push(player);
    return acc;
  }, {});

  const positionOrder = ['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'];
  const teamColor = team?.primary_color || '#10b981';

  return (
    <motion.div 
      initial="hidden" 
      animate="show" 
      variants={containerVariants}
      className="w-full flex flex-col p-6 md:p-12 pt-28 max-w-7xl mx-auto font-sans transition-colors duration-200"
    >
      
      {/* Hero Banner */}
      <motion.div 
        variants={itemVariants} 
        className="w-full relative overflow-hidden flex flex-col lg:flex-row items-center justify-between px-8 py-10 lg:py-12 rounded-3xl mb-8 shadow-sm border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121212]"
        style={{
          background: `linear-gradient(135deg, ${teamColor}22 0%, rgba(18,18,18,0.05) 100%)`
        }}
      >
        <div className="flex flex-col lg:flex-row items-center lg:items-start gap-6 z-10 text-center lg:text-left">
          <div className="w-28 h-28 lg:w-32 lg:h-32 bg-slate-50 dark:bg-[#0a0a0a] rounded-2xl p-3 shadow-sm border border-slate-200 dark:border-zinc-800 shrink-0 flex items-center justify-center">
            <img src={team?.logo || `https://api.dicebear.com/7.x/shapes/svg?seed=${team?.name}`} alt="Club Logo" className="w-full h-full object-contain" />
          </div>
          <div className="flex flex-col text-slate-900 dark:text-white justify-center">
            <h1 className="text-3xl lg:text-5xl font-extrabold font-display tracking-tight uppercase mb-1">{team?.name}</h1>
            <p className="text-slate-500 dark:text-zinc-400 font-semibold tracking-wider text-xs mb-2 uppercase">{team?.country}</p>
            {venue?.name && (
              <p className="text-slate-500 dark:text-zinc-400 text-xs mb-5 flex items-center justify-center lg:justify-start gap-1.5 font-medium">
                <MapPin size={14} className="text-emerald-500" /> {venue.name}{venue.capacity ? ` (${venue.capacity.toLocaleString()} seats)` : ''}
              </p>
            )}
            
            <div className="flex items-center justify-center lg:justify-start gap-3">
              <button 
                onClick={() => setFollowing(!following)}
                className={`px-5 py-2.5 text-xs font-semibold transition-all rounded-xl flex items-center gap-2 shadow-sm uppercase tracking-wider ${
                  following 
                    ? 'bg-slate-200 dark:bg-zinc-800 text-slate-900 dark:text-white' 
                    : 'bg-emerald-500 text-white hover:bg-emerald-600'
                }`}
              >
                {following ? <UserCheck size={14} /> : <UserPlus size={14} />}
                <span>{following ? 'Following' : 'Follow Club'}</span>
              </button>
              {isCurrentSeason && (
                <span className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-semibold px-3.5 py-2.5 rounded-xl text-xs uppercase tracking-wider">
                  <Zap size={13} className="animate-pulse" />
                  Live Sync
                </span>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Season Selector */}
      <motion.div variants={itemVariants} className="w-full flex justify-end mb-6 z-30">
        <div className="relative">
          <select 
            value={season}
            onChange={(e) => changeSeason(e.target.value)}
            className="appearance-none bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white font-semibold uppercase tracking-wider px-5 py-2.5 pr-10 rounded-xl focus:outline-none focus:border-emerald-500 cursor-pointer text-xs shadow-sm"
          >
            {Array.from({ length: 13 }, (_, i) => 2014 + i).map(y => (
              <option key={y} value={y}>{y}/{String(y + 1).slice(2)} Season</option>
            ))}
          </select>
          <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 dark:text-zinc-500" />
        </div>
      </motion.div>

      {/* Tabs */}
      <motion.div variants={itemVariants} className="w-full bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-2 mb-8 flex overflow-x-auto no-scrollbar shadow-sm sticky top-24 z-40">
        <div className="flex gap-2">
          {['SQUAD', 'NEXT MATCHES'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
                activeTab === tab 
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' 
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Content Area */}
      <motion.div variants={itemVariants} className="w-full">
        <AnimatePresence mode="wait">
          {activeTab === 'SQUAD' && (
            <motion.div 
              key="squad"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col gap-10"
            >
              {(!squad || squad.length === 0) ? (
                <div className="text-center py-20 text-slate-500 dark:text-zinc-400 bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-3xl p-8">
                  <Users className="mx-auto text-slate-400 dark:text-zinc-500 mb-3" size={40} />
                  <p className="font-display font-bold text-lg uppercase tracking-wider text-slate-900 dark:text-white">No Squad Data Available</p>
                  <p className="text-xs font-medium mt-1">Try selecting a historical season from the dropdown above.</p>
                </div>
              ) : (
                positionOrder.map(pos => {
                  const players = squadByPos[pos] || [];
                  if (players.length === 0) return null;
                  
                  return (
                    <div key={pos} className="flex flex-col gap-4">
                      <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-2">
                        <h3 className="text-xl font-bold font-display text-slate-900 dark:text-white uppercase tracking-tight">{pos}s</h3>
                        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase">{players.length} Players</span>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {players.map(player => (
                          <Link to={player.source === 'espn' ? '#' : `/player/${player.id}`} key={player.id || player.name}>
                            <div className="bg-white dark:bg-[#121212] hover:bg-slate-50 dark:hover:bg-[#18181b] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between group cursor-pointer hover:border-emerald-500 transition-all h-full shadow-sm relative overflow-hidden">
                              <div className="flex justify-between items-start">
                                <div className="flex flex-col min-w-0 pr-2">
                                  <span className="text-sm font-bold text-slate-900 dark:text-white uppercase leading-tight group-hover:text-emerald-500 transition-colors truncate" title={player.name}>{player.name}</span>
                                  <div className="flex items-center gap-2 mt-1.5">
                                    {player.flag ? (
                                      <img src={player.flag} alt="" className="w-4 h-3 rounded object-cover" />
                                    ) : null}
                                    <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate">{player.nationality || team?.name}</span>
                                  </div>
                                </div>
                                
                                <div className="w-9 h-9 flex flex-col items-center justify-center bg-slate-100 dark:bg-[#0a0a0a] border border-slate-200 dark:border-zinc-800 rounded-xl shrink-0">
                                  <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 leading-none">{player.number || '-'}</span>
                                </div>
                              </div>

                              {/* Season Stats Row */}
                              {player.season_stats && player.season_stats.appearances > 0 && (
                                <div className="flex gap-2 mt-3 flex-wrap font-mono">
                                  <span className="text-[10px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 px-2 py-0.5 rounded">
                                    {player.season_stats.appearances} APP
                                  </span>
                                  {player.season_stats.goals > 0 && (
                                    <span className="text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded">
                                      {player.season_stats.goals} G
                                    </span>
                                  )}
                                  {player.season_stats.assists > 0 && (
                                    <span className="text-[10px] font-bold bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 px-2 py-0.5 rounded">
                                      {player.season_stats.assists} A
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="flex items-end justify-between mt-4">
                                <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">Age: {player.age || 'N/A'}</span>
                                <img 
                                  src={player.photo || `https://api.dicebear.com/7.x/initials/svg?seed=${player.name}`} 
                                  alt="" 
                                  className="w-12 h-12 bg-slate-100 dark:bg-[#0a0a0a] rounded-xl border border-slate-200 dark:border-zinc-800 object-cover group-hover:border-emerald-500 transition-colors" 
                                />
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </motion.div>
          )}

          {activeTab === 'NEXT MATCHES' && (
            <motion.div
              key="next-matches"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col gap-4"
            >
              {scoreboard && scoreboard.length > 0 ? (
                scoreboard.map((match, idx) => (
                  <div key={match.id || idx} className="bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-4 flex-1">
                      <img src={match.home_team?.logo} alt="" className="w-10 h-10 rounded-xl bg-white p-1 border border-slate-200 dark:border-zinc-800 object-contain" />
                      <span className="font-bold text-slate-900 dark:text-white uppercase text-sm">{match.home_team?.short_name || match.home_team?.name}</span>
                    </div>
                    
                    <div className="flex flex-col items-center px-6">
                      <span className="text-2xl font-bold text-emerald-500">{match.home_team?.score ?? '-'} - {match.away_team?.score ?? '-'}</span>
                      <span className="text-xs font-medium text-slate-400 uppercase">{match.status?.short_detail || 'Scheduled'}</span>
                    </div>

                    <div className="flex items-center gap-4 flex-1 justify-end">
                      <span className="font-bold text-slate-900 dark:text-white uppercase text-sm">{match.away_team?.short_name || match.away_team?.name}</span>
                      <img src={match.away_team?.logo} alt="" className="w-10 h-10 rounded-xl bg-white p-1 border border-slate-200 dark:border-zinc-800 object-contain" />
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-20 text-slate-400 dark:text-zinc-500 text-xs font-medium bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-3xl">
                  No upcoming scoreboard matches available
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
