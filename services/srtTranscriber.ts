type ProgressUpdate = {
  status: string;
  progress?: number;
};

type WordChunk = {
  text: string;
  timestamp: [number, number | null];
};

type ASROutput = {
  text: string;
  chunks?: WordChunk[];
};

type Transcriber = (audio: Float32Array, options: Record<string, unknown>) => Promise<ASROutput>;

const MODEL_IDS = {
  "tiny-en": "Xenova/whisper-tiny.en",
  "base-en": "Xenova/whisper-base.en",
  "base-multi": "Xenova/whisper-base",
} as const;

export type SrtModel = keyof typeof MODEL_IDS;

let activeModelId = "";
let activeTranscriber: Transcriber | null = null;

const formatSrtTime = (seconds: number) => {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const sec = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const min = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  return [hours, min, sec].map(v => String(v).padStart(2, "0")).join(":") + "," + String(ms).padStart(3, "0");
};

const isPunctuationOnly = (value: string) => value.length > 0 && /^[^\p{L}\p{N}]+$/u.test(value);

const decodeToMono16k = async (file: File): Promise<Float32Array> => {
  const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error("Your browser does not support Web Audio decoding. Please use the latest Chrome or Edge.");
  }

  const audioContext = new AudioContextCtor();
  try {
    const raw = await file.arrayBuffer();
    const decoded = await audioContext.decodeAudioData(raw.slice(0));

    const targetRate = 16000;
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, targetLength, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  } finally {
    await audioContext.close().catch(() => undefined);
  }
};

const getTransformers = async () => {
  // Keep this project dependency-free: load the exact open-source browser build at runtime.
  return await import(
    /* @vite-ignore */
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.0/+esm"
  ) as any;
};

const loadTranscriber = async (
  model: SrtModel,
  onProgress?: (update: ProgressUpdate) => void,
): Promise<Transcriber> => {
  const modelId = MODEL_IDS[model];
  if (activeTranscriber && activeModelId === modelId) return activeTranscriber;

  onProgress?.({ status: "Loading Whisper model…" });
  const { pipeline, env } = await getTransformers();

  if (env) {
    env.allowLocalModels = false;
    env.useBrowserCache = true;
  }

  const device = "gpu" in navigator ? "webgpu" : "wasm";

  const transcriber = await pipeline(
    "automatic-speech-recognition",
    modelId,
    {
      device,
      progress_callback: (event: any) => {
        if (!event) return;
        const pct = typeof event.progress === "number" ? Math.round(event.progress) : undefined;
        const label = event.status === "progress"
          ? `Downloading model${event.file ? ` • ${event.file}` : ""}`
          : event.status === "ready"
            ? "Whisper model ready"
            : "Preparing Whisper…";
        onProgress?.({ status: label, progress: pct });
      },
    },
  );

  activeModelId = modelId;
  activeTranscriber = transcriber as Transcriber;
  return activeTranscriber;
};

const createOneWordSrt = (chunks: WordChunk[]) => {
  const cues: Array<{ start: number; end: number; text: string }> = [];

  for (const chunk of chunks) {
    const text = String(chunk.text ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;

    const start = Math.max(0, Number(chunk.timestamp?.[0] ?? 0));
    const rawEnd = chunk.timestamp?.[1];
    const end = Math.max(start + 0.01, Number(rawEnd ?? start + 0.2));

    if (isPunctuationOnly(text) && cues.length) {
      cues[cues.length - 1].text += text;
      cues[cues.length - 1].end = Math.max(cues[cues.length - 1].end, end);
      continue;
    }

    cues.push({ start, end, text });
  }

  if (!cues.length) {
    throw new Error("Whisper returned no timed words. Try the Base model or choose the correct language.");
  }

  return cues.map((cue, index) => (
    `${index + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}`
  )).join("\n\n") + "\n";
};

const LANGUAGE_NAMES: Record<string, string> = {
  auto: "",
  en: "english",
  ur: "urdu",
  hi: "hindi",
  ps: "pashto",
  ar: "arabic",
};

export const transcribeFileToOneWordSrt = async ({
  file,
  model,
  language,
  onProgress,
}: {
  file: File;
  model: SrtModel;
  language: string;
  onProgress?: (update: ProgressUpdate) => void;
}) => {
  onProgress?.({ status: "Decoding audio…" });
  const audio = await decodeToMono16k(file);

  const transcriber = await loadTranscriber(model, onProgress);

  onProgress?.({ status: "Transcribing with word timestamps…" });
  const options: Record<string, unknown> = {
    return_timestamps: "word",
    chunk_length_s: 30,
    stride_length_s: 5,
    task: "transcribe",
  };

  const languageName = LANGUAGE_NAMES[language] ?? "";
  if (languageName) options.language = languageName;

  const output = await transcriber(audio, options);
  const chunks = output.chunks ?? [];
  const srt = createOneWordSrt(chunks);

  const spokenWords = chunks.filter(chunk => {
    const text = String(chunk.text ?? "").trim();
    return text && !isPunctuationOnly(text);
  }).length;

  return {
    srt,
    transcript: String(output.text ?? "").trim(),
    wordCount: spokenWords,
  };
};
