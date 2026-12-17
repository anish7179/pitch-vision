import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { Trophy, Shield, User, Sun, Moon, LogIn, Activity, Menu, X, Activity as PitchIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Navbar() {
  const location = useLocation();
  const { darkMode, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { path: '/matches', label: 'Matches', icon: <Activity size={15} /> },
    { path: '/teams', label: 'Teams', icon: <Shield size={15} /> },
    { path: '/leagues', label: 'Leagues', icon: <Trophy size={15} /> },
    { path: '/players', label: 'Players', icon: <User size={15} /> },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 px-4 md:px-8 py-4 pointer-events-auto">
      <div className="max-w-7xl mx-auto bg-white/90 dark:bg-[#121212]/90 backdrop-blur-md rounded-2xl px-6 py-3.5 flex items-center justify-between border border-slate-200 dark:border-zinc-800 shadow-sm transition-colors duration-200">
        
        {/* Brand Logo */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
            <PitchIcon size={20} />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white leading-none">
              PITCH<span className="text-emerald-500">VISION</span>
            </span>
          </div>
        </Link>
        
        {/* Desktop Navigation Links */}
        <div className="hidden md:flex items-center gap-1.5 bg-slate-100 dark:bg-[#0a0a0a] p-1.5 rounded-xl border border-slate-200 dark:border-zinc-800">
          {navLinks.map(link => {
            const isActive = location.pathname.startsWith(link.path);
            return (
              <Link 
                key={link.path} 
                to={link.path} 
                className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                  isActive 
                    ? 'text-emerald-600 dark:text-emerald-400 font-bold bg-white dark:bg-[#121212] shadow-sm border border-slate-200 dark:border-zinc-800' 
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{link.icon}</span>
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Action Controls */}
        <div className="hidden md:flex items-center gap-3">
          {/* Theme Switcher */}
          <button 
            onClick={toggleTheme}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#0a0a0a] border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-500 transition-colors"
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {darkMode ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          {/* Login CTA */}
          <Link 
            to="/login" 
            className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-semibold shadow-md shadow-emerald-500/20 transition-all"
          >
            <LogIn size={15} />
            <span>Login</span>
          </Link>
        </div>

        {/* Mobile Hamburger Button */}
        <button 
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2.5 rounded-xl bg-slate-100 dark:bg-[#0a0a0a] border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200"
        >
          {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="md:hidden max-w-7xl mx-auto mt-2 bg-white dark:bg-[#121212] rounded-2xl p-5 flex flex-col gap-4 border border-slate-200 dark:border-zinc-800 shadow-xl"
          >
            <div className="flex flex-col gap-1.5">
              {navLinks.map(link => (
                <Link 
                  key={link.path} 
                  to={link.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-emerald-500/10 hover:text-emerald-500 transition-colors"
                >
                  {link.icon}
                  <span>{link.label}</span>
                </Link>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <button 
                onClick={toggleTheme}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0a0a0a] text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                {darkMode ? <Sun size={15} /> : <Moon size={15} />}
                <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              <Link 
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-1.5 bg-emerald-500 text-white px-5 py-2 rounded-xl text-xs font-semibold"
              >
                <LogIn size={15} />
                <span>Login</span>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
