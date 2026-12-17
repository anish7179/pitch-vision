import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { Trophy, ChevronRight } from 'lucide-react';

// Seasons: 2014/15 → 2026/27 (our DB covers 14/15–24/25; 25/26 & 26/27 via live API)
const SEASONS = Array.from({ length: 13 }, (_, i) => {
  const y = 2014 + i;
  return { value: String(y), label: `${y}/${String(y + 1).slice(2)}` };
}).reverse(); // newest first

export default function Leagues() {
  const [activeTab, setActiveTab] = useState('Table');

  const [selectedComp, setSelectedComp] = useState('GB1');
  const [selectedSeason, setSelectedSeason] = useState('2026'); // current 26/27 season
  const seasonId = `${selectedComp}_${selectedSeason}-${String(parseInt(selectedSeason, 10) + 1).slice(2)}`;

  const { data: competitions } = useApi('/football/competitions');
  const compList = Array.isArray(competitions) ? competitions : [];

  const { data: standings, loading: standingsLoading } = useApi(
    `/football/standings?comp=${selectedComp}&season=${selectedSeason}`,
    { selectedComp, selectedSeason }
  );
  const standingsList = Array.isArray(standings) ? standings : [];

  const { data: fixtures, loading: fixturesLoading } = useApi(
    activeTab === 'Fixtures' ? `/football/matches/${selectedComp}/${seasonId}` : null,
    { selectedComp, seasonId, activeTab }
  );
  const fixturesList = Array.isArray(fixtures) ? fixtures : [];

  const fixturesByMatchday = fixturesList.reduce((acc, m) => {
    const md = m.matchday || 0;
    if (!acc[md]) acc[md] = [];
    acc[md].push(m);
    return acc;
  }, {});
  const sortedFixtureMatchdays = Object.keys(fixturesByMatchday).map(Number).sort((a, b) => a - b);

  const compName = compList.find(c => c.competition_id === selectedComp)?.name || selectedComp;

  return (
    <div className="w-full min-h-screen bg-[#0b0e14] text-slate-100 font-sans pt-24 px-4 md:px-8 pb-20 max-w-7xl mx-auto">
      <div className="flex flex-col gap-8">
        
        {/* Header Banner */}
        <div className="bg-[#151921] border border-[#222734] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Trophy size={14} className="text-emerald-500" />
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Official Standings</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold font-display text-white tracking-tight">
              European Competitions
            </h1>
            <p className="text-sm text-slate-400 mt-1 font-normal max-w-xl">
              Official league standings, goal differentials, and fixture results across Europe
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <select
              value={selectedComp}
              onChange={(e) => setSelectedComp(e.target.value)}
              className="bg-[#1c222e] border border-[#2a303f] text-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer shadow-sm"
            >
              {compList.map(c => (
                <option key={c.competition_id} value={c.competition_id}>{c.name}</option>
              ))}
            </select>

            <select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="bg-[#1c222e] border border-[#2a303f] text-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer shadow-sm"
            >
              {SEASONS.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="bg-[#151921] border border-[#222734] rounded-xl p-1.5 flex gap-2 w-fit">
          {['Table', 'Fixtures', 'Teams'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === tab 
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' 
                  : 'text-slate-400 hover:text-white hover:bg-[#1c222e]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* TABLE TAB */}
        {activeTab === 'Table' && (
          <div className="bg-[#151921] border border-[#222734] rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#1c222e] border-b border-[#222734]">
                  <tr className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
                    <th className="py-4 px-5 font-bold w-14 text-center">#</th>
                    <th className="py-4 px-5 font-bold">Club</th>
                    <th className="py-4 px-5 font-bold text-center">MP</th>
                    <th className="py-4 px-5 font-bold text-center">W</th>
                    <th className="py-4 px-5 font-bold text-center">D</th>
                    <th className="py-4 px-5 font-bold text-center">L</th>
                    <th className="py-4 px-5 font-bold text-center">GF</th>
                    <th className="py-4 px-5 font-bold text-center">GA</th>
                    <th className="py-4 px-5 font-bold text-center">GD</th>
                    <th className="py-4 px-5 font-bold text-center text-emerald-400">Pts</th>
                  </tr>
                </thead>
                <tbody className="text-slate-200 text-xs font-medium divide-y divide-[#222734]/80">
                  {standingsLoading ? (
                    <tr>
                      <td colSpan="10" className="py-16 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                          <span className="text-slate-400 font-medium">Loading standings...</span>
                        </div>
                      </td>
                    </tr>
                  ) : standingsList.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="py-16 text-center text-slate-400 font-medium">
                        No standings data for this selection
                      </td>
                    </tr>
                  ) : (
                    standingsList.map((row) => {
                      const isTop4 = row.position <= 4;
                      const crest = row.crest || `https://api.dicebear.com/7.x/shapes/svg?seed=${row.name}`;
                      return (
                        <tr key={row.team_id} className="hover:bg-[#1a1f2b] transition-colors group">
                          <td className="py-3.5 px-5 text-center font-semibold">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-bold ${
                              isTop4 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'text-slate-400'
                            }`}>
                              {row.position}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 font-semibold flex items-center gap-3">
                            <div className="w-6 h-6 rounded bg-[#0b0e14] border border-[#2a303f] p-0.5 flex items-center justify-center shrink-0">
                              <img src={crest} alt="" className="w-full h-full object-contain" onError={e => { e.target.src = `https://api.dicebear.com/7.x/shapes/svg?seed=${row.name}`; }} />
                            </div>
                            <Link to={`/team/${row.team_id}`} className="hover:text-emerald-400 transition-colors text-sm">{row.full_name || row.name}</Link>
                          </td>
                          <td className="py-3.5 px-5 text-center text-slate-300">{row.played}</td>
                          <td className="py-3.5 px-5 text-center text-slate-300">{row.wins}</td>
                          <td className="py-3.5 px-5 text-center text-slate-300">{row.draws}</td>
                          <td className="py-3.5 px-5 text-center text-slate-300">{row.losses}</td>
                          <td className="py-3.5 px-5 text-center text-slate-300">{row.goals_for}</td>
                          <td className="py-3.5 px-5 text-center text-slate-300">{row.goals_against}</td>
                          <td className="py-3.5 px-5 text-center font-semibold text-slate-200">{row.goal_difference > 0 ? `+${row.goal_difference}` : row.goal_difference}</td>
                          <td className="py-3.5 px-5 text-center font-bold text-emerald-400 text-sm">{row.points}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FIXTURES TAB */}
        {activeTab === 'Fixtures' && (
          <div className="flex flex-col gap-6">
            {fixturesLoading ? (
              <div className="flex flex-col items-center justify-center py-20 bg-[#151921] border border-[#222734] rounded-2xl">
                <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2"></div>
                <span className="text-slate-400 text-xs font-medium">Loading fixtures...</span>
              </div>
            ) : fixturesList.length === 0 ? (
              <div className="text-center py-16 bg-[#151921] border border-[#222734] rounded-2xl text-slate-400 text-xs font-medium">
                No fixtures available for {compName} {selectedSeason}/{String(parseInt(selectedSeason, 10) + 1).slice(2)}.
              </div>
            ) : (
              sortedFixtureMatchdays.map(md => (
                <div key={md} className="flex flex-col gap-2.5">
                  <span className="text-xs font-bold text-emerald-400">Matchday {md}</span>
                  <div className="bg-[#151921] border border-[#222734] rounded-xl overflow-hidden divide-y divide-[#222734]/80">
                    {fixturesByMatchday[md].map((match) => (
                      <Link
                        key={match.match_id}
                        to={`/match/${match.match_id}`}
                        className="flex items-center justify-between px-5 py-3.5 hover:bg-[#1a1f2b] transition-colors text-xs"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <span className="text-slate-400 w-16 shrink-0 font-medium">
                            {match.date ? new Date(match.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}
                          </span>
                          <span className="font-semibold text-white truncate hover:text-emerald-400 transition-colors">
                            {match.home_team?.name || match.home_team}
                          </span>
                        </div>
                        <div className="px-3.5 py-1 bg-[#0b0e14] rounded-lg border border-[#2a303f] font-bold text-emerald-400 font-mono tracking-wider shrink-0 mx-3">
                          {match.score?.home ?? '-'} - {match.score?.away ?? '-'}
                        </div>
                        <div className="flex items-center gap-3 flex-1 min-w-0 justify-end">
                          <span className="font-semibold text-white truncate text-right hover:text-emerald-400 transition-colors">
                            {match.away_team?.name || match.away_team}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TEAMS TAB */}
        {activeTab === 'Teams' && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {standingsLoading ? (
              <div className="col-span-full flex flex-col items-center justify-center py-20">
                <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2"></div>
                <span className="text-slate-400 text-xs font-medium">Loading teams...</span>
              </div>
            ) : standingsList.length === 0 ? (
              <div className="col-span-full text-center py-16 text-slate-400 text-xs font-medium">
                No teams found
              </div>
            ) : (
              standingsList.map((team) => (
                <Link key={team.team_id} to={`/team/${team.team_id}`} className="bg-[#151921] hover:bg-[#1a1f2b] border border-[#222734] hover:border-[#333b4f] rounded-2xl p-5 flex flex-col items-center justify-center gap-3 transition-all group">
                  <div className="w-14 h-14 rounded-xl bg-[#0b0e14] border border-[#2a303f] flex items-center justify-center p-2 group-hover:scale-105 transition-transform">
                    <img src={`https://api.dicebear.com/7.x/shapes/svg?seed=${team.name}`} className="w-full h-full object-contain" alt="" />
                  </div>
                  <div className="text-center w-full">
                    <span className="font-bold text-white text-xs group-hover:text-emerald-400 transition-colors block truncate">
                      {team.name}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-400 mt-1 block">{team.points} Pts</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
