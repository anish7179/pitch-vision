import React from 'react';
import { motion } from 'framer-motion';
import { Activity, Database, Zap, Map } from 'lucide-react';
import MagicCard from './ui/MagicCard';

const bentoItems = [
  {
    title: "V2 Spatial Engine",
    desc: "FastAPI & Node MongoDB backend processing 22 Million+ positional coordinates with Kernel Density Estimation.",
    colSpan: "col-span-1 md:col-span-2",
    rowSpan: "row-span-2",
    icon: <Database size={32} className="text-emerald-500 mb-4" />,
    gradient: "rgba(16, 185, 129, 0.25)",
    image: (
      <div className="absolute -bottom-10 -right-10 w-64 h-64 border border-emerald-500/30 rounded-full flex items-center justify-center opacity-50 group-hover:scale-110 transition-transform duration-700 pointer-events-none">
        <div className="w-48 h-48 border border-emerald-500/50 rounded-full flex items-center justify-center">
          <div className="w-32 h-32 border-2 border-emerald-500 rounded-full border-dashed animate-spin"></div>
        </div>
      </div>
    )
  },
  {
    title: "Real-Time Scoreboards",
    desc: "Live ESPN scoreboard API integration across 5 European top-tier leagues.",
    colSpan: "col-span-1",
    rowSpan: "row-span-1",
    icon: <Zap size={24} className="text-cyan-400 mb-4" />,
    gradient: "rgba(6, 182, 212, 0.2)",
    image: null
  },
  {
    title: "KDE Heatmaps",
    desc: "Canvas 2D additive radial gradients mapping spatial player density.",
    colSpan: "col-span-1",
    rowSpan: "row-span-1",
    icon: <Map size={24} className="text-amber-500 mb-4" />,
    gradient: "rgba(245, 158, 11, 0.2)",
    image: null
  },
  {
    title: "Tactical Analytics",
    desc: "Compare passing networks, high-press zones, and expected goals (xG) metrics side-by-side.",
    colSpan: "col-span-1 md:col-span-3",
    rowSpan: "row-span-1",
    icon: <Activity size={24} className="text-emerald-400 mb-4" />,
    gradient: "rgba(16, 185, 129, 0.2)",
    image: (
      <div className="absolute right-6 bottom-4 flex items-end gap-2 p-2 opacity-60 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none">
        <div className="w-6 h-10 bg-emerald-500/30 rounded-t-md"></div>
        <div className="w-6 h-16 bg-emerald-500/50 rounded-t-md"></div>
        <div className="w-6 h-24 bg-emerald-500 rounded-t-md shadow-lg shadow-emerald-500/50"></div>
      </div>
    )
  }
];

export default function AnimatedBento() {
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.12 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.96 },
    show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 120, damping: 20 } }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-80px" }}
      className="w-full grid grid-cols-1 md:grid-cols-3 gap-6 my-10"
    >
      {bentoItems.map((item, idx) => (
        <motion.div 
          key={idx}
          variants={itemVariants}
          whileHover={{ scale: 1.015 }}
          className={`relative ${item.colSpan} ${item.rowSpan} group`}
        >
          <MagicCard 
            className="w-full h-full p-8 rounded-3xl border border-slate-200 dark:border-zinc-800/80 bg-slate-50/80 dark:bg-zinc-900/60 backdrop-blur-xl shadow-xl"
            gradientColor={item.gradient}
            gradientSize={320}
            gradientOpacity={0.9}
          >
            <div className="relative z-10 flex flex-col h-full">
              {item.icon}
              <h3 className="text-2xl font-display font-black text-slate-900 dark:text-white mb-2 tracking-tight uppercase">
                {item.title}
              </h3>
              <p className="text-slate-600 dark:text-zinc-400 font-medium text-sm max-w-sm leading-relaxed">
                {item.desc}
              </p>
            </div>
            {item.image}
          </MagicCard>
        </motion.div>
      ))}
    </motion.div>
  );
}
