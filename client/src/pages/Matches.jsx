import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Calendar, Clock, Activity, Wifi, WifiOff } from 'lucide-react';

// ── Competition config ────────────────────────────────────────
const COMPS = [
  { code: 'ALL', name: 'All' },
  { code: 'PL',  name: 'Premier League',   flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { code: 'PD',  name: 'La Liga',          flag: '🇪🇸' },
  { code: 'BL1', name: 'Bundesliga',       flag: '🇩🇪' },
  { code: 'SA',  name: 'Serie A',          flag: '🇮🇹' },
  { code: 'FL1', name: 'Ligue 1',          flag: '🇫🇷' },
  { code: 'CL',  name: 'Champions League', flag: '⭐' },
];

// Our DB covers Aug 2014 – May 2025 (seasons 14/15 → 24/25)
const DB_START = '2014-08-01';
const DB_END   = '2025-05-31';

function isInDb(dateStr) {
  return dateStr >= DB_START && dateStr <= DB_END;
}

// ── Date helpers ─────────────────────────────────────────────
function formatDate(dateStr) {
  const d = new Date(dateStr + 'T12:00:00Z');
  return d.toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function today() { return new Date().toISOString().slice(0, 10); }

function formatKickoff(utcDate) {
  try {
    const d = new Date(utcDate);
    return d.toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kolkata' }) + ' IST';
  } catch { return '--:--'; }
}

// ── Status badge ─────────────────────────────────────────────
function StatusBadge({ status, isLive }) {
  if (isLive) return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:4,
      background:'rgba(239,68,68,0.15)', color:'#f87171',
      fontSize:10, fontWeight:800, padding:'2px 8px', borderRadius:20,
      border:'1px solid rgba(239,68,68,0.3)', textTransform:'uppercase', letterSpacing:'0.08em',
    }}>
      <span style={{ width:5, height:5, borderRadius:'50%', background:'#f87171', animation:'pulse 1s infinite' }} />
      LIVE
    </span>
  );
  if (status === 'FINISHED') return (
    <span style={{ fontSize:10, fontWeight:700, color:'rgba(255,255,255,0.28)', letterSpacing:'0.06em' }}>FT</span>
  );
  if (status === 'POSTPONED') return (
    <span style={{ fontSize:10, fontWeight:700, color:'#fbbf24', letterSpacing:'0.06em' }}>PPD</span>
  );
  return null;
}

