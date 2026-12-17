import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronDown, AlertTriangle, Shield, Activity, Target, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import { usePlayerProfile } from '../hooks/usePlayerProfile';
import CareerStats from '../components/CareerStats';

export default function PlayerDetail() {
  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.08 } }
  };
  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 280, damping: 22 } }
  };

  const { id } = useParams();
  const [following, setFollowing] = useState(false);

  // Season selector: 2014/15 → 2026/27 (newest first)
  const seasonOptions = Array.from({ length: 13 }, (_, i) => {
    const y = 2026 - i;
    return { value: y, label: `${y}/${String(y + 1).slice(2)}` };
  });

  const { data, loading, error, isQuotaExhausted, season, changeSeason } = usePlayerProfile(id, 2026);

  if (loading) {
    return (
      <div className="w-full h-[60vh] flex flex-col items-center justify-center font-mono uppercase tracking-wider text-emerald-500 font-bold">
        <div className="w-10 h-10 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        Scouting Player Profile...
      </div>
    );
  }

  if (isQuotaExhausted) {
    return (
      <div className="w-full h-[60vh] flex flex-col items-center justify-center font-sans font-bold text-center px-4">
        <AlertTriangle size={48} className="text-amber-500 mb-4" />
        <h2 className="text-2xl text-slate-900 dark:text-white uppercase tracking-tight mb-2">Quota Limit Reached</h2>
        <p className="text-slate-500 dark:text-zinc-400 max-w-md text-xs font-mono">Historical API quota limit reached. Fresh fetch paused until tomorrow.</p>
      </div>
    );
  }

  if (error || !data?.player) {
    return (
      <div className="w-full h-[60vh] flex items-center justify-center font-mono font-bold text-red-500 uppercase tracking-wider text-center px-4">
        {error || 'Player profile not found'}
      </div>
    );
  }

  const { player, statistics } = data;
  const primaryStats = statistics && statistics.length > 0 ? statistics[0] : null;
  const team = primaryStats?.team;
  const games = primaryStats?.games;
  const goals = primaryStats?.goals;

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={containerVariants}
      className="w-full flex flex-col p-6 md:p-12 pt-28 max-w-7xl mx-auto font-sans transition-colors duration-200"
    >
      <div className="w-full flex flex-col gap-8">

        {/* Hero Banner */}
        <motion.div variants={itemVariants} className="w-full bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-3xl p-8 md:p-10 shadow-sm relative overflow-hidden">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8 relative z-10">
            <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
              <div className="w-28 h-28 md:w-32 md:h-32 bg-slate-50 dark:bg-[#0a0a0a] rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden shadow-sm shrink-0 p-1">
                <img
                  src={player.photo || `https://api.dicebear.com/7.x/initials/svg?seed=${player.name}`}
                  alt={player.name}
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-3 py-1 rounded-md">
                    {games?.position || player.position || 'Forward'}
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 px-3 py-1 rounded-md">
                    {player.nationality || 'Professional'}
                  </span>
                </div>
                <h1 className="text-3xl md:text-5xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white uppercase leading-tight">
                  {player.firstname || ''} <span className="text-emerald-500">{player.lastname || player.name}</span>
                </h1>
                {team && (
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mt-2 flex items-center justify-center md:justify-start gap-2">
                    <Shield size={14} className="text-emerald-500" /> {team.name}
                  </p>
                )}
              </div>
            </div>

            <button
              onClick={() => setFollowing(!following)}
              className={`px-6 py-3 text-xs font-semibold transition-all rounded-xl flex items-center gap-2 shadow-sm uppercase tracking-wider ${
                following ? 'bg-slate-200 dark:bg-zinc-800 text-slate-900 dark:text-white' : 'bg-emerald-500 text-white hover:bg-emerald-600'
              }`}
            >
              {following ? <UserCheck size={15} /> : <UserPlus size={15} />}
              <span>{following ? 'Tracked' : 'Follow Scout'}</span>
            </button>
          </div>
        </motion.div>

        {/* Season Selector */}
        <motion.div variants={itemVariants} className="w-full flex justify-between items-center bg-white dark:bg-[#121212] p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-2">
            <Activity size={15} className="text-emerald-500" /> Season Performance
          </span>
          <div className="relative">
            <select
              value={season}
              onChange={(e) => changeSeason(e.target.value)}
              className="appearance-none bg-slate-50 dark:bg-[#0a0a0a] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white font-semibold uppercase tracking-wider px-4 py-2 pr-8 rounded-xl focus:outline-none focus:border-emerald-500 cursor-pointer text-xs shadow-sm"
            >
              {seasonOptions.map(s => (
                <option key={s.value} value={s.value}>{s.label} Season</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 dark:text-zinc-500" />
          </div>
        </motion.div>

        {/* Profile Metrics */}
        <motion.div variants={itemVariants} className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { label: 'Age',      value: player.age    || 'N/A' },
            { label: 'Height',   value: player.height || 'N/A' },
            { label: 'Weight',   value: player.weight || 'N/A' },
            { label: 'Jersey #', value: games?.number || '-', highlight: true },
          ].map(stat => (
            <div key={stat.label} className={`bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 text-center shadow-sm ${stat.highlight ? 'border-emerald-500/50 bg-emerald-500/5' : ''}`}>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">{stat.label}</p>
              <p className={`text-3xl md:text-4xl font-extrabold font-display mt-2 ${stat.highlight ? 'text-emerald-500' : 'text-slate-900 dark:text-white'}`}>{stat.value}</p>
            </div>
          ))}
        </motion.div>

        {/* Season Key Stats */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center shadow-sm flex flex-col items-center">
            <Activity className="text-slate-400 dark:text-zinc-500 mb-2" size={24} />
            <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2">Appearances</p>
            <p className="text-5xl font-extrabold font-display text-slate-900 dark:text-white">{games?.appearences || 0}</p>
          </div>

          <div className="bg-white dark:bg-[#121212] border border-emerald-500/40 rounded-2xl p-8 text-center shadow-sm bg-emerald-500/5 flex flex-col items-center">
            <Target className="text-emerald-500 mb-2" size={24} />
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-2">Total Goals</p>
            <p className="text-5xl font-extrabold font-display text-emerald-600 dark:text-emerald-400">{goals?.total || 0}</p>
          </div>

          <div className="bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center shadow-sm flex flex-col items-center">
            <Sparkles className="text-cyan-500 mb-2" size={24} />
            <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2">Assists</p>
            <p className="text-5xl font-extrabold font-display text-cyan-500">{goals?.assists || 0}</p>
          </div>
        </motion.div>

        {/* Live-season notice */}
        {season > 2024 && primaryStats && (
          <motion.div variants={itemVariants} className="w-full bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4 flex items-start gap-3">
            <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-300/80 font-medium">
              Stats for {season}/{String(season + 1).slice(2)} are sourced from the live API and update in near real-time. Deep spatial analytics (xG, shot maps) are available only for historical seasons (2014–2024/25).
            </p>
          </motion.div>
        )}

        {/* Career History */}
        <motion.div variants={itemVariants} className="flex flex-col gap-6">
          <h3 className="text-xl font-extrabold font-display text-slate-900 dark:text-white uppercase tracking-tight border-b border-slate-200 dark:border-zinc-800 pb-3">
            Transfer &amp; Career History
          </h3>
          <CareerStats playerId={id} />
        </motion.div>

      </div>
    </motion.div>
  );
}
