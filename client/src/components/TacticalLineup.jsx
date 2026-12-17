import React from 'react';

// ── Position → [x%, y%] within one team's half ──────────────────
// x: 0=left touchline, 100=right | y: 0=own goal line, 100=halfway line
const POSITION_XY = {
  'GK':  [50,  7], 'SW': [50,  7],
  'CB':  [50, 24], 'LCB':[28, 24], 'RCB':[72, 24],
  'LB':  [11, 24], 'RB': [89, 24],
  'LWB': [11, 40], 'RWB':[89, 40],
  'CDM': [50, 42], 'DM': [50, 42],
  'CM':  [50, 58], 'LCM':[30, 56], 'RCM':[70, 56],
  'LM':  [11, 56], 'RM': [89, 56],
  'CAM': [50, 70], 'AM': [50, 70],
  'LW':  [11, 78], 'RW': [89, 78], 'LWF':[11, 78], 'RWF':[89, 78],
  'SS':  [33, 86],
  'CF':  [50, 88], 'ST': [50, 88], 'FW': [50, 88],
};

const SPREAD = {1:[50],2:[28,72],3:[15,50,85],4:[10,35,65,90],5:[10,27,50,73,90],6:[8,22,38,62,78,92]};

function resolvePositions(players) {
  const base = players.map(p => [...(POSITION_XY[(p.position||'').toUpperCase()] ?? [50,58])]);
  const byY = {};
  base.forEach(([,y],i) => { (byY[y]=byY[y]||[]).push(i); });
  Object.values(byY).forEach(idxs => {
    const xs = SPREAD[Math.min(idxs.length,6)] ?? SPREAD[6];
    idxs.forEach((pi,j) => { base[pi][0] = xs[j] ?? xs[xs.length-1]; });
  });
  return base;
}

const RC = r => {
  if (!r||r===0) return {bg:'#27272a',tx:'#71717a'};
  if (r>=9.0)   return {bg:'#92400e',tx:'#fcd34d'};
  if (r>=8.0)   return {bg:'#064e3b',tx:'#34d399'};
  if (r>=7.0)   return {bg:'#1e3a8a',tx:'#93c5fd'};
  if (r>=6.5)   return {bg:'#3b0764',tx:'#c084fc'};
  if (r>=6.0)   return {bg:'#1c1917',tx:'#a8a29e'};
  return {bg:'#450a0a',tx:'#f87171'};
};

// ── On-pitch player bubble ──────────────────────────────────────
function Dot({ player, ring, onClick, selected }) {
  const t = (player.name||'').split(/[\s_]+/).filter(Boolean);
  const ini = t.length>=2 ? (t[0][0]+t[t.length-1][0]).toUpperCase() : (t[0]||'?').slice(0,2).toUpperCase();
  const last = t[t.length-1] || player.name || '';
  const rc = RC(player.rating);
  const subMin = player.isSubbedOff && player.minutes_played;

  return (
    <div
      onClick={() => onClick?.(player)}
      style={{
        display:'flex', flexDirection:'column', alignItems:'center', gap:4,
        cursor:'pointer', userSelect:'none',
        transition:'transform 0.12s ease',
        minWidth: 44,
      }}
      onMouseEnter={e=>e.currentTarget.style.transform='scale(1.1)'}
      onMouseLeave={e=>e.currentTarget.style.transform='scale(1)'}
    >
      {/* Sub-off minute — above */}
      {subMin && (
        <div style={{
          fontSize:9, fontWeight:800, color:'#f87171',
          background:'rgba(220,38,38,0.15)', border:'1px solid rgba(220,38,38,0.3)',
          padding:'1px 4px', borderRadius:4, lineHeight:1.4, whiteSpace:'nowrap',
        }}>↓{player.minutes_played}'</div>
      )}

      {/* Avatar */}
      <div style={{ position:'relative' }}>
        <div style={{
          width:36, height:36, borderRadius:'50%',
          background: selected
            ? ring
            : `radial-gradient(circle at 38% 30%, rgba(255,255,255,0.18) 0%, #18181b 100%)`,
          border:`2.5px solid ${selected?'#fff':ring}`,
          boxShadow: selected
            ? `0 0 14px ${ring}bb, inset 0 1px 0 rgba(255,255,255,0.2)`
            : `0 3px 12px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.08)`,
          display:'flex', alignItems:'center', justifyContent:'center',
          flexShrink:0,
        }}>
          <span style={{color:'#fff', fontWeight:800, fontSize:11, letterSpacing:'-0.3px'}}>{ini}</span>
        </div>

        {/* Jersey num — top-left */}
        <div style={{
          position:'absolute', top:-2, left:-8,
          fontSize:7.5, fontWeight:700, color:'rgba(255,255,255,0.38)',
          background:'rgba(0,0,0,0.65)', padding:'1px 3px', borderRadius:3,
          lineHeight:1, border:'1px solid rgba(255,255,255,0.05)',
        }}>{player.num}</div>

        {/* Rating — bottom-right */}
        {player.rating > 0 && (
          <div style={{
            position:'absolute', bottom:-4, right:-10,
            background:rc.bg, color:rc.tx,
            fontSize:8.5, fontWeight:900, lineHeight:1,
            padding:'2px 4px', borderRadius:4,
            border:'1px solid rgba(255,255,255,0.08)',
            boxShadow:'0 1px 6px rgba(0,0,0,0.5)',
            whiteSpace:'nowrap',
          }}>{player.rating?.toFixed(1)}</div>
        )}
      </div>

      {/* Name */}
      <div style={{
        fontSize:9, fontWeight:700, color:'rgba(255,255,255,0.88)',
        textShadow:'0 1px 4px rgba(0,0,0,0.9)',
        maxWidth:58, overflow:'hidden', textOverflow:'ellipsis',
        whiteSpace:'nowrap', textAlign:'center', lineHeight:1.2,
      }}>{last}</div>
    </div>
  );
}

