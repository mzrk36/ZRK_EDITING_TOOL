
import React, { useState } from 'react';
import { RenderProject, RenderStatus, RenderingProgress, SequenceItem } from './types';
import { parseMappingFile } from './services/mappingParser';
import { renderVideo } from './services/videoEngine';
import { alignSequenceWithAI } from './services/aiAligner';
import FileUploader from './components/FileUploader';
import ProcessingStatus from './components/ProcessingStatus';
import RenderResults from './components/RenderResults';
import ManualSyncer from './components/ManualSyncer';

const App: React.FC = () => {
  const [project, setProject] = useState<RenderProject>({
    images: new Map(),
    audio: null,
    audioUrl: null,
    sequence: [],
    duration: 0,
  });

  const [status, setStatus] = useState<RenderStatus>(RenderStatus.IDLE);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<RenderingProgress | null>(null);
  const [outputUrls, setOutputUrls] = useState<{ video: string; audio: string } | null>(null);
  const [pastedMapping, setPastedMapping] = useState('');
  const [usePastedMapping, setUsePastedMapping] = useState(false);

  const handleImagesUpload = (files: File[]) => {
    const newImages = new Map(project.images);
    files.forEach(file => {
      const url = URL.createObjectURL(file);
      newImages.set(file.name, url);
    });
    setProject(prev => ({ ...prev, images: newImages }));
    setError(null);
  };

  const handleAudioUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.onloadedmetadata = () => {
      setProject(prev => ({ 
        ...prev, 
        audio: file, 
        audioUrl: url,
        duration: audio.duration 
      }));
    };
    setError(null);
  };

  const handleMappingUpload = async (file: File) => {
    try {
      const sequence = await parseMappingFile(file);
      setProject(prev => ({ ...prev, sequence }));
      setError(null);
      setUsePastedMapping(false);
    } catch (err: any) {
      setError(err.message || "Invalid script format.");
    }
  };

  const getOrderedImageNames = (): string[] => {
    const names = Array.from(project.images.keys()) as string[];
    return names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  };

  const enterManualSync = () => {
    if (project.images.size === 0 || !project.audio) {
      setError("Please upload images and audio first.");
      return;
    }
    setStatus(RenderStatus.MANUAL_SYNC);
  };

  const handleManualSyncComplete = async (timestamps: number[]) => {
    const names = getOrderedImageNames();
    const sequence: SequenceItem[] = [];
    for (let i = 0; i < names.length; i++) {
      sequence.push({
        imageName: names[i],
        start: timestamps[i],
        end: timestamps[i + 1] || project.duration
      });
    }
    setProject(prev => ({ ...prev, sequence }));
    await triggerRender(sequence);
  };

  const validateAndAlign = async () => {
    let currentSequence: SequenceItem[] = [];
    if (usePastedMapping && pastedMapping.trim()) {
      try {
        currentSequence = await parseMappingFile(pastedMapping);
      } catch (err: any) {
        setError("Could not parse pasted script: " + err.message);
        return;
      }
    } else {
      currentSequence = JSON.parse(JSON.stringify(project.sequence)) as SequenceItem[];
    }

    if (currentSequence.length === 0 && project.images.size > 0) {
      const names = getOrderedImageNames();
      currentSequence = names.map(name => ({
        imageName: name,
        start: 'Auto',
        end: 'Auto'
      })) as SequenceItem[];
    }

    if (currentSequence.length === 0) {
      setError("Please upload images and either a script or a mapping file first.");
      return;
    }

    const validationError = validateProjectAndResolveNames(currentSequence);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setStatus(RenderStatus.ALIGNING);

    try {
      const alignedSequence = await alignSequenceWithAI(
        project.audio!,
        currentSequence,
        project.duration,
        (text) => setProgress({ frame: 0, totalFrames: 0, percentage: 0, statusText: text })
      );
      setProject(prev => ({ ...prev, sequence: alignedSequence }));
      await triggerRender(alignedSequence);
    } catch (err: any) {
      setError("AI Alignment failed: " + err.message);
      setStatus(RenderStatus.ERROR);
    }
  };

  const validateProjectAndResolveNames = (currentSequence: SequenceItem[]): string | null => {
    if (project.images.size === 0) return "Upload at least one image.";
    if (!project.audio) return "Upload a voice-over file.";
    
    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedFiles = new Map<string, string>();
    project.images.forEach((url, name) => {
      const nameOnly = name.split('.').slice(0, -1).join('.') || name;
      normalizedFiles.set(normalize(nameOnly), name);
      normalizedFiles.set(normalize(name), name);
    });

    for (const item of currentSequence) {
      const raw = item.imageName;
      const candidates = [
        normalize(raw),
        raw.match(/\(([^)]+)\)/)?.[1] ? normalize(raw.match(/\(([^)]+)\)/)![1]) : '',
        normalize(raw.replace(/image/i, '')),
      ].filter(s => s.length > 0);

      let found: string | null = null;
      for (const c of candidates) {
        if (normalizedFiles.has(c)) { found = normalizedFiles.get(c)!; break; }
      }
      if (!found) return `Missing file for script entry: "${item.imageName}"`;
      item.imageName = found;
    }
    return null;
  };

  const triggerRender = async (sequenceToRender: SequenceItem[]) => {
    setStatus(RenderStatus.RENDERING);
    try {
      const videoBlob = await renderVideo({ ...project, sequence: sequenceToRender }, (p) => setProgress(p));
      const videoUrl = URL.createObjectURL(videoBlob);
      // Update result state before status to ensure atomic availability in UI
      const results = { video: videoUrl, audio: project.audioUrl || "" };
      setOutputUrls(results);
      setStatus(RenderStatus.COMPLETED);
    } catch (err: any) {
      setError(err.message || "Render failed.");
      setStatus(RenderStatus.ERROR);
    }
  };

  const reset = () => {
    // Explicitly check outputUrls before accessing properties
    if (outputUrls) {
      if (outputUrls.video) URL.revokeObjectURL(outputUrls.video);
    }
    
    // Revoke image URLs
    project.images.forEach(url => {
      if (url) URL.revokeObjectURL(url);
    });
    
    if (project.audioUrl) URL.revokeObjectURL(project.audioUrl);
    
    // Clear all state
    setProject({ images: new Map(), audio: null, audioUrl: null, sequence: [], duration: 0 });
    setStatus(RenderStatus.IDLE);
    setError(null);
    setProgress(null);
    setOutputUrls(null);
    setPastedMapping('');
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-6 md:p-12">
      <header className="w-full max-w-6xl mb-12 text-center">
        <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent mb-4">
          ZRK Professional Video Editing Tool
        </h1>
        <p className="text-slate-400 text-lg">Sync images to audio with pinpoint accuracy via AI or Manual Control.</p>
      </header>

      <main className="w-full max-w-6xl">
        {(status === RenderStatus.IDLE || status === RenderStatus.ERROR) && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FileUploader title="1. Upload Image Sequence" accept="image/*" multiple onUpload={handleImagesUpload} count={project.images.size} />
              <FileUploader title="2. Upload Voice-Over" accept="audio/*" onUpload={(fs) => handleAudioUpload(fs[0])} count={project.audio ? 1 : 0} />
            </div>

            <div className="glass-panel p-8 rounded-3xl border-indigo-500/20">
              <div className="flex flex-col md:flex-row gap-8">
                <div className="flex-1">
                  <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
                    <span className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-sm">3</span>
                    Script & Alignment
                  </h3>
                  <p className="text-slate-400 text-sm mb-6">Upload or paste your script for automatic timing, or use the manual sync studio.</p>
                  
                  <div className="flex gap-4 mb-6">
                    <button 
                      onClick={() => setUsePastedMapping(false)}
                      className={`flex-1 py-2 text-sm font-bold rounded-xl transition-all ${!usePastedMapping ? 'bg-indigo-600 text-white ring-2 ring-indigo-500/20' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                    >
                      Upload Script File
                    </button>
                    <button 
                      onClick={() => setUsePastedMapping(true)}
                      className={`flex-1 py-2 text-sm font-bold rounded-xl transition-all ${usePastedMapping ? 'bg-indigo-600 text-white ring-2 ring-indigo-500/20' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                    >
                      Paste Script Text
                    </button>
                  </div>

                  {!usePastedMapping ? (
                    <FileUploader title="Upload .txt / .json / .csv" accept=".txt,.json,.csv" onUpload={(fs) => handleMappingUpload(fs[0])} count={project.sequence.length} />
                  ) : (
                    <textarea
                      className="w-full h-48 bg-slate-900/50 p-4 rounded-xl text-xs font-mono focus:ring-2 focus:ring-indigo-500 outline-none border border-white/5"
                      placeholder='Example: Image 1: • STARTS: "Welcome..." • ENDS: "Let us begin..."'
                      value={pastedMapping}
                      onChange={(e) => setPastedMapping(e.target.value)}
                    />
                  )}
                </div>

                <div className="w-full md:w-80 flex flex-col gap-4 justify-center border-t md:border-t-0 md:border-l border-white/10 pt-8 md:pt-0 md:pl-8">
                  <button
                    onClick={validateAndAlign}
                    disabled={project.images.size === 0 || !project.audio}
                    className="w-full py-4 bg-purple-600 hover:bg-purple-500 rounded-2xl font-bold shadow-xl shadow-purple-600/20 transition-all transform hover:-translate-y-1 disabled:opacity-50 disabled:transform-none"
                  >
                    AI Auto-Align & Render
                  </button>
                  <div className="text-center text-xs text-slate-500 font-bold uppercase tracking-widest">OR</div>
                  <button
                    onClick={enterManualSync}
                    disabled={project.images.size === 0 || !project.audio}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 rounded-2xl font-bold shadow-xl shadow-indigo-600/20 transition-all transform hover:-translate-y-1 disabled:opacity-50 disabled:transform-none"
                  >
                    Manual Timeline Sync
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {status === RenderStatus.MANUAL_SYNC && (
          <ManualSyncer audioUrl={project.audioUrl!} imageNames={getOrderedImageNames()} onComplete={handleManualSyncComplete} onCancel={() => setStatus(RenderStatus.IDLE)} />
        )}

        {(status === RenderStatus.ALIGNING || status === RenderStatus.RENDERING) && (
          <div className="w-full flex flex-col items-center">
            <ProcessingStatus progress={progress} />
            <p className="mt-8 text-indigo-400 font-medium animate-pulse">{progress?.statusText || "Processing project..."}</p>
          </div>
        )}

        {status === RenderStatus.COMPLETED && outputUrls && (
          <RenderResults videoUrl={outputUrls.video} audioUrl={outputUrls.audio} onReset={reset} />
        )}

        {error && (
          <div className="mt-8 bg-red-500/10 border border-red-500/50 text-red-200 p-6 rounded-3xl flex items-start gap-4 w-full animate-in fade-in zoom-in-95">
            <svg className="w-8 h-8 shrink-0 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <div>
              <p className="font-bold text-red-400 mb-1">Error Encountered</p>
              <p className="text-sm opacity-90">{error}</p>
            </div>
          </div>
        )}
      </main>

      <footer className="mt-auto py-12 text-slate-500 text-xs text-center border-t border-white/5 w-full max-w-6xl">
        <p>Master HD Video Renderer • Cinematic Transitions • Frame-Perfect Sync</p>
      </footer>
    </div>
  );
};

export default App;
