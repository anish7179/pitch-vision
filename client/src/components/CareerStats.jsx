import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Activity } from 'lucide-react';

export default function CareerStats({ playerId }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/football/player/${playerId}/history`)
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          const mapped = data.data.map(c => ({
            season: c.season_id || c.season,
            club: c.team_name || c.club,
            appearances: c.appearances,
            goals: c.goals,
            assists: c.assists,
            minutes: c.minutes_played || c.minutes || 0,
          }));
          setHistory(mapped);
        } else {
          setError(data.message || 'Failed to load historical data');
        }
        setLoading(false);
      })
      .catch(err => {
        console.error('Error fetching player history:', err);
        setError('Error loading historical data');
        setLoading(false);
      });
  }, [playerId]);

  if (loading) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[250px] glass-panel rounded-3xl p-8">
        <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-slate-500 dark:text-zinc-400 font-mono font-bold uppercase tracking-widest text-xs">Loading Career History...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[250px] glass-panel rounded-3xl p-8 text-center">
        <Activity className="text-red-500 mb-4" size={40} />
        <p className="text-red-500 font-mono font-bold uppercase tracking-widest text-xs">{error}</p>
      </div>
    );
  }

  if (!history || history.length === 0) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[250px] glass-panel rounded-3xl p-8 text-center">
        <Activity className="text-slate-400 dark:text-zinc-600 mb-4" size={40} />
        <p className="text-slate-500 dark:text-zinc-400 font-mono font-bold uppercase tracking-widest text-xs">
          No historical transfer or season records available
        </p>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full glass-panel rounded-3xl overflow-hidden shadow-xl"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-100/80 dark:bg-zinc-950/80 border-b border-slate-200 dark:border-zinc-800">
            <tr className="text-slate-500 dark:text-zinc-400 font-mono uppercase tracking-widest text-[11px]">
              <th className="py-4 px-6 font-bold">Season</th>
              <th className="py-4 px-6 font-bold">Club</th>
              <th className="py-4 px-6 font-bold text-center">Apps</th>
              <th className="py-4 px-6 font-bold text-center">Goals</th>
              <th className="py-4 px-6 font-bold text-center">Assists</th>
              <th className="py-4 px-6 font-bold text-center">Minutes</th>
            </tr>
          </thead>
          <tbody className="text-slate-900 dark:text-white font-medium text-xs font-mono">
            {history.map((stat, idx) => (
              <tr key={idx} className="border-b border-slate-200/60 dark:border-zinc-800/40 hover:bg-slate-100/50 dark:hover:bg-zinc-900/50 transition-colors">
                <td className="py-4 px-6 font-bold text-slate-500 dark:text-zinc-400">{stat.season}</td>
                <td className="py-4 px-6 font-display font-bold text-sm">{stat.club}</td>
                <td className="py-4 px-6 text-center">{stat.appearances}</td>
                <td className="py-4 px-6 text-center text-emerald-500 font-bold">{stat.goals}</td>
                <td className="py-4 px-6 text-center">{stat.assists}</td>
                <td className="py-4 px-6 text-center text-slate-400 dark:text-zinc-500">{stat.minutes}'</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
