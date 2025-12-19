
import { GoogleGenAI, Type } from "@google/genai";
import { SequenceItem } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function alignSequenceWithAI(
  audioFile: File,
  sequence: SequenceItem[],
  totalDuration: number,
  onProgress: (text: string) => void
): Promise<SequenceItem[]> {
  onProgress(`Preparing AI sync for ${sequence.length} segments...`);
  
  const base64Audio = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.readAsDataURL(audioFile);
  });

  onProgress(`Analyzing audio (${totalDuration.toFixed(1)}s) for voice cues...`);

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: audioFile.type,
              data: base64Audio
            }
          },
          {
            text: `You are a professional video sync engine. I have a voice-over of exactly ${totalDuration.toFixed(3)} seconds and ${sequence.length} images that MUST be placed in strict sequence.

STRICT REQUIREMENTS:
1. Return exactly ${sequence.length} JSON objects in a single array.
2. The sequence MUST start at 0.0s and end at exactly ${totalDuration.toFixed(3)}s.
3. Every image must have a 'start' and 'end' timestamp in seconds.
4. Transitions must be seamless: the 'end' of image N must equal the 'start' of image N+1.
5. If marker phrases like "Start Phrase" or "End Phrase" are provided, use them to find precise timestamps in the audio.
6. If phrases are missing or unclear, distribute the time logically based on the script content.
7. NEVER skip an image. Every image in the list below must appear.

Images/Script to Align:
${sequence.map((item, i) => `[${i + 1}] Image: ${item.imageName} | Start Cue: "${item.start}" | End Cue: "${item.end}"`).join('\n')}

Return ONLY the JSON array: [{"imageName": string, "start": number, "end": number}, ...]`
          }
        ]
      }
    ],
    config: {
      thinkingConfig: { thinkingBudget: 8000 },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            imageName: { type: Type.STRING },
            start: { type: Type.NUMBER },
            end: { type: Type.NUMBER }
          },
          required: ["imageName", "start", "end"]
        }
      }
    }
  });

  try {
    const text = response.text;
    if (!text) throw new Error("AI returned empty content.");
    
    let aligned = JSON.parse(text);
    if (!Array.isArray(aligned)) throw new Error("AI did not return a valid list.");

    onProgress("Sanitizing timeline continuity...");

    const finalSequence: SequenceItem[] = [];
    let currentCursor = 0;

    for (let i = 0; i < sequence.length; i++) {
      const aiResponse = aligned[i];
      const originalName = sequence[i].imageName;
      
      let start = i === 0 ? 0 : currentCursor;
      let end: number;

      if (aiResponse && typeof aiResponse.end === 'number' && aiResponse.end > start) {
        end = aiResponse.end;
      } else {
        const remainingTime = totalDuration - currentCursor;
        const remainingImages = sequence.length - i;
        end = currentCursor + (remainingTime / remainingImages);
      }

      if (i === sequence.length - 1) end = totalDuration;
      if (end - start < 0.1) end = start + 0.1;

      finalSequence.push({ imageName: originalName, start, end });
      currentCursor = end;
    }

    return finalSequence;
  } catch (e) {
    console.error("AI Sync Error:", e);
    onProgress("Falling back to linear distribution...");
    const perImage = totalDuration / sequence.length;
    return sequence.map((item, i) => ({
      imageName: item.imageName,
      start: i * perImage,
      end: (i + 1) * perImage
    }));
  }
}
