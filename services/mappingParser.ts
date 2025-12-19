
import { SequenceItem } from '../types';

/**
 * Robustly parses a timestamp string (e.g. "01:23", "83", "1.5s") into seconds.
 */
function parseTimestamp(ts: string): number | string {
  const clean = ts.replace(/^["']|["']$/g, '').trim();
  // If it's a timestamp format (00:00 or pure number)
  if (/^(\d{1,2}:)?\d{1,2}:\d{1,2}$/.test(clean) || /^\d+(\.\d+)?s?$/.test(clean)) {
    const val = clean.replace(/s$/i, '');
    if (val.includes(':')) {
      const parts = val.split(':').map(Number);
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return parseFloat(val);
  }
  // Otherwise it's a script snippet
  return clean;
}

export async function parseMappingFile(content: string | File): Promise<SequenceItem[]> {
  let text: string;
  if (typeof content === 'string') {
    text = content;
  } else {
    text = await content.text();
  }

  const sequence: SequenceItem[] = [];

  // 1. Try JSON parsing
  try {
    const data = JSON.parse(text);
    if (Array.isArray(data)) {
      return data.map((item: any) => ({
        imageName: item.imageName || item.image,
        start: parseTimestamp(String(item.start)),
        end: parseTimestamp(String(item.end)),
      }));
    }
  } catch (e) {}

  // 2. Try the "Human Script Format" (Multi-line bullet points)
  // Permissive splitting for "Image X"
  const blocks = text.split(/Image\s+\d+/gi);
  const imageLabels = text.match(/Image\s+\d+\s*(?:\([^)]+\))?:?/gi) || [];

  if (blocks.length > 1 && imageLabels.length > 0) {
    for (let i = 0; i < imageLabels.length; i++) {
      const label = imageLabels[i].replace(/:$/, '').trim();
      const content = blocks[i + 1] || '';
      
      // Match STARTS: "text" or START: "text" (with any common bullet)
      const startRegex = /(?:STARTS?):\s*["']?([^"'\n]+)["']?/i;
      const endRegex = /(?:ENDS?):\s*["']?([^"'\n]+)["']?/i;
      
      const startMatch = content.match(startRegex);
      const endMatch = content.match(endRegex);
      
      if (startMatch && endMatch) {
        sequence.push({
          imageName: label,
          start: startMatch[1].trim(),
          end: endMatch[1].trim()
        });
      }
    }
  }

  // 3. Fallback to basic arrow/CSV if script format didn't yield results
  if (sequence.length === 0) {
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
    for (const line of lines) {
      const arrowRegex = /(.+?)\s*(?:->|→)\s*START:?\s*["']?([^"']+)["']?\s*(?:->|→)\s*END:?\s*["']?([^"']+)["']?/i;
      const arrowMatch = line.match(arrowRegex);
      if (arrowMatch) {
        sequence.push({
          imageName: arrowMatch[1].trim(),
          start: parseTimestamp(arrowMatch[2]),
          end: parseTimestamp(arrowMatch[3])
        });
      }
    }
  }

  if (sequence.length === 0) {
    throw new Error("Could not parse mapping. Ensure it follows the 'Image X (Prompt Y): • STARTS: \"...\" • ENDS: \"...\"' format.");
  }

  return sequence;
}
