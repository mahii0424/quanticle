# Week 3: Protocol Generator Implementation Guide

Complete guide to understand and integrate the 6-stage protocol generation pipeline.

## 📚 Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    User Prompt                              │
└────────────────────┬────────────────────────────────────────┘
                     │
         ┌───────────▼──────────────┐
         │ Stage 1-2: Classifier    │  Keywords → Domain
         └───────────┬──────────────┘
                     │
         ┌───────────▼──────────────┐
         │ Stage 3: Prompt Builder  │  Add domain context
         └───────────┬──────────────┘
                     │
         ┌───────────▼──────────────┐
         │ Stage 4: LLM Call        │  Generate protocol JSON
         └───────────┬──────────────┘
                     │
         ┌───────────▼──────────────┐
         │ Stage 5: Validator       │  Zod schema check
         └───────────┬──────────────┘
                     │
         ┌───────────▼──────────────┐
         │ Stage 6: Notebook Gen    │  .ipynb format
         └───────────┬──────────────┘
                     │
         ┌───────────▼──────────────┐
         │ Database & Response      │  Save & return
         └──────────────────────────┘
```

---

## 🎯 Stage-by-Stage Breakdown

### Stage 1-2: Domain Classifier
**File**: `services/protocol-generator/src/stages/01-domain-classifier.ts`

**What it does**:
- Takes user prompt
- Matches against keyword lists
- Returns domain name or error
- No LLM needed (fast & cheap)

**Example**:
```typescript
classifyDomain("PCR protocol for 500bp")  // → 'pcr'
classifyDomain("enzyme kinetics model")   // → 'enzyme-kinetics'
classifyDomain("disease spread model")    // → 'sir'
```

**Keywords per domain**:
- PCR: "pcr", "dna amplification", "thermocycler", "primer"
- Enzyme: "enzyme", "michaelis-menten", "substrate", "kinetics"
- SIR: "disease", "epidemic", "sir model", "infection"
- Monte Carlo: "monte carlo", "stochastic", "bootstrap", "probability"
- PopGen: "allele", "hardy-weinberg", "drift", "genetics"

### Stage 3: Prompt Builder
**File**: `services/protocol-generator/src/stages/03-prompt-builder.ts`

**What it does**:
- Loads domain-specific template
- Injects governing equations
- Specifies JSON output format
- Combines with user prompt

**Domain templates include**:
- System prompt with governing equations
- JSON schema for validation
- Example parameters
- Instructions for "Explain Why"

**Example output**:
```
System: "You are a molecular biology expert..."
        [5 domain-specific templates]
        "[Governing equations for PCR]..."
        "Return JSON with exact structure:"
        
User: "Generate a PCR protocol based on..."
      "Key aspects to address:"
      "1. Clear title"
      "2. Detailed overview"
      "..."
```

### Stage 4: LLM Call
**File**: `services/protocol-generator/src/stages/04-llm-call.ts`

**What it does**:
- Sends system + user prompts to LLM
- Uses OpenAI-compatible API (Ollama)
- Forces JSON output mode
- Handles errors and retries

**Configuration**:
```
Model: qwen2.5-coder:7b (configurable)
Temperature: 0.2 (low for precision)
Max Tokens: 4000
Timeout: 2 minutes
Base URL: http://localhost:11434/v1
```

**Features**:
- Automatic JSON repair if needed
- Clear error messages
- Timeout handling
- Configurable parameters

### Stage 5: Validator
**File**: `services/protocol-generator/src/stages/05-validator.ts`

**What it does**:
- Validates protocol against Zod schema
- Checks all required fields
- Enforces minimum lengths
- Ensures scientific content

**Validation rules**:
- title: 5+ characters
- overview: 100+ characters
- parameters: at least 1
- code: must include "import"
- visualization: must include "plot"
- explainWhy: 50+ characters per parameter

**Example error**:
```
Validation failed: overview: String must contain at least 100 character(s)
```

### Stage 6: Notebook Generator
**File**: `services/protocol-generator/src/stages/06-notebook-generator.ts`

**What it does**:
- Converts protocol to .ipynb format
- Creates 7-cell structure
- Adds metadata
- Formats for Jupyter

**Notebook cells**:
1. **Markdown**: Title & Overview
2. **Code**: Python imports
3. **Code**: Parameters with Explain Why comments
4. **Code**: Main simulation code
5. **Code**: Visualization code
6. **Markdown**: Expected output description
7. **Markdown**: Troubleshooting tips (optional)

**Example cell**:
```python
# Annealing Temperature
# Explain Why: Calculated via Nearest Neighbor method (SantaLucia 1998)
# Standard formula: Tm - 3°C balances specificity and yield
annealing_temp = 60  # °C
```

---

## 🚀 Integration Steps

### Step 1: Ensure Dependencies Installed
```bash
cd services/protocol-generator
npm install axios zod
```

### Step 2: Verify Ollama Running
```bash
curl http://localhost:11434/api/tags
# Should return: {"models": [{"name": "qwen2.5-coder:7b", ...}]}
```

### Step 3: Run End-to-End Test
```typescript
import { runPipeline } from './services/protocol-generator/src/pipeline'

const result = await runPipeline(
  'Generate a PCR protocol for amplifying a 500bp DNA fragment'
)

console.log(result)
// {
//   success: true,
//   domain: 'pcr',
//   protocol: { title, overview, parameters, code, visualization, ... },
//   notebook: { cells: [...], metadata: {...}, nbformat: 4, ... },
//   executionTimeMs: 25000
// }
```

### Step 4: Wire Into API Endpoint
In `apps/web/app/api/protocols/generate/route.ts`:

```typescript
import { runPipelineWithRetry } from '@quanticle/protocol-generator'

