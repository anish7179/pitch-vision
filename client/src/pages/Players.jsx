import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/axios';
import { Search, ChevronRight, User } from 'lucide-react';

const FEATURED_PLAYERS = [
  { id: 'p_418560', name: 'Erling Haaland', role: 'Forward', team: 'Manchester City' },
  { id: 'p_581678', name: 'Jude Bellingham', role: 'Midfielder', team: 'Real Madrid' },
  { id: 'p_342229', name: 'Kylian Mbappé', role: 'Forward', team: 'Real Madrid' },
  { id: 'p_371998', name: 'Vinicius Junior', role: 'Forward', team: 'Real Madrid' },
  { id: 'p_88755',  name: 'Kevin De Bruyne', role: 'Midfielder', team: 'Manchester City' },
  { id: 'p_357565', name: 'Rodri', role: 'Midfielder', team: 'Manchester City' },
  { id: 'p_433177', name: 'Bukayo Saka', role: 'Forward', team: 'Arsenal' },
  { id: 'p_132098', name: 'Harry Kane', role: 'Forward', team: 'Bayern Munich' },
];

const COMPETITIONS = [
  { id: 'ALL', name: 'Featured' },
  { id: 'GB1', name: 'Premier League' },
  { id: 'ES1', name: 'La Liga' },
  { id: 'L1',  name: 'Bundesliga' },
  { id: 'IT1', name: 'Serie A' },
  { id: 'FR1', name: 'Ligue 1' },
];

export default function Players() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedComp, setSelectedComp] = useState('ALL');
  const [fetchedPlayers, setFetchedPlayers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (selectedComp === 'ALL') {
      setFetchedPlayers([]);
      return;
    }

    setLoading(true);
    apiClient.get(`/football/standings?comp=${selectedComp}&season=2024`)
      .then(async (res) => {
        const teams = res.data?.data || [];
        const topTeams = teams.slice(0, 4);
        
        const squadPromises = topTeams.map(t =>
          apiClient.get(`/football/teams/${t.team_id || t.id}?season=2024`)
            .then(tr => ({
              teamName: t.name || t.full_name,
              players: tr.data?.data?.squad || []
            }))
            .catch(() => ({ teamName: t.name, players: [] }))
        );

        const results = await Promise.all(squadPromises);
        const allLeaguePlayers = [];

        results.forEach(({ teamName, players }) => {
          players.forEach(p => {
            allLeaguePlayers.push({
              id: p.id || p.player_id,
              name: p.name,
              role: p.position || 'Player',
              team: teamName,
            });
          });
        });

        setFetchedPlayers(allLeaguePlayers);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching league players:', err);
        setLoading(false);
      });
  }, [selectedComp]);

  const displayList = selectedComp === 'ALL' ? FEATURED_PLAYERS : fetchedPlayers;

  const filteredPlayers = searchTerm
    ? displayList.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.team.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.role && p.role.toLowerCase().includes(searchTerm.toLowerCase()))
      )
    : displayList;

  return (
    <div className="w-full min-h-screen bg-[#0b0e14] text-slate-100 font-sans pt-24 px-4 md:px-8 pb-20 max-w-7xl mx-auto">
      <div className="flex flex-col gap-8">
        
        {/* Header Banner */}
        <div className="bg-[#151921] border border-[#222734] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <User size={14} className="text-emerald-500" />
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Scout Engine</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold font-display text-white tracking-tight">
              Player Directory
            </h1>
            <p className="text-sm text-slate-400 mt-1 font-normal max-w-xl">
              Explore player profiles, positioning heatmaps, and spatial metrics
            </p>
          </div>

          <div className="relative w-full max-w-md">
            <input 
              type="text" 
              placeholder="Search player, club, or position..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-[#222734] bg-[#1c222e] text-white text-xs font-medium focus:outline-none focus:border-emerald-500 transition-colors placeholder-slate-500 shadow-sm"
            />
            <Search className="absolute left-4 top-3.5 text-slate-400" size={15} />
          </div>
        </div>

        {/* Competition Filter Pills Bar (Scrollable - No Overflow!) */}
        <div className="bg-[#151921] border border-[#222734] rounded-2xl p-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {COMPETITIONS.map(c => (
            <button
              key={c.id}
              onClick={() => { setSelectedComp(c.id); setSearchTerm(''); }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                selectedComp === c.id
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                  : 'bg-[#1c222e] text-slate-400 hover:text-white border border-[#2a303f]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
        
        {/* Player Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-slate-400 text-xs font-medium">Scouting player profiles...</span>
          </div>
        ) : filteredPlayers.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center bg-[#151921] border border-[#222734] rounded-2xl text-center p-6">
            <p className="text-base font-semibold text-white">No players found</p>
            <p className="text-xs text-slate-400 mt-1">Try adjusting your search query.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredPlayers.map((player) => {
              const initials = player.name
                .split(' ')
                .map(n => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <Link to={`/player/${player.id}`} key={player.id || player.name}>
                  <div className="bg-[#151921] hover:bg-[#1a1f2b] border border-[#222734] hover:border-[#333b4f] rounded-2xl p-5 flex flex-col justify-between group cursor-pointer transition-all h-full shadow-sm min-h-[150px]">
                    <div className="flex items-center gap-3.5">
                      {/* Avatar Initials Badge */}
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-md shadow-emerald-950">
                        {initials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <h3 className="font-bold text-white text-sm group-hover:text-emerald-400 transition-colors truncate">
                          {player.name}
                        </h3>
                        <span className="text-xs text-slate-400 truncate mt-0.5 font-medium">
                          {player.team}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Meta Row (Cleanly placed, no clipping!) */}
                    <div className="mt-5 pt-3 border-t border-[#222734] flex items-center justify-between text-xs">
                      <span className="text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-md">
                        {player.role || 'Player'}
                      </span>
                      <span className="text-emerald-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform text-xs">
                        Profile <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
