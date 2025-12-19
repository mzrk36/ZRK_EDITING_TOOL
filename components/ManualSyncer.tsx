
import React, { useState, useRef, useEffect } from 'react';

interface Props {
  audioUrl: string;
  imageNames: string[];
  onComplete: (timestamps: number[]) => void;
  onCancel: () => void;
}

const ManualSyncer: React.FC<Props> = ({ audioUrl, imageNames, onComplete, onCancel }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [syncPoints, setSyncPoints] = useState<number[]>([]);
  const audioRef = useRef<HTMLAudioElement>(null);

  const currentIndex = syncPoints.length;
  const isFinished = currentIndex >= imageNames.length;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(audio.duration);
    const handleEnded = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('ended', handleEnded);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        handleSync();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('loadedmetadata', updateDuration);
      audio.removeEventListener('ended', handleEnded);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPlaying, syncPoints]);

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) audioRef.current.pause();
      else audioRef.current.play();
      setIsPlaying(!isPlaying);
    }
  };

  const handleSync = () => {
    if (isFinished) return;
    
    // First sync point is always 0.0s if clicked at start, otherwise current time
    let newPoint = audioRef.current?.currentTime || 0;
    
    // Safety: ensure new points are always after previous points
    if (syncPoints.length > 0) {
      const lastPoint = syncPoints[syncPoints.length - 1];
      if (newPoint <= lastPoint) newPoint = lastPoint + 0.01;
    } else {
      // If it's the first image, often user wants it to start at 0
      if (newPoint < 0.5) newPoint = 0;
    }

    setSyncPoints([...syncPoints, newPoint]);
  };

  const undoLast = () => setSyncPoints(syncPoints.slice(0, -1));

  const finalize = () => {
    const finalPoints = [...syncPoints, duration];
    onComplete(finalPoints);
  };

  const progress = (currentTime / duration) * 100 || 0;

  return (
    <div className="w-full max-w-5xl glass-panel p-10 rounded-[2.5rem] animate-in fade-in zoom-in-95 duration-500 shadow-2xl">
      <div className="flex items-center justify-between mb-10">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2">Sync Studio Timeline</h2>
          <p className="text-slate-400">Mark where each image should appear. <span className="text-indigo-400 font-bold">[Space]</span> to Play, <span className="text-indigo-400 font-bold">[Enter]</span> to Sync.</p>
        </div>
        <button onClick={onCancel} className="px-6 py-2 bg-slate-800 hover:bg-slate-700 rounded-full text-sm font-bold transition-all">Exit Studio</button>
      </div>

      <audio ref={audioRef} src={audioUrl} />

      <div className="bg-slate-900/80 p-10 rounded-[2rem] mb-10 border border-white/5 shadow-inner">
        <div className="flex items-center gap-8 mb-10">
          <button 
            onClick={togglePlay}
            className="w-20 h-20 bg-indigo-600 rounded-full flex items-center justify-center hover:scale-110 transition-all active:scale-90 shadow-2xl shadow-indigo-600/40 group"
          >
            {isPlaying ? (
              <svg className="w-10 h-10 group-hover:scale-90 transition-transform" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
            ) : (
              <svg className="w-10 h-10 ml-1 group-hover:scale-110 transition-transform" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
            )}
          </button>
          
          <div className="flex-1">
            <div className="flex justify-between text-sm font-mono text-slate-400 mb-3 px-2">
              <span className="bg-slate-800 px-3 py-1 rounded-md">{currentTime.toFixed(2)}s</span>
              <span className="bg-slate-800 px-3 py-1 rounded-md">{duration.toFixed(2)}s</span>
            </div>
            <div className="h-4 w-full bg-slate-800 rounded-full overflow-hidden relative cursor-pointer group" onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const targetTime = (x / rect.width) * duration;
              if (audioRef.current) audioRef.current.currentTime = targetTime;
            }}>
              <div className="absolute top-0 left-0 h-full bg-indigo-500/30" style={{ width: `${progress}%` }} />
              <div className="absolute top-0 left-0 h-full w-1 bg-white shadow-lg transition-all" style={{ left: `${progress}%` }} />
              
              {syncPoints.map((pt, i) => (
                <div key={i} className="absolute top-0 h-full w-0.5 bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.6)]" style={{ left: `${(pt / duration) * 100}%` }}>
                  <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] text-yellow-500 font-bold">{i+1}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center">
          {!isFinished ? (
            <button
              onClick={handleSync}
              className="w-full py-12 bg-gradient-to-br from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 rounded-3xl text-3xl font-black shadow-2xl shadow-indigo-600/30 transition-all transform active:scale-[0.97] flex flex-col items-center gap-3 border border-white/10"
            >
              <span>MARK START OF IMAGE {currentIndex + 1}</span>
              <span className="text-base font-medium text-indigo-100 opacity-80 truncate max-w-full px-8">Next: {imageNames[currentIndex]}</span>
            </button>
          ) : (
            <div className="w-full text-center space-y-6">
              <div className="bg-green-500/20 text-green-400 py-6 px-10 rounded-3xl border border-green-500/30 animate-pulse">
                <p className="text-2xl font-bold">Timeline Fully Mapped!</p>
                <p className="text-sm opacity-80">All {imageNames.length} segments are synchronized.</p>
              </div>
              <button
                onClick={finalize}
                className="w-full py-8 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 rounded-3xl text-2xl font-black transition-all shadow-2xl shadow-green-600/20 transform hover:-translate-y-1"
              >
                PROCEED TO HD RENDER
              </button>
            </div>
          )}
          
          <button 
            onClick={undoLast} 
            disabled={syncPoints.length === 0}
            className="mt-8 text-sm text-slate-500 hover:text-red-400 disabled:opacity-0 transition-all font-bold uppercase tracking-widest flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" /></svg>
            Undo Last Marker
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3 max-h-64 overflow-y-auto pr-4 custom-scrollbar">
        {imageNames.map((name, i) => {
          const isPlaced = i < syncPoints.length;
          const isActive = i === syncPoints.length;
          return (
            <div 
              key={i} 
              className={`p-4 rounded-2xl border transition-all duration-300 relative ${
                isActive ? 'bg-indigo-600/40 border-indigo-400 ring-2 ring-indigo-500/20 scale-105 z-10' :
                isPlaced ? 'bg-slate-800/80 border-indigo-500/30 text-indigo-200' : 
                'bg-slate-900/40 border-white/5 text-slate-600 opacity-60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase opacity-50 mb-1">Image {i + 1}</div>
              <div className="text-xs font-bold truncate mb-2">{name}</div>
              {isPlaced && (
                <div className="flex items-center gap-1 text-[10px] font-mono text-indigo-400 bg-indigo-400/10 px-2 py-0.5 rounded-full w-fit">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  {syncPoints[i].toFixed(2)}s
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ManualSyncer;
