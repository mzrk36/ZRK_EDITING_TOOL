
import React from 'react';

interface Props {
  videoUrl: string;
  audioUrl: string;
  onReset: () => void;
}

const RenderResults: React.FC<Props> = ({ videoUrl, audioUrl, onReset }) => {
  return (
    <div className="w-full max-w-3xl flex flex-col items-center">
      <div className="glass-panel p-2 rounded-3xl w-full mb-8 overflow-hidden shadow-2xl">
        <video 
          src={videoUrl} 
          controls 
          className="w-full rounded-2xl aspect-video bg-black"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full mb-12">
        <a 
          href={videoUrl} 
          download="high_quality_render.mp4"
          className="flex items-center justify-center gap-3 py-4 px-8 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold transition-all shadow-lg shadow-indigo-500/20"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Download HD Video (MP4)
        </a>
        <a 
          href={audioUrl} 
          download="voiceover_master.mp3"
          className="flex items-center justify-center gap-3 py-4 px-8 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold transition-all"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Download Master Audio
        </a>
      </div>

      <button 
        onClick={onReset}
        className="text-slate-500 hover:text-white transition-colors"
      >
        Start New Project
      </button>
    </div>
  );
};

export default RenderResults;