// ── Bench row ───────────────────────────────────────────────────
function BenchRow({ player, ring, onClick, selected }) {
  const t = (player.name||'').split(/[\s_]+/).filter(Boolean);
  const ini = t.length>=2?(t[0][0]+t[t.length-1][0]).toUpperCase():(t[0]||'?').slice(0,2).toUpperCase();
  const last = t[t.length-1]||player.name||'';
  const rc = RC(player.rating);
  const subMin = player.isSubbedOn && player.minutes_played;

  return (
    <div
      onClick={()=>onClick?.(player)}
      style={{
        display:'flex', alignItems:'center', gap:8, padding:'6px 10px',
        cursor:'pointer', borderRadius:8, transition:'background 0.1s',
        background: selected?`${ring}18`:'transparent',
      }}
      onMouseEnter={e=>e.currentTarget.style.background=`${ring}10`}
      onMouseLeave={e=>e.currentTarget.style.background=selected?`${ring}18`:'transparent'}
    >
      {/* Jersey */}
      <span style={{fontSize:10,color:'rgba(255,255,255,0.25)',fontFamily:'monospace',width:14,textAlign:'right',flexShrink:0}}>
        {player.num}
      </span>
      {/* Mini circle */}
      <div style={{
        width:24, height:24, borderRadius:'50%', flexShrink:0,
        background:`radial-gradient(circle at 38% 30%, rgba(255,255,255,0.1), #18181b)`,
        border:`1.5px solid ${ring}55`,
        display:'flex', alignItems:'center', justifyContent:'center',
      }}>
        <span style={{fontSize:8.5,fontWeight:800,color:'#fff'}}>{ini}</span>
      </div>
      {/* Name + pos */}
      <div style={{flex:1,minWidth:0}}>
        <div style={{
          fontSize:12, fontWeight:600,
          color: selected?'#fff':'rgba(255,255,255,0.75)',
          whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', lineHeight:1.2,
        }}>{last}</div>
        {player.position&&(
          <div style={{fontSize:9,color:'rgba(255,255,255,0.25)',marginTop:1}}>{player.position}</div>
        )}
      </div>
      {/* Sub-on minute */}
      {subMin&&(
        <div style={{
          display:'flex', alignItems:'center', gap:2, flexShrink:0,
          background:'rgba(22,163,74,0.15)', color:'#4ade80',
          fontSize:9.5, fontWeight:700, padding:'2px 6px', borderRadius:5,
          border:'1px solid rgba(74,222,128,0.2)',
        }}>↑{player.minutes_played}'</div>
      )}
      {/* Rating */}
      {player.rating>0&&(
        <div style={{
          background:rc.bg, color:rc.tx,
          fontSize:10, fontWeight:900,
          padding:'2px 6px', borderRadius:5, flexShrink:0,
          border:'1px solid rgba(255,255,255,0.07)',
        }}>{player.rating?.toFixed(1)}</div>
      )}
    </div>
  );
}

