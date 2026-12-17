import React from 'react';
import { Link } from 'react-router-dom';
import { Shield, Activity, Database, Cpu } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="w-full bg-white dark:bg-[#0a0a0a] border-t border-slate-200 dark:border-zinc-800 py-14 px-6 md:px-12 text-slate-500 dark:text-zinc-400 font-sans mt-auto transition-colors duration-200">
      <div className="w-full max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-10">
        
        {/* Brand Summary */}
        <div className="flex flex-col gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-8 h-8 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Activity size={18} />
            </div>
            <span className="text-xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white leading-none">
              PITCH<span className="text-emerald-500">VISION</span>
            </span>
          </Link>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed font-medium">
            Next-generation 3D spatial analytics, expected goals (xG) engine, and tactical intelligence platform built on 22M+ spatial event documents.
          </p>
          <div className="flex items-center gap-2 mt-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-[10px] font-mono font-bold uppercase tracking-wider">
              <Cpu size={12} /> V2 Engine Online
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-500 dark:text-cyan-400 text-[10px] font-mono font-bold uppercase tracking-wider">
              <Database size={12} /> MongoDB V2
            </span>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex flex-col gap-3">
          <h3 className="text-slate-900 dark:text-white font-mono font-bold tracking-wider uppercase text-xs">Analytics Hub</h3>
          <Link to="/matches" className="text-xs text-slate-600 dark:text-zinc-400 hover:text-emerald-500 transition-colors flex items-center gap-1.5 font-medium">
            <Activity size={12} /> Matches & Fixtures
          </Link>
          <Link to="/teams" className="text-xs text-slate-600 dark:text-zinc-400 hover:text-emerald-500 transition-colors flex items-center gap-1.5 font-medium">
            <Shield size={12} /> Club Profiles & Squads
          </Link>
          <Link to="/leagues" className="text-xs text-slate-600 dark:text-zinc-400 hover:text-emerald-500 transition-colors flex items-center gap-1.5 font-medium">
            European Competitions
          </Link>
          <Link to="/players" className="text-xs text-slate-600 dark:text-zinc-400 hover:text-emerald-500 transition-colors flex items-center gap-1.5 font-medium">
            Player Directory
          </Link>
        </div>

        {/* Platform Info */}
        <div className="flex flex-col gap-3">
          <h3 className="text-slate-900 dark:text-white font-mono font-bold tracking-wider uppercase text-xs">Spatial Data</h3>
          <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">StatsBomb 120x80 Coordinate System</span>
          <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">ESPN Live Scoreboard Integration</span>
          <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">Kernel Density Estimation (KDE)</span>
          <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">D3 & HTML5 Canvas Renderer</span>
        </div>

        {/* Developer Credit */}
        <div className="flex flex-col gap-3">
          <h3 className="text-slate-900 dark:text-white font-mono font-bold tracking-wider uppercase text-xs">Developer</h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium">
            Built by <strong className="text-slate-900 dark:text-white font-bold">Anish Pawar</strong>
          </p>
          <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">Reg: 23BCE11329</p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">VIT Chennai • Computer Science</p>
        </div>
        
      </div>

      <div className="w-full max-w-7xl mx-auto mt-12 pt-6 border-t border-slate-200 dark:border-zinc-800 flex flex-col md:flex-row justify-between items-center gap-4 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
        <p>&copy; {new Date().getFullYear()} PitchVision Spatial Intelligence OS. All rights reserved.</p>
        <p className="flex items-center gap-2">
          <span>StatsBomb Spatial Standard</span> • <span>ESPN Roster API</span>
        </p>
      </div>
    </footer>
  );
}
