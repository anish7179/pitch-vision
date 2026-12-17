import React from 'react';
import { Activity, AlertCircle } from 'lucide-react';
import SpatialPitchContainer from './SpatialPitchContainer';

// Anish Dhananjay Pawar (23BCE11329)
// V2 Migration: Replaced Flask-based image heatmap (localhost:8000)
// with SpatialPitchContainer which uses V2 spatial data API.

export default function PlayerHeatmap({ matchId, playerId, viewState = 'heatmap' }) {
  // If no match is selected yet, show a helpful prompt
  if (!matchId) {
    return (
      <div className="flex flex-col gap-4 w-full h-full">
        <div className="w-full relative rounded-xl overflow-hidden bg-[#1e1e1e] shadow-inner border border-gray-200 dark:border-zinc-800 flex items-center justify-center min-h-75">
          <div className="flex flex-col items-center justify-center p-8">
            <Activity className="text-gray-400 dark:text-zinc-600 mb-4" size={48} />
            <p className="text-gray-500 dark:text-zinc-400 font-display font-bold uppercase tracking-widest text-sm text-center">
              No Match Selected
            </p>
            <p className="text-gray-400 dark:text-zinc-500 text-xs text-center mt-2 max-w-xs">
              Select a league, season, and match above to view the player's spatial heatmap.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Use SpatialPitchContainer with player filter to render the heatmap
  // This uses the V2 /api/spatial/match/:id endpoint and filters by player_id
  return (
    <div className="flex flex-col gap-2 w-full">
      <SpatialPitchContainer matchId={matchId} filterPlayerId={playerId} />
      <div className="flex items-start gap-2 px-2">
        <AlertCircle size={14} className="text-gray-400 dark:text-zinc-600 mt-0.5 shrink-0" />
        <p className="text-[10px] text-gray-400 dark:text-zinc-600 leading-relaxed">
          Spatial data (heatmaps, passes, shots) is only available for matches with StatsBomb event data in the database. 
          If no events appear, this match may not have spatial data seeded yet.
        </p>
      </div>
    </div>
  );
}