// ── Pitch SVG background ────────────────────────────────────────
function PitchSVG() {
  return (
    <>
      {/* Gradient grass */}
      <div style={{
        position:'absolute', inset:0,
        background:'linear-gradient(180deg,#0c3318 0%,#115222 18%,#18692c 46%,#115222 78%,#0c3318 100%)',
      }}/>
      <svg style={{position:'absolute',inset:0,width:'100%',height:'100%'}}
        viewBox="0 0 100 148" preserveAspectRatio="none">
        {/* Alternating grass stripes */}
        {Array.from({length:12},(_,i)=>(
          <rect key={i} x="0" y={i*12.33} width="100" height="6.16"
            fill={i%2===0?'rgba(255,255,255,0.014)':'rgba(0,0,0,0.014)'}/>
        ))}
        {/* Border */}
        <rect x="3" y="2" width="94" height="144" fill="none"
          stroke="rgba(255,255,255,0.2)" strokeWidth="0.4" rx="0.3"/>
        {/* Halfway */}
        <line x1="3" y1="74" x2="97" y2="74" stroke="rgba(255,255,255,0.18)" strokeWidth="0.35"/>
        {/* Centre circle */}
        <circle cx="50" cy="74" r="10.5" fill="none"
          stroke="rgba(255,255,255,0.16)" strokeWidth="0.35"/>
        <circle cx="50" cy="74" r="0.6" fill="rgba(255,255,255,0.3)"/>
        {/* Home box */}
        <rect x="24" y="2" width="52" height="19.5" fill="none"
          stroke="rgba(255,255,255,0.14)" strokeWidth="0.28"/>
        <rect x="36" y="2" width="28" height="8.5" fill="none"
          stroke="rgba(255,255,255,0.1)" strokeWidth="0.22"/>
        <circle cx="50" cy="14" r="4" fill="none"
          stroke="rgba(255,255,255,0.09)" strokeWidth="0.22"/>
        <circle cx="50" cy="10.5" r="0.55" fill="rgba(255,255,255,0.25)"/>
        <rect x="42" y="0.5" width="16" height="2" fill="none"
          stroke="rgba(255,255,255,0.22)" strokeWidth="0.32"/>
        {/* Away box */}
        <rect x="24" y="126.5" width="52" height="19.5" fill="none"
          stroke="rgba(255,255,255,0.14)" strokeWidth="0.28"/>
        <rect x="36" y="137.5" width="28" height="8.5" fill="none"
          stroke="rgba(255,255,255,0.1)" strokeWidth="0.22"/>
        <circle cx="50" cy="134" r="4" fill="none"
          stroke="rgba(255,255,255,0.09)" strokeWidth="0.22"/>
        <circle cx="50" cy="137.5" r="0.55" fill="rgba(255,255,255,0.25)"/>
        <rect x="42" y="145.5" width="16" height="2" fill="none"
          stroke="rgba(255,255,255,0.22)" strokeWidth="0.32"/>
      </svg>
    </>
  );
}