// ── Match card ───────────────────────────────────────────────
function MatchCard({ match, onClick, inDb }) {
  const { homeTeam, awayTeam, score, status, isLive, isDone, competition, utcDate } = match;
  const hasScore = isDone || isLive;

  return (
    <motion.div
      initial={{ opacity:0, y:8 }}
      animate={{ opacity:1, y:0 }}
      whileHover={{ scale:1.012 }}
      onClick={onClick}
      style={{
        display:'flex', alignItems:'center', gap:0,
        padding:'11px 16px', cursor:'pointer',
        borderBottom:'1px solid rgba(255,255,255,0.05)',
        transition:'background 0.12s',
        position:'relative',
      }}
      onMouseEnter={e => e.currentTarget.style.background='rgba(255,255,255,0.03)'}
      onMouseLeave={e => e.currentTarget.style.background='transparent'}
    >
      {/* DB spatial indicator */}
      {inDb && (
        <div style={{
          position:'absolute', left:0, top:'50%', transform:'translateY(-50%)',
          width:2, height:'60%', background:'#34d399', borderRadius:'0 2px 2px 0',
        }} title="Spatial analytics available" />
      )}

      {/* Kickoff / live status */}
      <div style={{ width:54, flexShrink:0, textAlign:'center' }}>
        {isLive ? (
          <StatusBadge status={status} isLive={true} />
        ) : isDone ? (
          <StatusBadge status={status} isLive={false} />
        ) : (
          <span style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.4)', fontFamily:'monospace' }}>
            {formatKickoff(utcDate)}
          </span>
        )}
      </div>

      {/* Home team */}
      <div style={{ flex:1, display:'flex', alignItems:'center', gap:8, justifyContent:'flex-end', minWidth:0 }}>
        {homeTeam.crest && (
          <img src={homeTeam.crest} alt="" style={{ width:18, height:18, objectFit:'contain', flexShrink:0 }} onError={e=>e.target.style.display='none'} />
        )}
        <span style={{
          fontSize:13, fontWeight:hasScore ? 600 : 500,
          color: hasScore && score.home > score.away ? '#fff' : 'rgba(255,255,255,0.72)',
          whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis',
        }}>{homeTeam.short || homeTeam.name}</span>
      </div>

      {/* Score or vs */}
      <div style={{ width:64, flexShrink:0, textAlign:'center' }}>
        {hasScore ? (
          <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
            <span style={{ fontSize:16, fontWeight:900, color: score.home > score.away ? '#fff' : 'rgba(255,255,255,0.6)', fontFamily:'monospace', lineHeight:1 }}>
              {score.home ?? 0}
            </span>
            <span style={{ fontSize:10, color:'rgba(255,255,255,0.2)', fontWeight:700 }}>–</span>
            <span style={{ fontSize:16, fontWeight:900, color: score.away > score.home ? '#fff' : 'rgba(255,255,255,0.6)', fontFamily:'monospace', lineHeight:1 }}>
              {score.away ?? 0}
            </span>
          </div>
        ) : (
          <span style={{ fontSize:11, color:'rgba(255,255,255,0.2)', fontWeight:600 }}>vs</span>
        )}
      </div>

      {/* Away team */}
      <div style={{ flex:1, display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
        <span style={{
          fontSize:13, fontWeight:hasScore ? 600 : 500,
          color: hasScore && score.away > score.home ? '#fff' : 'rgba(255,255,255,0.72)',
          whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis',
        }}>{awayTeam.short || awayTeam.name}</span>
        {awayTeam.crest && (
          <img src={awayTeam.crest} alt="" style={{ width:18, height:18, objectFit:'contain', flexShrink:0 }} onError={e=>e.target.style.display='none'} />
        )}
      </div>

      {/* Spatial badge */}
      {inDb && (
        <div style={{ marginLeft:8, flexShrink:0 }}>
          <span style={{
            fontSize:9, fontWeight:700, color:'#34d399',
            background:'rgba(52,211,153,0.1)', border:'1px solid rgba(52,211,153,0.2)',
            padding:'2px 6px', borderRadius:4, textTransform:'uppercase', letterSpacing:'0.06em',
          }}>Spatial</span>
        </div>
      )}
    </motion.div>
  );
}

// ── Competition group ─────────────────────────────────────────
function CompGroup({ code, name, matches, onMatchClick, selectedDate }) {
  const comp = COMPS.find(c => c.code === code) || { flag:'⚽', name };
  return (
    <div style={{
      background:'rgba(255,255,255,0.025)',
      border:'1px solid rgba(255,255,255,0.07)',
      borderRadius:12, overflow:'hidden', marginBottom:10,
    }}>
      {/* Header */}
      <div style={{
        display:'flex', alignItems:'center', gap:8, padding:'8px 16px',
        borderBottom:'1px solid rgba(255,255,255,0.06)',
        background:'rgba(255,255,255,0.02)',
      }}>
        <span style={{ fontSize:14 }}>{comp.flag}</span>
        <span style={{ fontSize:11, fontWeight:700, color:'rgba(255,255,255,0.5)', textTransform:'uppercase', letterSpacing:'0.08em' }}>
          {name}
        </span>
        <span style={{ marginLeft:'auto', fontSize:10, color:'rgba(255,255,255,0.2)', fontFamily:'monospace' }}>
          {matches.length} {matches.length === 1 ? 'match' : 'matches'}
        </span>
      </div>
      {/* Matches */}
      {matches.map(m => (
        <MatchCard
          key={m.match_id}
          match={m}
          inDb={isInDb(selectedDate)}
          onClick={() => onMatchClick(m)}
        />
      ))}
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────
export default function Matches() {
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(today());
  const [activeComp, setActiveComp] = useState('ALL');
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [dataSource, setDataSource] = useState('');

  const fetchMatches = useCallback(async (date) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/live/matches?date=${date}`);
      const json = await res.json();
      if (json.success) {
        setMatches(json.matches || []);
        setDataSource(json.source || '');
      } else {
        setError(json.error || 'Failed to load matches');
        setMatches([]);
      }
    } catch (e) {
      setError('Network error — check server');
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMatches(selectedDate); }, [selectedDate, fetchMatches]);

  // Filter by competition
  const filtered = activeComp === 'ALL'
    ? matches
    : matches.filter(m => m.competition?.code === activeComp);

  // Group by competition
  const grouped = filtered.reduce((acc, m) => {
    const code = m.competition?.code || 'OTHER';
    const name = m.competition?.name || 'Other';
    if (!acc[code]) acc[code] = { name, matches: [] };
    acc[code].matches.push(m);
    return acc;
  }, {});

  const handleMatchClick = (m) => {
    navigate(`/match/${m.match_id}`, {
      state: { isLiveMatch: !isInDb(selectedDate) },
    });
  };

  const isToday = selectedDate === today();
  const dbMode = isInDb(selectedDate);


  // Determine source label
  const sourceLabel = dataSource === 'database'
    ? '⚡ Spatial DB (2014–2025)'
    : dataSource.includes('football-data')
      ? '📡 football-data.org + TheSportsDB'
      : dataSource === 'thesportsdb'
        ? '📡 TheSportsDB'
        : '📡 Live data';
  return (
    <div style={{ minHeight:'100vh', paddingTop:88, paddingBottom:60 }}>
      <div style={{ maxWidth:720, margin:'0 auto', padding:'0 16px' }}>

        {/* ── Header ── */}
        <div style={{ marginBottom:20 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
            <Activity size={14} color="#34d399" />
            <span style={{ fontSize:10, fontWeight:700, color:'#34d399', textTransform:'uppercase', letterSpacing:'0.1em' }}>
              Match Centre
            </span>
          </div>
          <h1 style={{ fontSize:28, fontWeight:900, color:'#fff', margin:0, lineHeight:1.1 }}>
            {isToday ? 'Today' : formatDate(selectedDate)}
          </h1>
          <p style={{ fontSize:12, color:'rgba(255,255,255,0.3)', marginTop:4 }}>
            {dbMode ? '⚡ Spatial analytics available' : '📡 Live match data'}
          </p>
        </div>

        {/* ── Date nav ── */}
        <div style={{
          display:'flex', alignItems:'center', gap:8, marginBottom:16,
          background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)',
          borderRadius:12, padding:'8px 12px',
        }}>
          <button
            onClick={() => setSelectedDate(d => addDays(d, -1))}
            style={{ background:'none', border:'none', color:'rgba(255,255,255,0.5)', cursor:'pointer', padding:4, borderRadius:6, display:'flex', alignItems:'center' }}
          >
            <ChevronLeft size={18} />
          </button>

          <button
            onClick={() => setShowPicker(v => !v)}
            style={{
              flex:1, background:'none', border:'none', cursor:'pointer',
              display:'flex', alignItems:'center', justifyContent:'center', gap:6, color:'#fff',
            }}
          >
            <Calendar size={14} color="rgba(255,255,255,0.4)" />
            <span style={{ fontSize:14, fontWeight:700 }}>{formatDate(selectedDate)}</span>
            {isToday && (
              <span style={{
                fontSize:9, fontWeight:800, color:'#34d399',
                background:'rgba(52,211,153,0.15)', border:'1px solid rgba(52,211,153,0.3)',
                padding:'1px 6px', borderRadius:10, textTransform:'uppercase',
              }}>Today</span>
            )}
          </button>

          <button
            onClick={() => setSelectedDate(d => addDays(d, 1))}
            style={{ background:'none', border:'none', color:'rgba(255,255,255,0.5)', cursor:'pointer', padding:4, borderRadius:6, display:'flex', alignItems:'center' }}
          >
            <ChevronRight size={18} />
          </button>

          {/* Jump to today */}
          {!isToday && (
            <button
              onClick={() => setSelectedDate(today())}
              style={{
                background:'rgba(52,211,153,0.12)', border:'1px solid rgba(52,211,153,0.25)',
                color:'#34d399', cursor:'pointer', padding:'4px 10px', borderRadius:8,
                fontSize:11, fontWeight:700, whiteSpace:'nowrap',
              }}
            >
              Today
            </button>
          )}
        </div>

        {/* ── Native date picker (hidden input) ── */}
        {showPicker && (
          <div style={{ marginBottom:12, display:'flex', justifyContent:'center' }}>
            <input
              type="date"
              value={selectedDate}
              onChange={e => { setSelectedDate(e.target.value); setShowPicker(false); }}
              style={{
                background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.15)',
                color:'#fff', borderRadius:10, padding:'8px 14px', fontSize:14,
                fontFamily:'inherit', cursor:'pointer',
              }}
              autoFocus
              onBlur={() => setShowPicker(false)}
            />
          </div>
        )}

        {/* ── Competition filter pills ── */}
        <div style={{
          display:'flex', gap:6, overflowX:'auto', paddingBottom:4, marginBottom:16,
          msOverflowStyle:'none', scrollbarWidth:'none',
        }}>
          {COMPS.map(c => (
            <button
              key={c.code}
              onClick={() => setActiveComp(c.code)}
              style={{
                flexShrink:0, padding:'5px 12px', borderRadius:20,
                border: activeComp === c.code
                  ? '1px solid rgba(52,211,153,0.5)'
                  : '1px solid rgba(255,255,255,0.1)',
                background: activeComp === c.code
                  ? 'rgba(52,211,153,0.12)'
                  : 'rgba(255,255,255,0.03)',
                color: activeComp === c.code ? '#34d399' : 'rgba(255,255,255,0.5)',
                fontSize:11, fontWeight:700, cursor:'pointer',
                transition:'all 0.12s', whiteSpace:'nowrap',
              }}
            >
              {c.flag && c.code !== 'ALL' ? `${c.flag} ` : ''}{c.name}
            </button>
          ))}
        </div>

        {/* ── Source indicator ── */}
        <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:12 }}>
          <Wifi size={11} color={dbMode ? '#34d399' : '#60a5fa'} />
          <span style={{ fontSize:10, color:'rgba(255,255,255,0.3)' }}>{sourceLabel}</span>
          {!loading && matches.length > 0 && (
            <span style={{ marginLeft:'auto', fontSize:10, color:'rgba(255,255,255,0.2)', fontFamily:'monospace' }}>
              {filtered.length} match{filtered.length !== 1 ? 'es' : ''}
            </span>
          )}
        </div>

        {/* ── Content ── */}
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div key="loading" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
              style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {[1,2,3].map(i => (
                <div key={i} style={{
                  height:52, borderRadius:12,
                  background:'linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.07) 50%, rgba(255,255,255,0.04) 75%)',
                  backgroundSize:'200% 100%', animation:'shimmer 1.5s infinite',
                }}/>
              ))}
            </motion.div>
          ) : error ? (
            <motion.div key="error" initial={{opacity:0}} animate={{opacity:1}}
              style={{
                textAlign:'center', padding:'48px 24px',
                background:'rgba(239,68,68,0.05)', border:'1px solid rgba(239,68,68,0.15)',
                borderRadius:16, color:'#f87171',
              }}>
              <WifiOff size={28} style={{ marginBottom:12, opacity:0.5 }} />
              <div style={{ fontSize:13, fontWeight:600 }}>{error}</div>
            </motion.div>
          ) : Object.keys(grouped).length === 0 ? (
            <motion.div key="empty" initial={{opacity:0}} animate={{opacity:1}}
              style={{ textAlign:'center', padding:'60px 24px', color:'rgba(255,255,255,0.25)' }}>
              <Calendar size={36} style={{ marginBottom:12, opacity:0.3 }} />
              <div style={{ fontSize:15, fontWeight:700, marginBottom:6, color:'rgba(255,255,255,0.4)' }}>
                {isToday ? 'No matches scheduled today' : 'No matches on this date'}
              </div>
              <div style={{ fontSize:12, marginBottom:16 }}>
                {isToday
                  ? 'No Top 5 league or Champions League fixtures scheduled today. Check adjacent matchdays below.'
                  : 'No matches found. Try another date or competition.'}
              </div>
              <div style={{ display:'flex', gap:8, justifyContent:'center', flexWrap:'wrap' }}>
                <button onClick={() => setSelectedDate(addDays(selectedDate, -1))}
                  style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'rgba(255,255,255,0.6)', padding:'6px 14px', borderRadius:8, cursor:'pointer', fontSize:12, fontWeight:600 }}>
                  ← Previous day
                </button>
                <button onClick={() => setSelectedDate(addDays(selectedDate, 1))}
                  style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', color:'rgba(255,255,255,0.6)', padding:'6px 14px', borderRadius:8, cursor:'pointer', fontSize:12, fontWeight:600 }}>
                  Next day →
                </button>
                {/* Quick links to known match dates */}
                <button onClick={() => setSelectedDate('2026-09-18')}
                  style={{ background:'rgba(52,211,153,0.06)', border:'1px solid rgba(52,211,153,0.2)', color:'#34d399', padding:'6px 14px', borderRadius:8, cursor:'pointer', fontSize:12, fontWeight:600 }}>
                  Last PL matchday (Sep 18)
                </button>
                <button onClick={() => setSelectedDate('2024-10-21')}
                  style={{ background:'rgba(96,165,250,0.06)', border:'1px solid rgba(96,165,250,0.2)', color:'#60a5fa', padding:'6px 14px', borderRadius:8, cursor:'pointer', fontSize:12, fontWeight:600 }}>
                  DB: Oct 21 2024
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key={selectedDate+activeComp} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0}}>
              {Object.entries(grouped).map(([code, { name, matches: ms }]) => (
                <CompGroup
                  key={code}
                  code={code}
                  name={name}
                  matches={ms}
                  selectedDate={selectedDate}
                  onMatchClick={handleMatchClick}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <style>{`
          @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
          @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        `}</style>
      </div>
    </div>
  );
}