// Inside POST handler:
const pipelineResult = await runPipelineWithRetry(body.prompt, 1)

if (!pipelineResult.success) {
  throw new Error(pipelineResult.error)
}

// Save to database
const protocol = await db.insert(protocols).values({
  userId: userId,
  domain: pipelineResult.domain,
  title: pipelineResult.protocol?.title,
  userPrompt: body.prompt,
  generatedNotebook: JSON.stringify(pipelineResult.notebook),
  status: 'complete',
  executionTimeMs: pipelineResult.executionTimeMs,
})
```

---

## 📊 Data Flow Example

**Input**:
```
User: "Generate a PCR protocol for 500bp amplification"
```

**Stage 1-2 Output**:
```
Domain: 'pcr'
```

**Stage 3 Output**:
```
System: "You are a molecular biologist expert..."
        [PCR governing equations]
        [JSON schema]
        
User: "Generate PCR protocol based on user request..."
```

**Stage 4 Output** (from LLM):
```json
{
  "title": "PCR Amplification of 500bp DNA Fragment",
  "overview": "This protocol optimizes...",
  "simulationType": "pcr",
  "parameters": [
    {
      "name": "annealingTemp",
      "value": 60,
      "unit": "°C",
      "explainWhy": "Calculated via Nearest Neighbor method..."
    },
    ...
  ],
  "code": "import numpy as np\n...",
  "visualization": "plt.plot(...)",
  "expectedOutput": "..."
}
```

**Stage 5 Output**:
```
✅ Validation passed
All required fields present
All lengths sufficient
Scientific content verified
```

**Stage 6 Output**:
```
{
  "cells": [
    { "cell_type": "markdown", "source": "# PCR Amplification..." },
    { "cell_type": "code", "source": "import numpy..." },
    ...
  ],
  "metadata": {...},
  "nbformat": 4,
  "nbformat_minor": 4
}
```

**Final Output**:
```
Protocol saved to database
Notebook ready for download
Execution time: 18 seconds
```

---

## 🧪 Testing the Pipeline

### Test 1: Domain Classification
```bash
curl -X POST http://localhost:3000/api/test/classifier \
  -d '{"prompt": "PCR protocol for 500bp DNA"}'
# Expected: { "domain": "pcr" }
```

### Test 2: Full Pipeline
```bash
curl -X POST http://localhost:3000/api/protocols/generate \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": 1,
    "prompt": "Generate a PCR protocol for 500bp amplification"
  }'
# Expected: { "success": true, "data": { "id": 1, "status": "complete" } }
```

### Test 3: Validate Protocol
```bash
# Test with invalid protocol
const invalid = { title: "x" }  // Too short
validateProtocol(invalid)
// Expected error: "title: String must contain at least 5 character(s)"
```

### Test 4: Generate Notebook
```typescript
import { generateNotebook } from './services/protocol-generator/src/stages/06-notebook-generator'

const notebook = generateNotebook(validProtocol)
console.log(notebook.cells.length)  // Should be 7
console.log(notebook.nbformat)      // Should be 4
```

---

## 🔧 Configuration

### Environment Variables
```bash
# .env.local
LITELLM_MODEL=local/ollama-qwen2.5-coder:7b
LITELLM_BASE_URL=http://localhost:11434/v1
NODE_ENV=development
```

### LLM Parameters
```typescript
// Can override in callLLM options
{
  model: 'local/ollama-qwen2.5-coder:7b',
  temperature: 0.2,           // Lower = more deterministic
  maxTokens: 4000,
  baseUrl: 'http://localhost:11434/v1'
}
```

---

## 📈 Error Handling

### Common Errors & Solutions

**Domain Classification**
```
Error: Could not classify protocol domain
Solution: Add domain keywords to prompt (e.g., "PCR", "enzyme", "disease")
```

**LLM Connection**
```
Error: LLM call failed: ECONNREFUSED
Solution: Ensure Ollama running (ollama serve)
```

**Validation Failure**
```
Error: Validation failed: code: String must include "import"
Solution: Ensure LLM prompt explains code must have imports
```

**JSON Parse Error**
```
Error: Failed to parse LLM response as JSON
Solution: Check if LLM is in JSON mode, try JSON repair
```

---

## 🎯 Next Steps

### Week 4: Stage 7 - Sandbox Execution
- Execute generated Python code
- Capture outputs and plots
- Handle errors gracefully
- Return execution results

### Week 5: Frontend Integration
- Chat interface for protocol generation
- Real-time progress updates
- Download .ipynb files
- Export SBML models (Tellurium)

### Weeks 6-8: Polish & Deploy
- Error recovery and retries
- Performance optimization
- User interface refinements
- Production deployment

---

## 📚 Reference

### Governing Equations by Domain

**PCR**:
- Product = Initial × 2^n
- Tm = SantaLucia(sequence) - 3°C
- Extension = length / 1000 min

**Enzyme Kinetics**:
- v = (Vmax × [S]) / (Km + [S])
- Efficiency = kcat / Km

**SIR/SEIR**:
- dS/dt = -β×S×I/N
- dI/dt = β×S×I/N - γ×I
- R₀ = β/γ

**Monte Carlo**:
- P(outcome) ≈ favorable/total
- CI = estimate ± (z×SE)

**Population Genetics**:
- p² + 2pq + q² = 1
- Δp = ±√[p(1-p)/2N]

---

*Last Updated: 2026-06-20*
*Week 3 Protocol Generator Implementation*
