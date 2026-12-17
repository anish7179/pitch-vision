import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TrendingUp, Newspaper, ChevronRight, Activity, ArrowRight, Shield, Sparkles } from 'lucide-react';
import { Canvas } from '@react-three/fiber';
import Abstract3DPitch from '../components/Abstract3DPitch';
import AnimatedBento from '../components/AnimatedBento';
import ScrollingTicker from '../components/ScrollingTicker';
import Meteors from '../components/ui/Meteors';
import BorderBeam from '../components/ui/BorderBeam';
import ShimmerButton from '../components/ui/ShimmerButton';

export default function Landing() {
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 280, damping: 22 } }
  };
  
  return (
    <motion.div 
      initial="hidden" 
      animate="show" 
      variants={containerVariants}
      className="w-full flex flex-col font-sans gap-12 pt-24 px-4 md:px-8 max-w-7xl mx-auto pb-16"
    >
      
      {/* Hero Banner */}
      <div className="w-full flex flex-col items-center justify-center text-center py-20 md:py-32 bg-[#121316] rounded-3xl border border-zinc-800 shadow-xl relative overflow-hidden group min-h-[500px]">
        
        {/* Animated Border Beam */}
        <BorderBeam size={350} duration={8} colorFrom="#10b981" />

        {/* Meteor Particle Effect */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <Meteors number={20} />
        </div>

        {/* Radial Mesh Gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.1),transparent_70%)] pointer-events-none z-0"></div>

        {/* 3D Pitch Canvas */}
        <div className="absolute inset-0 z-0 opacity-40 mix-blend-screen pointer-events-none">
          <Canvas camera={{ position: [0, 8, 12], fov: 50, near: 0.1, far: 1000 }}>
            <ambientLight intensity={1} />
            <directionalLight position={[10, 20, 10]} intensity={2} color="#34d399" />
            <Abstract3DPitch />
          </Canvas>
        </div>
        
        <motion.div variants={itemVariants} className="relative z-10 flex flex-col items-center max-w-3xl px-4 pointer-events-none">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#181a20] border border-zinc-700 text-xs font-semibold text-zinc-300 mb-6 shadow-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            PitchVision OS 2.0 • 22M+ Spatial Coordinates
          </div>
          
          <h1 className="text-4xl md:text-6xl font-bold font-display text-white tracking-tight leading-tight">
            Spatial Intelligence <br />
            <span className="text-emerald-400">For Modern Football</span>
          </h1>
          
          <p className="mt-4 text-sm md:text-base text-zinc-400 font-medium max-w-xl leading-relaxed">
            Real-time pitch coordinate processing, spatial KDE heatmaps, passing vector network analysis, and player performance metrics.
          </p>
          
          <div className="mt-8 flex flex-col sm:flex-row gap-4 w-full justify-center pointer-events-auto">
            <Link to="/matches">
              <ShimmerButton background="#059669" shimmerColor="rgba(255,255,255,0.4)">
                Launch Match Engine <ArrowRight size={16} />
              </ShimmerButton>
            </Link>
            <Link to="/teams" className="px-6 py-3.5 bg-[#181a20] border border-zinc-700 text-white font-semibold rounded-xl hover:border-emerald-500 hover:text-emerald-400 transition-all text-xs flex items-center justify-center gap-2 shadow-sm">
              <Shield size={16} /> Club Directory
            </Link>
          </div>
        </motion.div>
      </div>

      {/* Infinite Scrolling Ticker */}
      <motion.div variants={itemVariants} className="w-full">
        <ScrollingTicker />
      </motion.div>

      {/* Animated Bento Grid */}
      <AnimatedBento />

      {/* Featured Match Breakdown Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column */}
        <motion.div variants={itemVariants} className="lg:col-span-2 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2">
              <Activity className="text-emerald-400" size={20} />
              Featured Spatial Analysis
            </h2>
            <Link to="/matches" className="text-xs font-semibold text-zinc-400 hover:text-emerald-400 flex items-center gap-1 transition-colors">
              All Matches <ChevronRight size={14} />
            </Link>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Match Card */}
            <Link to="/match/GB1_2014_2460296" className="bg-[#121316] hover:bg-[#16181d] border border-zinc-800 hover:border-zinc-700 rounded-xl p-5 flex flex-col justify-between group cursor-pointer transition-all shadow-sm">
              <div className="flex justify-between items-center text-xs font-medium text-zinc-400 mb-4 pb-2 border-b border-zinc-800">
                <span>Premier League</span>
                <span className="text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded text-[10px]">
                  Spatial Ready
                </span>
              </div>
              
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2 px-1 bg-[#181a20] rounded-lg border border-zinc-800/80">
                <span className="text-sm font-semibold text-white truncate text-left group-hover:text-emerald-400 transition-colors">Arsenal</span>
                <div className="px-3 py-1 bg-[#09090b] rounded border border-zinc-800 text-xs font-bold text-white tracking-widest text-center whitespace-nowrap">
                  2 - 1
                </div>
                <span className="text-sm font-semibold text-white truncate text-right group-hover:text-emerald-400 transition-colors">Crystal Palace</span>
              </div>

              <div className="mt-4 pt-2 flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>Emirates Stadium</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                  Spatial Heatmap <ChevronRight size={12} />
                </span>
              </div>
            </Link>

            {/* Tactical Insight Card */}
            <div className="bg-[#121316] border border-zinc-800 rounded-xl p-5 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="text-emerald-400 text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">Tactical Insight</span>
                  <Newspaper size={14} className="text-zinc-500" />
                </div>
                <h3 className="text-base font-bold font-display text-white leading-snug">
                  High-Press Overload Analysis in Half-Spaces
                </h3>
              </div>
              <div className="flex items-center justify-between mt-4 text-[11px] text-zinc-400 font-medium">
                <span>972 Events Analyzed</span>
                <Sparkles size={14} className="text-emerald-400" />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Column: Live Competitions */}
        <motion.div variants={itemVariants} className="flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2">
              <TrendingUp className="text-emerald-400" size={20} />
              Scoreboard Sync
            </h2>
            <span className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> ESPN Live
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {[
              { league: 'Premier League', home: 'Man City', away: 'Liverpool', status: '74\'', score: '2 - 1' },
              { league: 'La Liga', home: 'Real Madrid', away: 'Barcelona', status: 'HT', score: '0 - 0' },
              { league: 'Bundesliga', home: 'Bayern Munich', away: 'Dortmund', status: '18:30', score: 'vs' },
            ].map((match, idx) => (
              <div key={idx} className="bg-[#121316] border border-zinc-800 rounded-xl p-4 flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-[10px] text-zinc-400 font-medium">
                  <span>{match.league}</span>
                  <span className="text-emerald-400 font-semibold">{match.status}</span>
                </div>
                <div className="flex justify-between items-center text-xs font-semibold text-white">
                  <span>{match.home} vs {match.away}</span>
                  <span className="font-bold text-emerald-400">{match.score}</span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
