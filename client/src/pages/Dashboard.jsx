import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/axios';
import { Activity, LogOut, Zap, ChevronRight, Shield, Calendar, User, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { motion } from 'framer-motion';

const LEAGUES = [
  { slug: 'eng.1', name: 'Premier League' },
  { slug: 'esp.1', name: 'La Liga' },
  { slug: 'ger.1', name: 'Bundesliga' },
  { slug: 'ita.1', name: 'Serie A' },
  { slug: 'fra.1', name: 'Ligue 1' },
];

const Dashboard = () => {
  const [scoreboard, setScoreboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLeague, setSelectedLeague] = useState('eng.1');
  const { logout, user } = useAuth();

  useEffect(() => {
    const fetchScoreboard = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await apiClient.get(`/espn/scoreboard/${selectedLeague}`);
        if (response.data.success) {
          setScoreboard(response.data.data?.matches || []);
        }
      } catch (err) {
        setError('Failed to fetch live matches. ESPN may be temporarily unavailable.');
        setScoreboard([]);
      } finally {
        setLoading(false);
      }
    };

    fetchScoreboard();
    const intervalId = setInterval(fetchScoreboard, 60000);
    return () => clearInterval(intervalId);
  }, [selectedLeague]);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.08 } }
  };
  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={containerVariants}
      className="w-full flex flex-col p-6 md:p-12 transition-colors duration-200 font-sans max-w-7xl mx-auto"
    >
      <div className="w-full flex flex-col gap-8 mt-12">

        {/* Header */}
        <motion.div variants={itemVariants} className="bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 flex flex-col md:flex-row justify-between items-center gap-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Activity size={24} />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold font-display text-slate-900 dark:text-white uppercase tracking-tight">Dashboard</h1>
              <p className="text-slate-500 dark:text-zinc-400 font-medium tracking-wider uppercase text-xs mt-1 flex items-center gap-2">
                <Zap size={13} className="text-emerald-500 animate-pulse" />
                Live scores powered by ESPN
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {user && <span className="text-slate-600 dark:text-zinc-400 font-semibold text-sm">{user.name}</span>}
            <button
              onClick={logout}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:text-red-500 font-semibold text-xs uppercase tracking-wider rounded-xl transition-colors"
            >
              <LogOut size={15} /> Logout
            </button>
          </div>
        </motion.div>

        {/* League Tabs */}
        <motion.div variants={itemVariants} className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {LEAGUES.map(league => (
            <button
              key={league.slug}
              onClick={() => setSelectedLeague(league.slug)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all whitespace-nowrap border ${
                selectedLeague === league.slug
                  ? 'bg-emerald-500 text-white border-emerald-500 shadow-md shadow-emerald-500/20'
                  : 'bg-white dark:bg-[#121212] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:border-emerald-500 hover:text-emerald-500'
              }`}
            >
              <Globe size={14} />
              <span>{league.name}</span>
            </button>
          ))}
        </motion.div>

        {/* Scoreboard */}
        <motion.div variants={itemVariants}>
          <div className="flex items-center gap-3 mb-6">
            <Activity className="text-emerald-500" size={20} />
            <h2 className="text-2xl font-extrabold font-display text-slate-900 dark:text-white uppercase tracking-tight">
              Today's Matches
            </h2>
            <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold px-3 py-1 rounded text-[10px] uppercase tracking-wider ml-2">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
              LIVE
            </div>
          </div>

          {loading && (
            <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl">
              <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
              <span className="text-slate-500 dark:text-zinc-400 font-semibold tracking-wider uppercase text-xs">Fetching live data...</span>
            </div>
          )}

          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-6 text-red-600 dark:text-red-400 font-semibold text-xs uppercase tracking-wider text-center">
              {error}
            </div>
          )}

          {!loading && !error && scoreboard.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl text-slate-500 dark:text-zinc-400">
              <Calendar className="text-slate-400 dark:text-zinc-500 mb-3" size={40} />
              <p className="font-display font-bold text-lg uppercase tracking-wider text-slate-900 dark:text-white">No Matches Today</p>
              <p className="text-xs mt-1">Check back on a match day for live scores.</p>
            </div>
          )}

          {!loading && !error && scoreboard.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {scoreboard.map((match) => (
                <div
                  key={match.id}
                  className={`bg-white dark:bg-[#121212] border rounded-2xl p-6 flex flex-col gap-4 transition-all hover:shadow-md ${
                    match.status?.state === 'in'
                      ? 'border-emerald-500 shadow-emerald-500/10 shadow-md'
                      : 'border-slate-200 dark:border-zinc-800 hover:border-emerald-500'
                  }`}
                >
                  {/* Status Bar */}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">
                      {match.venue || 'TBD'}
                    </span>
                    {match.status?.state === 'in' ? (
                      <span className="flex items-center gap-1 text-emerald-500 font-semibold text-xs uppercase tracking-wider">
                        <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
                        {match.status.clock}
                      </span>
                    ) : match.status?.state === 'post' ? (
                      <span className="text-slate-500 font-semibold text-xs uppercase tracking-wider">FT</span>
                    ) : (
                      <span className="text-slate-400 dark:text-zinc-500 font-semibold text-[10px] uppercase tracking-wider">{match.status?.short_detail}</span>
                    )}
                  </div>

                  {/* Teams & Score */}
                  <div className="flex items-center justify-between gap-3">
                    {/* Home */}
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <img src={match.home_team?.logo} alt="" className="w-9 h-9 rounded-full bg-white p-1 border border-slate-200 dark:border-zinc-700 object-contain shrink-0" />
                      <span className={`font-bold text-xs uppercase tracking-tight truncate ${match.home_team?.winner ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-zinc-400'}`}>
                        {match.home_team?.abbreviation || match.home_team?.short_name}
                      </span>
                    </div>

                    {/* Score */}
                    <div className="flex items-center gap-1 shrink-0">
                      {match.status?.state !== 'pre' ? (
                        <>
                          <span className={`text-xl font-bold font-mono ${match.status?.state === 'in' ? 'text-emerald-500' : 'text-slate-900 dark:text-white'}`}>
                            {match.home_team?.score}
                          </span>
                          <span className="text-slate-400 dark:text-zinc-600 font-semibold mx-1">-</span>
                          <span className={`text-xl font-bold font-mono ${match.status?.state === 'in' ? 'text-emerald-500' : 'text-slate-900 dark:text-white'}`}>
                            {match.away_team?.score}
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400 dark:text-zinc-600 font-semibold text-xs">VS</span>
                      )}
                    </div>

                    {/* Away */}
                    <div className="flex items-center gap-3 flex-1 justify-end min-w-0">
                      <span className={`font-bold text-xs uppercase tracking-tight truncate ${match.away_team?.winner ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-zinc-400'}`}>
                        {match.away_team?.abbreviation || match.away_team?.short_name}
                      </span>
                      <img src={match.away_team?.logo} alt="" className="w-9 h-9 rounded-full bg-white p-1 border border-slate-200 dark:border-zinc-700 object-contain shrink-0" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Quick Links */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4">
          {[
            { to: '/teams', icon: <Shield size={20} className="text-emerald-500" />, label: 'Teams', desc: 'Browse club profiles & squads' },
            { to: '/matches', icon: <Calendar size={20} className="text-emerald-500" />, label: 'Matches', desc: 'Spatial historical dataset' },
            { to: '/players', icon: <User size={20} className="text-emerald-500" />, label: 'Players', desc: 'Scout player metrics & heatmaps' },
          ].map(link => (
            <Link key={link.to} to={link.to} className="bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 flex items-center gap-4 hover:border-emerald-500 hover:shadow-md transition-all group">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                {link.icon}
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-tight text-sm group-hover:text-emerald-500 transition-colors">{link.label}</h3>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">{link.desc}</p>
              </div>
              <ChevronRight size={18} className="text-slate-400 dark:text-zinc-600 group-hover:text-emerald-500 transition-colors" />
            </Link>
          ))}
        </motion.div>
      </div>
    </motion.div>
  );
};

export default Dashboard;
