
export interface SequenceItem {
  imageName: string;
  start: number | string; 
  end: number | string;   
  prompt?: string;
}

export interface RenderProject {
  images: Map<string, string>; 
  audio: File | null;
  audioUrl: string | null;
  sequence: SequenceItem[];
  duration: number;
}

export enum RenderStatus {
  IDLE = 'IDLE',
  PREPARING = 'PREPARING',
  MANUAL_SYNC = 'MANUAL_SYNC',
  ALIGNING = 'ALIGNING',
  RENDERING = 'RENDERING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface RenderingProgress {
  frame: number;
  totalFrames: number;
  percentage: number;
  statusText?: string;
}

export interface ManualSyncState {
  currentIndex: number;
  timestamps: number[];
}
