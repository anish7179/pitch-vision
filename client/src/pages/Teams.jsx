import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/axios';
import { useApi } from '../hooks/useApi';
import { Search, ChevronRight, Zap, Shield } from 'lucide-react';

const COMPETITIONS = [
  { id: 'GB1', espn: 'eng.1', name: 'Premier League', country: 'England' },
  { id: 'ES1', espn: 'esp.1', name: 'La Liga', country: 'Spain' },
  { id: 'L1',  espn: 'ger.1', name: 'Bundesliga', country: 'Germany' },
  { id: 'IT1', espn: 'ita.1', name: 'Serie A', country: 'Italy' },
  { id: 'FR1', espn: 'fra.1', name: 'Ligue 1', country: 'France' },
];

const currentYear = new Date().getFullYear();

const SEASONS = Array.from({ length: 13 }, (_, i) => {
  const y = 2014 + i;
  return { value: String(y), label: `${y}/${String(y + 1).slice(2)}` };
});

export default function Teams() {
  const [compFilter, setCompFilter] = useState('GB1');
  const [seasonFilter, setSeasonFilter] = useState(String(currentYear));
  const [searchTerm, setSearchTerm] = useState('');
  const [espnTeams, setEspnTeams] = useState([]);
  const [espnLoading, setEspnLoading] = useState(false);

  const isCurrentSeason = parseInt(seasonFilter, 10) >= currentYear - 1;
  const comp = COMPETITIONS.find(c => c.id === compFilter);

  useEffect(() => {
    if (!isCurrentSeason || !comp?.espn) {
      setEspnTeams([]);
      return;
    }

    setEspnLoading(true);
    apiClient.get(`/espn/teams/${comp.espn}`)
      .then(res => {
        setEspnTeams(res.data?.data || []);
      })
      .catch(() => setEspnTeams([]))
      .finally(() => setEspnLoading(false));
  }, [comp?.espn, isCurrentSeason]);

  const { data: standings, loading: v2Loading } = useApi(
    !isCurrentSeason ? `/football/standings?comp=${compFilter}&season=${seasonFilter}` : null,
    { compFilter, seasonFilter, isCurrentSeason }
  );

  const allTeams = useMemo(() => {
    if (isCurrentSeason && espnTeams.length > 0) {
      return espnTeams.map((t, idx) => ({
        team_id: t.slug || t.espn_id,
        espn_id: t.espn_id,
        name: t.short_name || t.name,
        full_name: t.name,
        logo: t.logo,
        color: t.color,
        position: idx + 1,
        points: null,
        source: 'espn',
      }));
    }
    return Array.isArray(standings) ? standings : [];
  }, [isCurrentSeason, espnTeams, standings]);

  const loading = isCurrentSeason ? espnLoading : v2Loading;

  const teams = searchTerm
    ? allTeams.filter(t =>
        (t.full_name || t.name || '').toLowerCase().includes(searchTerm.toLowerCase())
      )
    : allTeams;

  const compName = comp?.name || compFilter;

  return (
    <div className="w-full min-h-screen pt-28 px-6 md:px-12 pb-20 max-w-7xl mx-auto transition-colors duration-200">
      <div className="flex flex-col gap-8">
        
        {/* Header Banner */}
        <div className="bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 md:p-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Shield size={15} className="text-emerald-500" />
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Club Directory</span>
            </div>
            <h1 className="text-2xl md:text-4xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
              Club Profiles & Squads
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 font-medium max-w-xl">
              Browse rosters, active squads, and standings for European football clubs
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {isCurrentSeason && (
              <span className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-semibold px-4 py-2.5 rounded-xl text-xs">
                <Zap size={13} className="animate-pulse" /> Live ESPN Roster
              </span>
            )}
            <select
              value={compFilter}
              onChange={(e) => setCompFilter(e.target.value)}
              className="bg-slate-50 dark:bg-[#0a0a0a] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 rounded-xl px-4 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer shadow-sm"
            >
              {COMPETITIONS.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={seasonFilter}
              onChange={(e) => setSeasonFilter(e.target.value)}
              className="bg-slate-50 dark:bg-[#0a0a0a] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 rounded-xl px-4 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer shadow-sm"
            >
              {SEASONS.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>
        
        {/* Search Bar */}
        <div className="relative w-full max-w-md">
          <input 
            type="text" 
            placeholder="Search club by name..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121212] text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-emerald-500 transition-colors placeholder-slate-400 dark:placeholder-zinc-500 shadow-sm"
          />
          <Search className="absolute left-4 top-3.5 text-slate-400 dark:text-zinc-500" size={15} />
        </div>
        
        {/* Teams Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-slate-500 dark:text-zinc-400 text-xs font-medium">Loading {compName} clubs...</span>
          </div>
        ) : teams.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-[#121212] border border-slate-200 dark:border-zinc-800 rounded-2xl text-center p-8">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              {searchTerm ? `No clubs matching "${searchTerm}"` : 'No clubs found'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
            {teams.map((team) => (
              <Link key={team.team_id || team.espn_id} to={`/team/${team.team_id}`} className="bg-white dark:bg-[#121212] hover:bg-slate-50 dark:hover:bg-[#18181b] border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 rounded-2xl p-6 flex flex-col items-center justify-between gap-4 transition-all cursor-pointer group shadow-sm hover:shadow-md">
                
                {/* Crest Box */}
                <div className="w-16 h-16 bg-slate-50 dark:bg-[#0a0a0a] rounded-xl flex items-center justify-center border border-slate-200 dark:border-zinc-800 p-2.5 group-hover:scale-105 transition-transform">
                  {team.logo ? (
                    <img src={team.logo} alt="" className="w-full h-full object-contain filter drop-shadow" />
                  ) : (
                    <img src={`https://api.dicebear.com/7.x/shapes/svg?seed=${team.name}`} alt="" className="w-9 h-9" />
                  )}
                </div>
                
                {/* Team Info */}
                <div className="text-center w-full">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm group-hover:text-emerald-500 transition-colors line-clamp-1">
                    {team.full_name || team.name}
                  </h3>
                  
                  <div className="flex items-center justify-center gap-1 mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>View Roster</span>
                    <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
