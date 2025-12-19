
import { RenderProject, RenderingProgress, SequenceItem } from '../types';

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;

export async function renderVideo(
  project: RenderProject,
  onProgress: (p: RenderingProgress) => void
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error("Could not initialize 2D context");

  // Professional quality bitrate (18 Mbps)
  const BITRATE = 18000000; 
  
  const mimeType = MediaRecorder.isTypeSupported('video/mp4;codecs=h264') 
    ? 'video/mp4;codecs=h264' 
    : 'video/webm;codecs=vp9';

  // Use fixed framerate capture for better stability across browsers
  const stream = canvas.captureStream(FPS); 
  
  const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const dest = audioCtx.createMediaStreamDestination();
  
  onProgress({ frame: 0, totalFrames: 0, percentage: 2, statusText: "Decoding master audio file..." });
  const audioResponse = await fetch(project.audioUrl!);
  const audioArrayBuffer = await audioResponse.arrayBuffer();
  const audioBuffer = await audioCtx.decodeAudioData(audioArrayBuffer);
  
  const masterDuration = audioBuffer.duration;
  const totalFrames = Math.ceil(masterDuration * FPS);

  const audioSource = audioCtx.createBufferSource();
  audioSource.buffer = audioBuffer;
  audioSource.connect(dest);
  
  const combinedStream = new MediaStream([
    ...stream.getVideoTracks(),
    ...dest.stream.getAudioTracks()
  ]);

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: BITRATE
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise(async (resolve, reject) => {
    recorder.onstop = () => {
      const finalBlob = new Blob(chunks, { type: mimeType });
      resolve(finalBlob);
    };

    recorder.onerror = (err) => reject(err);

    // Pre-load all images into cache
    onProgress({ frame: 0, totalFrames, percentage: 5, statusText: "Caching HD textures..." });
    const imageCache = new Map<string, HTMLImageElement>();
    const imageList = Array.from(project.images.entries());
    
    for (let i = 0; i < imageList.length; i++) {
      const [name, url] = imageList[i];
      const img = new Image();
      img.src = url;
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = () => rej(new Error(`Failed to load image: ${name}`));
      });
      imageCache.set(name, img);
    }

    recorder.start();
    audioSource.start();

    const startTime = performance.now();

    // The Frame Loop - Time-Locked to Real-Time
    // We MUST wait for the actual duration to pass because we are recording a LIVE audio stream.
    for (let frame = 0; frame < totalFrames; frame++) {
      const targetTime = frame / FPS;
      
      // Calculate how much we need to wait to maintain real-time sync
      const actualElapsed = (performance.now() - startTime) / 1000;
      const waitTime = (targetTime - actualElapsed) * 1000;
      
      if (waitTime > 0) {
        await new Promise(r => setTimeout(r, waitTime));
      }

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Current playhead time
      const currentTime = (performance.now() - startTime) / 1000;

      // Find the image for this timestamp
      const itemToDraw = project.sequence.find(
        item => currentTime >= (item.start as number) && currentTime < (item.end as number)
      ) || project.sequence[project.sequence.length - 1];

      if (itemToDraw) {
        const img = imageCache.get(itemToDraw.imageName);
        if (img) {
          drawKenBurns(ctx, img, itemToDraw, currentTime);
        }
      }

      // Update UI Progress every 15 frames (~0.5s)
      if (frame % 15 === 0 || frame === totalFrames - 1) {
        onProgress({
          frame,
          totalFrames,
          percentage: 10 + (frame / totalFrames) * 90,
          statusText: `Capturing: ${currentTime.toFixed(1)}s / ${masterDuration.toFixed(1)}s`
        });
      }
    }

    // Ensure we don't stop before the audio actually finishes playing
    const finalElapsed = (performance.now() - startTime) / 1000;
    if (finalElapsed < masterDuration) {
      await new Promise(r => setTimeout(r, (masterDuration - finalElapsed) * 1000));
    }

    // Wrap up
    recorder.stop();
    audioSource.stop();
    audioCtx.close();
  });
}

function drawKenBurns(
  ctx: CanvasRenderingContext2D, 
  img: HTMLImageElement, 
  item: SequenceItem, 
  time: number
) {
  const start = item.start as number;
  const end = item.end as number;
  const duration = Math.max(0.1, end - start);
  const progress = Math.min(1, Math.max(0, (time - start) / duration));
  
  // Cinematic zoom: 10% zoom range
  const startScale = 1.0;
  const endScale = 1.10;
  const currentScale = startScale + (endScale - startScale) * progress;

  const canvasAspect = WIDTH / HEIGHT;
  const imgAspect = img.width / img.height;
  
  let baseW, baseH;
  if (imgAspect > canvasAspect) {
    baseH = HEIGHT;
    baseW = HEIGHT * imgAspect;
  } else {
    baseW = WIDTH;
    baseH = WIDTH / imgAspect;
  }

  const finalW = baseW * currentScale;
  const finalH = baseH * currentScale;

  // Cinematic drift
  const driftAmount = 20; 
  const driftX = (progress - 0.5) * driftAmount;
  const driftY = (progress - 0.5) * driftAmount;

  const x = (WIDTH - finalW) / 2 + driftX;
  const y = (HEIGHT - finalH) / 2 + driftY;

  ctx.drawImage(img, x, y, finalW, finalH);
}
