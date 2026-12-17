import React from 'react';
import { cn } from '../utils/cn';
import { ArrowUp, ArrowDown } from 'lucide-react';

const ratingColor = (r) => {
  if (!r || r === 0) return '#6b7280';
  if (r >= 9.0) return '#f59e0b';
  if (r >= 8.0) return '#10b981';
  if (r >= 7.0) return '#3b82f6';
  if (r >= 6.0) return '#8b5cf6';
  return '#ef4444';
};

const PlayerNode = ({ player, onClick, isSelected, teamColor = '#10b981' }) => {
  const { name, num, rating, isSubbedOn, isSubbedOff, position } = player;

  const initials = (() => {
    const tokens = (name || '').split(/[\s_]+/).filter(Boolean);
    if (tokens.length >= 2) return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
    return (tokens[0] || '??').substring(0, 2).toUpperCase();
  })();

  const shortName = (name || '').split(/[\s_]+/).filter(Boolean).pop() || name;

  return (
    <div
      className="relative flex flex-col items-center justify-center cursor-pointer group select-none"
      style={{ width: 52, gap: 3 }}
      onClick={() => onClick && onClick(player)}
    >
      {/* Avatar circle */}
      <div
        className="relative flex items-center justify-center rounded-full shadow-lg transition-all duration-150"
        style={{
          width: 36,
          height: 36,
          background: isSelected
            ? teamColor
            : `linear-gradient(135deg, #27272a 60%, ${teamColor}33)`,
          border: `2px solid ${isSelected ? teamColor : 'rgba(255,255,255,0.15)'}`,
          boxShadow: isSelected ? `0 0 10px ${teamColor}88` : '0 2px 8px rgba(0,0,0,0.5)',
        }}
      >
        <span className="text-white font-bold text-[11px] leading-none">{initials}</span>

        {/* Rating badge — bottom-right */}
        {rating > 0 && (
          <div
            className="absolute -bottom-1 -right-1 text-[8px] font-black px-1 py-0.5 rounded-md leading-none"
            style={{
              background: ratingColor(rating),
              color: '#fff',
              boxShadow: `0 1px 4px ${ratingColor(rating)}88`,
              border: '1px solid rgba(255,255,255,0.15)',
            }}
          >
            {rating?.toFixed(1)}
          </div>
        )}

        {/* Jersey number — top-left */}
        {num && (
          <div className="absolute -top-1 -left-1 text-[7px] font-bold text-white/50 bg-black/60 rounded px-0.5 leading-none">
            {num}
          </div>
        )}
      </div>

      {/* Sub indicators */}
      {isSubbedOff && (
        <div className="absolute -top-0.5 right-0 bg-zinc-900/80 rounded-full p-0.5 border border-zinc-700">
          <ArrowDown className="w-2.5 h-2.5 text-red-400" strokeWidth={3} />
        </div>
      )}
      {isSubbedOn && (
        <div className="absolute -top-0.5 left-0 bg-zinc-900/80 rounded-full p-0.5 border border-zinc-700">
          <ArrowUp className="w-2.5 h-2.5 text-green-400" strokeWidth={3} />
        </div>
      )}

      {/* Name label */}
      <div
        className="text-center leading-none font-semibold text-white truncate max-w-[56px] group-hover:max-w-none transition-all"
        style={{
          fontSize: 9,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          padding: '2px 5px',
          borderRadius: 4,
          textShadow: '0 1px 2px rgba(0,0,0,0.8)',
        }}
      >
        {shortName}
      </div>
    </div>
  );
};

export default PlayerNode;
