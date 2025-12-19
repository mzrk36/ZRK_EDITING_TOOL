
import React from 'react';
import { RenderingProgress } from '../types';

interface Props {
  progress: RenderingProgress | null;
}

const ProcessingStatus: React.FC<Props> = ({ progress }) => {
  const percentage = progress ? Math.round(progress.percentage) : 0;
  
  return (
    <div className="w-full max-w-2xl glass-panel p-12 rounded-[2.5rem] text-center shadow-2xl animate-in fade-in zoom-in-95">
      <div className="mb-10">
        <h2 className="text-3xl font-bold mb-3">Syncing Master HD Render</h2>
        <p className="text-slate-400 text-sm">Rendering occurs in real-time to ensure perfect audio-video synchronization.</p>
        <p className="text-indigo-400 text-xs mt-2 font-bold animate-pulse">KEEP THIS TAB ACTIVE FOR HIGHEST QUALITY</p>
      </div>

      <div className="relative h-5 w-full bg-slate-800/50 rounded-full overflow-hidden mb-8 border border-white/5 p-1">
        <div 
          className="h-full bg-gradient-to-r from-indigo-600 to-purple-600 rounded-full transition-all duration-300 shadow-[0_0_15px_rgba(99,102,241,0.4)]"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="flex justify-between text-xs font-mono text-slate-500 bg-slate-900/50 px-4 py-2 rounded-lg">
        <span className="font-bold text-slate-300">{percentage}% COMPLETE</span>
        {progress && (
          <span className="text-indigo-400">{progress.frame} / {progress.totalFrames} FRAMES</span>
        )}
      </div>

      <div className="mt-12 flex flex-col items-center gap-4">
        <div className="relative">
          <div className="absolute inset-0 bg-indigo-500 rounded-full blur-xl opacity-20 animate-pulse"></div>
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-slate-800 border-t-indigo-500 relative"></div>
        </div>
        <p className="text-[10px] text-slate-600 uppercase tracking-widest font-black">Internal Bitrate: 18 Mbps • 1080p60</p>
      </div>
    </div>
  );
};

export default ProcessingStatus;
