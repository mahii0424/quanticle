import * as pdfjsLib from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Use the local worker from node_modules (CDN version doesn't match 6.x)
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export async function extractTextFromPDF(file: File, onProgress?: (msg: string) => void): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  
  if (onProgress) onProgress("Reading your PDF... (step 1 of 5)");
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  const maxPages = Math.min(numPages, 20);
  let fullText = "";

  for (let i = 1; i <= maxPages; i++) {
    if (onProgress) onProgress(`Extracting page ${i} of ${maxPages}... (step 1 of 5)`);
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(" ");
    fullText += pageText + "\n";
  }

  if (fullText.trim().length < 100) {
    throw new Error("PDF_TOO_SHORT");
  }

  return fullText.trim();
}

/**
 * Chunk a large text into overlapping windows for sequential processing.
 * Each chunk is ~4000 chars with ~500 char overlap.
 */
export function chunkText(text: string, chunkSize: number = 4000, overlap: number = 500): string[] {
  if (text.length <= chunkSize) return [text];
  
  const chunks: string[] = [];
  let start = 0;
  
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end));
    start += chunkSize - overlap;
  }
  
  return chunks;
}

/**
 * Summarize a chunk with a focused extraction prompt.
 */
export function createChunkPrompt(chunk: string, chunkIndex: number, totalChunks: number): string {
  return `This is section ${chunkIndex + 1} of ${totalChunks} of a scientific paper.

Extract from this excerpt:
(1) Key claims or findings mentioned
(2) Methods or techniques described
(3) Results or data points reported
(4) Limitations or caveats noted

If any section has no information, write "None found in this section."

Excerpt:
${chunk}`;
}

/**
 * Create the aggregation prompt to synthesize chunk summaries.
 */
export function createSynthesisPrompt(chunkSummaries: string[]): string {
  return `Below are summaries of ${chunkSummaries.length} sections from a scientific paper.

Synthesize these section summaries into a coherent 6-section paper summary:
- Background: What is the context and motivation?
- Objectives: What did the authors aim to do?
- Methods: What experimental or analytical approaches were used?
- Key Results: What were the main findings?
- Limitations: What limitations were acknowledged or apparent?
- Conclusions: What did the authors conclude?

Return the synthesis as a valid JSON object with exactly these six keys: background, objectives, methods, key_results, limitations, conclusions.

Section summaries:
${chunkSummaries.map((s, i) => `\n--- Section ${i + 1} ---\n${s}`).join("\n")}`;
}

export interface ExtractedMetadata {
  title: string;
  authors: string;
  abstract: string;
  doi: string;
  year: number | null;
  journal: string;
}

export function parseMetadataFromText(text: string): ExtractedMetadata {
  // Parse against the first 2000 characters
  const head = text.substring(0, 2000);
  const lines = head.split("\n").map(l => l.trim()).filter(l => l.length > 0);
  
  // Title: find first substantial line (not too short, not starting with digits/metadata)
  let title = "";
  for (const line of lines) {
    if (line.length > 20 && 
        !line.toLowerCase().includes("doi:") && 
        !line.toLowerCase().includes("http") && 
        !line.toLowerCase().includes("vol.") &&
        !/^\d+$/.test(line)) {
      title = line.slice(0, 150);
      break;
    }
  }

  // DOI: scan for standard DOI pattern: 10.XXXX/XXXXX
  const doiRegex = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/;
  const doiMatch = head.match(doiRegex);
  const doi = doiMatch ? doiMatch[1] : "";

  // Year: scan for 4-digit numbers between 1950 and current year
  const currentYear = new Date().getFullYear();
  const yearRegex = /\b(19[5-9]\d|20[0-2]\d)\b/g;
  let year: number | null = null;
  let yearMatches = head.match(yearRegex);
  if (yearMatches) {
    for (const match of yearMatches) {
      const yr = Number(match);
      if (yr >= 1950 && yr <= currentYear) {
        year = yr;
        break;
      }
    }
  }

  // Abstract: find "Abstract" header and take the next few hundred characters
  let abstract = "";
  const abstractIndex = head.toLowerCase().indexOf("abstract");
  if (abstractIndex !== -1) {
    let rawAbstract = head.slice(abstractIndex + 8).trim();
    if (rawAbstract.startsWith(":") || rawAbstract.startsWith("-")) {
      rawAbstract = rawAbstract.slice(1).trim();
    }
    abstract = rawAbstract.slice(0, 500).trim();
  }

  // Authors: parse the line after Title if it looks like authors list
  let authors = "";
  const titleIndex = lines.indexOf(title);
  if (titleIndex !== -1 && lines[titleIndex + 1]) {
    const candidate = lines[titleIndex + 1];
    if (candidate.length > 5 && candidate.length < 120 && !candidate.toLowerCase().includes("abstract")) {
      authors = candidate;
    }
  }

  return {
    title,
    authors,
    abstract,
    doi,
    year,
    journal: ""
  };
}
