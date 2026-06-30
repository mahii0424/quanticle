const fs = require('fs');
let c = fs.readFileSync('server.ts', 'utf8');

// Fix #1 & #2: Update chunk extraction prompt to ask for the same 6 fields as final output,
// and parse each chunk response with extractCleanJson() before synthesis

// Find the chunkPhase1 and chunkPhase2 blocks and fix them
const oldPhase1 = `      // Phase 1: Summarize each chunk independently
      const chunkSystemPrompt = "You are a scientific literature analyst. Extract key information from this section of a paper. Return ONLY valid JSON with these keys: claims, methods, results, limitations. If any field has no information, write \\"None found in this section.\\"";
      const chunkSummaries: string[] = [];

      for (let i = 0; i < chunks.length; i++) {
        console.log('[Quanticle] Analyzing section', (i + 1), 'of', chunks.length);
        const chunkPrompt = \`This is section \${i + 1} of \${chunks.length} of a scientific paper.

Extract from this excerpt:
(1) Key claims or findings mentioned
(2) Methods or techniques described
(3) Results or data points reported
(4) Limitations or caveats noted

If any section has no information, write "None found in this section."

Excerpt:
\${chunks[i]}\`;

        const chunkRes = await callAI(chunkPrompt, chunkSystemPrompt, "summarize-chunk");
        chunkSummaries.push(chunkRes);
      }

      // Phase 2: Synthesize all chunk summaries into final 6-field JSON
      console.log('[Quanticle] Synthesizing', chunkSummaries.length, 'section summaries');
      const synthSystemPrompt = "You are a scientific literature analyst synthesizing section summaries into a coherent paper summary. Return ONLY valid JSON.";
      const synthPrompt = \`Below are summaries of \${chunkSummaries.length} sections from a scientific paper.

Synthesize these section summaries into a coherent 6-section paper summary:
- Background: What is the context and motivation?
- Objectives: What did the authors aim to do?
- Methods: What experimental or analytical approaches were used?
- Key Results: What were the main findings?
- Limitations: What limitations were acknowledged or apparent?
- Conclusions: What did the authors conclude?

Return ONLY valid JSON with exactly these six keys: background, objectives, methods, key_results, limitations, conclusions.
Base your synthesis ONLY on the information present in the section summaries below. Never invent information.

Section summaries:
\${chunkSummaries.map((s, i) => \`\\n--- Section \${i + 1} ---\\n\${s}\`).join("\\n")}\`;

      const synthRes = await callAI(synthPrompt, synthSystemPrompt, "summarize-synthesize");
      parsedSummary = extractCleanJson(synthRes);`;

const newPhase = `      // Phase 1: Summarize each chunk independently (extract same 6 fields as final output)
      const chunkSystemPrompt = "You are a scientific literature analyst. Extract key information from this section of a paper. Return ONLY valid JSON with these keys: background, objectives, methods, key_results, limitations, conclusions. If any field has no information, write \\"None found in this section.\\"";
      const chunkSummaries: string[] = [];

      for (let i = 0; i < chunks.length; i++) {
        console.log('[Quanticle] Analyzing section', (i + 1), 'of', chunks.length);
        const chunkPrompt = \`This is section \${i + 1} of \${chunks.length} of a scientific paper.

Extract from this excerpt the following structured fields and return ONLY valid JSON:
- "background": Context and motivation described in this section (or "None found in this section.")
- "objectives": What the authors aimed to do in this section (or "None found in this section.")
- "methods": Experimental or analytical approaches described here (or "None found in this section.")
- "key_results": Main findings reported in this section (or "None found in this section.")
- "limitations": Limitations or caveats mentioned here (or "None found in this section.")
- "conclusions": Conclusions drawn in this section (or "None found in this section.")

Excerpt:
\${chunks[i]}\`;

        const chunkRes = await callAI(chunkPrompt, chunkSystemPrompt, "summarize-chunk");
        // Parse each chunk as JSON for structured input to synthesis step
        try {
          const parsed = extractCleanJson(chunkRes);
          chunkSummaries.push(JSON.stringify(parsed));
        } catch {
          chunkSummaries.push(chunkRes);
        }
      }

      // Phase 2: Synthesize all chunk summaries into final 6-field JSON
      console.log('[Quanticle] Synthesizing', chunkSummaries.length, 'section summaries');
      const synthSystemPrompt = "You are a scientific literature analyst synthesizing section summaries into a coherent paper summary. Return ONLY valid JSON.";
      const synthPrompt = \`Below are structured JSON summaries of \${chunkSummaries.length} sections from a scientific paper.

Merge these section-level summaries into a coherent paper-level summary with these six sections:
- Background: overall context and motivation
- Objectives: overall aims of the paper
- Methods: overall experimental approaches used
- Key Results: overall main findings
- Limitations: overall limitations
- Conclusions: overall conclusions

Return ONLY valid JSON with exactly these six keys: background, objectives, methods, key_results, limitations, conclusions.
Base your synthesis ONLY on the information present in the section summaries below. Never invent information.

Section summaries:
\${chunkSummaries.map((s, i) => \`\\n--- Section \${i + 1} ---\\n\${s}\`).join("\\n")}\`;

      const synthRes = await callAI(synthPrompt, synthSystemPrompt, "summarize-synthesize");
      parsedSummary = extractCleanJson(synthRes);`;

if (!c.includes(oldPhase1)) {
  console.error("ERROR: old phase1 block not found!");
  process.exit(1);
}

c = c.replace(oldPhase1, newPhase);
fs.writeFileSync('server.ts', c);
console.log("SUCCESS: Fixed chunk extraction fields and JSON parsing.");