// ── Main ────────────────────────────────────────────────────────
export default function TacticalLineup({ matchData, onPlayerClick, isSelected }) {
  if (!matchData?.lineups) return null;

  const H = '#34d399', A = '#60a5fa';

  const homeXI    = (matchData.lineups.home||[]).filter(p=>!p.isBench);
  const awayXI    = (matchData.lineups.away||[]).filter(p=>!p.isBench);
  const homeBench = (matchData.lineups.home||[]).filter(p=>p.isBench);
  const awayBench = (matchData.lineups.away||[]).filter(p=>p.isBench);
  const homeXY    = resolvePositions(homeXI);
  const awayXY    = resolvePositions(awayXI);

  const homeScore = matchData.score?.home ?? '';
  const awayScore = matchData.score?.away ?? '';

  // half-relative [x,y] → absolute pitch %
  // Home: top half (y=0 → 2%, y=100 → 47%)
  // Away: bottom half mirrored (y=0 → 98%, y=100 → 53%)
  const pin = (x, y, side) => side==='home'
    ? { left:`${x}%`, top:`${2 + y*0.45}%` }
    : { left:`${x}%`, top:`${98 - y*0.45}%` };

  return (
    <div style={{display:'flex',flexDirection:'column',gap:0,width:'100%',maxWidth:480,margin:'0 auto'}}>

      {/* Header row */}
      <div style={{
        display:'flex', alignItems:'center', justifyContent:'space-between',
        padding:'0 2px 10px',
      }}>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <div style={{width:7,height:7,borderRadius:'50%',background:H,boxShadow:`0 0 8px ${H}99`}}/>
          <span style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,0.55)',textTransform:'uppercase',letterSpacing:'0.07em'}}>
            {matchData.home_team}
          </span>
          {matchData.home_formation&&(
            <span style={{fontSize:9.5,color:H,fontFamily:'monospace',opacity:0.6}}>
              {matchData.home_formation}
            </span>
          )}
        </div>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          {matchData.away_formation&&(
            <span style={{fontSize:9.5,color:A,fontFamily:'monospace',opacity:0.6}}>
              {matchData.away_formation}
            </span>
          )}
          <span style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,0.55)',textTransform:'uppercase',letterSpacing:'0.07em'}}>
            {matchData.away_team}
          </span>
          <div style={{width:7,height:7,borderRadius:'50%',background:A,boxShadow:`0 0 8px ${A}99`}}/>
        </div>
      </div>

      {/* Pitch */}
      <div style={{
        position:'relative', width:'100%', paddingBottom:'148%',
        borderRadius:16, overflow:'hidden',
        border:'1px solid rgba(255,255,255,0.07)',
        boxShadow:'0 12px 40px rgba(0,0,0,0.6)',
      }}>
        <PitchSVG/>

        {/* Score chip at center */}
        <div style={{
          position:'absolute', left:'50%', top:'50%',
          transform:'translate(-50%,-50%)',
          background:'rgba(0,0,0,0.75)', backdropFilter:'blur(10px)',
          borderRadius:10, padding:'5px 14px',
          display:'flex', alignItems:'center', gap:10,
          border:'1px solid rgba(255,255,255,0.1)',
          boxShadow:'0 4px 20px rgba(0,0,0,0.6)',
          zIndex:5, pointerEvents:'none',
        }}>
          <span style={{fontSize:16,fontWeight:900,color:H,lineHeight:1}}>{homeScore}</span>
          <span style={{fontSize:12,color:'rgba(255,255,255,0.2)',fontWeight:700}}>–</span>
          <span style={{fontSize:16,fontWeight:900,color:A,lineHeight:1}}>{awayScore}</span>
        </div>

        {/* Home XI */}
        {homeXI.map((p,i)=>{
          const [x,y]=homeXY[i];
          const {left,top}=pin(x,y,'home');
          return (
            <div key={p.id||i} style={{position:'absolute',left,top,transform:'translate(-50%,-50%)',zIndex:10}}>
              <Dot player={p} ring={H} onClick={onPlayerClick} selected={isSelected?.(p.id)}/>
            </div>
          );
        })}

        {/* Away XI */}
        {awayXI.map((p,i)=>{
          const [x,y]=awayXY[i];
          const {left,top}=pin(x,y,'away');
          return (
            <div key={p.id||i} style={{position:'absolute',left,top,transform:'translate(-50%,-50%)',zIndex:10}}>
              <Dot player={p} ring={A} onClick={onPlayerClick} selected={isSelected?.(p.id)}/>
            </div>
          );
        })}
      </div>

      {/* Bench */}
      {(homeBench.length>0||awayBench.length>0)&&(
        <div style={{marginTop:14}}>
          <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:10,padding:'0 2px'}}>
            <div style={{flex:1,height:'1px',background:'rgba(255,255,255,0.07)'}}/>
            <span style={{fontSize:9.5,fontWeight:700,color:'rgba(255,255,255,0.22)',textTransform:'uppercase',letterSpacing:'0.1em'}}>
              Substitutes
            </span>
            <div style={{flex:1,height:'1px',background:'rgba(255,255,255,0.07)'}}/>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            {[
              {team:matchData.home_team,bench:homeBench,ring:H},
              {team:matchData.away_team,bench:awayBench,ring:A},
            ].map(({team,bench,ring})=>(
              <div key={team} style={{
                background:'rgba(255,255,255,0.025)',
                border:'1px solid rgba(255,255,255,0.06)',
                borderRadius:12, overflow:'hidden',
              }}>
                <div style={{
                  display:'flex',alignItems:'center',gap:5,
                  padding:'7px 10px',borderBottom:'1px solid rgba(255,255,255,0.05)',
                }}>
                  <div style={{width:6,height:6,borderRadius:'50%',background:ring}}/>
                  <span style={{fontSize:9.5,fontWeight:700,color:'rgba(255,255,255,0.35)',textTransform:'uppercase',letterSpacing:'0.06em'}}>
                    {team}
                  </span>
                </div>
                {bench.length===0
                  ?<div style={{padding:12,textAlign:'center',fontSize:11,color:'rgba(255,255,255,0.15)'}}>–</div>
                  :bench.map(p=>(
                    <BenchRow key={p.id} player={p} ring={ring}
                      onClick={onPlayerClick} selected={isSelected?.(p.id)}/>
                  ))
                }
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
