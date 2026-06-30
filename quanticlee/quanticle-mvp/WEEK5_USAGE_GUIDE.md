# Week 5 - Complete Usage Guide

## 🎯 How to Use Week 5 Components

This guide shows developers how to integrate and use all Week 5 components in the application.

---

## 1. Chat Interface

### Import and Setup

```typescript
import { ProtocolChat } from '@/app/components/ProtocolChat'

export function MyPage() {
  return (
    <ProtocolChat
      userId={1}
      onProtocolGenerated={(protocol) => {
        console.log('Protocol generated:', protocol)
        // Navigate to detail page
      }}
      onExecutionComplete={(results) => {
        console.log('Execution complete:', results)
      }}
    />
  )
}
```

### Features

- **Domain Detection**: Automatically detects domain from keywords
  ```
  User: "Generate PCR protocol"
  → Detected: pcr
  
  User: "enzyme kinetics simulation"
  → Detected: enzyme-kinetics
  ```

- **Progress Tracking**: Shows real-time progress
  ```
  Analyzing your request... (10%)
  Generating protocol using AI... (30%)
  Protocol generated successfully! (100%)
  ```

- **Action Buttons**: Execute, Export, Review inline
  ```
  [▶ Execute] [⬇ Export] [👁 Review]
  ```

---

## 2. Protocol Results Display

### Import and Setup

```typescript
import { ProtocolResults } from '@/app/components/ProtocolResults'

export function ResultsPage({ protocol, execution }) {
  return (
    <ProtocolResults
      protocol={protocol}
      execution={execution}
      isLoading={false}
      onRetry={() => handleRetry()}
      onExport={() => handleExport()}
    />
  )
}
```

### Tabs

**Overview Tab**
```typescript
// Shows:
- Protocol information
- Parameters with explanations
- Expected output
```

**Output Tab**
```typescript
// Shows:
- Standard output (stdout)
- Standard error (stderr)
- Return code
```

**Plots Tab**
```typescript
// Shows:
- Generated plots in grid
- Plot metadata
- Download buttons
```

**Logs Tab**
```typescript
// Shows:
- Execution summary
- Protocol code (toggleable)
- Execution metrics
```

**Metrics Tab**
```typescript
// Shows:
- Execution time: 0.75s
- Status: Success ✓
- Output volume: 42 lines
- Plots generated: 3
- Error output: None ✓
```

---

## 3. Notebook Viewer

### Import and Setup

```typescript
import { NotebookViewer } from '@/app/components/NotebookViewer'

export function NotebookPage({ notebook }) {
  return (
    <NotebookViewer
      notebook={notebook}
      title="My Protocol - Notebook"
      downloadable={true}
      onDownload={() => downloadNotebook()}
    />
  )
}
```

### Supported Notebook Features

**Code Cells**
```python
import numpy as np
import matplotlib.pyplot as plt

# Your code here
```

**Markdown Cells**
```markdown
# Title
## Subtitle
- List item 1
- List item 2
```

**Outputs**
```
Stream: stdout text
Execute Result: values
Error: tracebacks
Display: base64 images
```

### Navigation

- **View Tab**: Rendered notebook
- **Source Tab**: Raw JSON editor

---

## 4. Protocol Detail Page

### Route Setup

```typescript
// File: app/protocols/[id]/page.tsx
export default function ProtocolDetailPage() {
  // Automatic route handling
  // Access via: /protocols/123
}
```

### Navigation Tabs

```typescript
// Results Tab
<ProtocolResults />

// Notebook Tab
<NotebookViewer />

// Details Tab
- Protocol metadata
- Parameters
- User prompt
- Execution info

// Versions Tab
- Version history
- Execution records
```

### Quick Actions

```typescript
// Available buttons:
<button onClick={handleExecute}>▶ Execute</button>
<button onClick={handleExport}>⬇ Export</button>
<button onClick={handleDelete}>🗑 Delete</button>
```

---

## 5. Export Functionality

### Import and Use

```typescript
import {
  exportProtocol,
  downloadProtocol,
  copyProtocolToClipboard
} from '@/lib/export/protocol-exporter'

// Download as Jupyter notebook
downloadProtocol(protocol, 'ipynb', execution)

// Download as JSON
downloadProtocol(protocol, 'json', execution)

// Download as CSV
downloadProtocol(protocol, 'csv', execution)

// Download as Markdown
downloadProtocol(protocol, 'markdown', execution)

// Download as HTML
downloadProtocol(protocol, 'html', execution)

// Copy to clipboard
await copyProtocolToClipboard(protocol, 'json')
```

### Export Formats

| Format | Use Case | Output |
|--------|----------|--------|
| **ipynb** | Jupyter use | Complete notebook |
| **json** | Data import | Structured JSON |
| **csv** | Spreadsheet | CSV table |
| **markdown** | Documentation | .md file |
| **html** | Reports | Self-contained HTML |

---

## 6. Execution Progress

### Import and Setup

```typescript
import { ExecutionProgress, MiniExecutionProgress } from '@/app/components/ExecutionProgress'

// Full progress display
<ExecutionProgress
  isExecuting={true}
  stage="executing"
  progress={43}
  message="Running simulation..."
  startTime={Date.now()}
  plots={2}
  outputLines={156}
/>

// Mini progress indicator
<MiniExecutionProgress
  isExecuting={true}
  stage="executing"
  progress={43}
/>
```

### Stages

```
⏳ Queued     → Initial submission
🔍 Validating → Code validation
⚙️ Executing  → Running protocol
📊 Processing → Collecting results
✅ Complete   → Done
❌ Error      → Failed
```

### Real-time Updates

```typescript
// Setup polling
useEffect(() => {
  const interval = setInterval(() => {
    updateProgress({
      stage,
      progress,
      message
    })
  }, 500)
  return () => clearInterval(interval)
}, [])
```

---

## 7. Complete User Workflow

### Step 1: User Opens Chat

```
User navigates to /protocols/chat
```

### Step 2: Generate Protocol

```typescript
User types: "Generate PCR protocol for 500bp amplicon"
  ↓
System detects: domain = "pcr"
  ↓
System shows: "I detected PCR protocol. Correct?"
  ↓
User confirms
  ↓
System shows: Progress 10% → 30% → 100%
  ↓
Protocol generated: Shows in chat with action buttons
```

### Step 3: View Details

```typescript
User clicks: "👁 Review"
  ↓
Navigate to: /protocols/{id}
  ↓
Load tabs: Results | Notebook | Details | Versions
  ↓
Display protocol information
```

### Step 4: Execute Protocol

```typescript
User clicks: "▶ Execute"
  ↓
Show: ExecutionProgress component
  ↓
Poll: Every 500ms for updates
  ↓
Display: Elapsed time, progress, stage
  ↓
Complete: Show results in ProtocolResults
```

### Step 5: Export Results

```typescript
User clicks: "⬇ Export"
  ↓
Show: Export dialog
  ↓
User selects: Format (ipynb/json/csv/md/html)
  ↓
System generates: Export file
  ↓
Browser downloads: protocol_title.{ext}
```

---

## Code Examples

### Example 1: Chat Integration

```typescript
// pages/chat.tsx
'use client'

import { ProtocolChat } from '@/app/components/ProtocolChat'
import { useRouter } from 'next/navigation'

export default function ChatPage() {
  const router = useRouter()

  return (
    <div className="h-screen flex flex-col">
      <ProtocolChat
        userId={1}
        onProtocolGenerated={(protocol) => {
          router.push(`/protocols/${protocol.id}`)
        }}
      />
    </div>
  )
}
```

### Example 2: Results Integration

```typescript
// components/ProtocolView.tsx
'use client'

import { ProtocolResults } from '@/app/components/ProtocolResults'
import { protocolAPI } from '@/lib/api/protocol-client'
import { useEffect, useState } from 'react'

export function ProtocolView({ protocolId }: { protocolId: number }) {
  const [protocol, setProtocol] = useState(null)
  const [execution, setExecution] = useState(null)

  useEffect(() => {
    const fetch = async () => {
      const prot = await protocolAPI.getProtocol(protocolId)
      setProtocol(prot)

      try {
        const exec = await protocolAPI.getExecutionStatus(protocolId)
        setExecution(exec.data)
      } catch (e) {
        // Execution not available yet
      }
    }

    fetch()
    const interval = setInterval(fetch, 5000)
    return () => clearInterval(interval)
  }, [protocolId])

  if (!protocol) return <div>Loading...</div>

  return (
    <ProtocolResults
      protocol={protocol}
      execution={execution}
      onExport={() => {
        const { downloadProtocol } = require('@/lib/export/protocol-exporter')
        downloadProtocol(protocol, 'ipynb', execution)
      }}
    />
  )
}
```

### Example 3: Export Integration

```typescript
// components/ExportDialog.tsx
'use client'

import { exportProtocol, downloadProtocol } from '@/lib/export/protocol-exporter'

export function ExportDialog({ protocol, execution }) {
  const formats = ['ipynb', 'json', 'csv', 'markdown', 'html'] as const

  return (
    <div className="space-y-4">
      {formats.map((format) => (
        <button
          key={format}
          onClick={() => downloadProtocol(protocol, format, execution)}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Export as {format.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
```

---

## State Management

### Using Workflows

```typescript
import { createProtocolWorkflow } from '@/lib/workflows/protocol-workflow'

const workflow = createProtocolWorkflow(userId)

// Generate protocol
const result = await workflow.generateProtocol({
  domain: 'pcr',
  title: 'My Protocol',
  prompt: 'User request...',
  onProgress: (event) => {
    console.log('Progress:', event)
  }
})

// Execute protocol
const execResult = await workflow.executeProtocol(protocolId, {
  onProgress: (event) => {
    console.log('Execution progress:', event)
  }
})

// Complete lifecycle
const lifecycleResult = await workflow.completeProtocolLifecycle({
  domain: 'pcr',
  title: 'Complete Protocol',
  prompt: 'User request...',
  autoExecute: true,
  onProgress: (event) => {
    // Update UI with progress
  }
})
```

---

## Error Handling

### Component Error Handling

```typescript
// ProtocolChat
try {
  const result = await protocolAPI.generateProtocol(data)
  if (!result?.id) {
    throw new Error('Protocol generation failed')
  }
  setCurrentProtocol(result)
} catch (error) {
  const errorMessage = utils.extractErrorMessage(error)
  addMessage('assistant', `❌ **Error:** ${errorMessage}`)
}

// ProtocolResults
if (error) {
  return (
    <div className="p-4 bg-red-50 border border-red-200 rounded">
      <p className="text-red-700">{error}</p>
      <button onClick={onRetry}>🔄 Retry</button>
    </div>
  )
}
```

---

## Testing

### Running Week 5 Tests

```bash
# Run all Week 5 tests
npm run test -- week5.integration.test.ts

# Run specific test suite
npm run test -- week5.integration.test.ts -t "Chat Interface"

# Run with coverage
npm run test -- --coverage week5.integration.test.ts
```

### Test Examples

```typescript
// Chat interface test
it('should detect domain from message', () => {
  const message = 'Generate PCR protocol'
  const domain = detectDomain(message)
  expect(domain).toBe('pcr')
})

// Export test
it('should export to all formats', () => {
  const formats = ['ipynb', 'json', 'csv', 'markdown', 'html'] as const
  for (const format of formats) {
    const result = exportProtocol(protocol, format)
    expect(result.filename).toMatch(new RegExp(`\\.${format}$`))
  }
})

// Results display test
it('should render all result tabs', () => {
  render(<ProtocolResults protocol={protocol} execution={execution} />)
  expect(screen.getByText('📋 Overview')).toBeInTheDocument()
  expect(screen.getByText('📤 Output')).toBeInTheDocument()
  expect(screen.getByText('📊 Plots')).toBeInTheDocument()
  expect(screen.getByText('📝 Logs')).toBeInTheDocument()
  expect(screen.getByText('📈 Metrics')).toBeInTheDocument()
})
```

---

## Performance Tips

### Optimization

```typescript
// Memoize expensive calculations
const metrics = useMemo(() => {
  if (!execution?.output) return null
  return {
    executionTime: utils.formatDuration(execution.output.durationMs),
    durationMs: execution.output.durationMs,
    // ... more calculations
  }
}, [execution])

// Debounce rapid updates
const debouncedUpdate = utils.debounce(() => {
  fetchProtocol()
}, 500)

// Use polling intervals wisely
const interval = setInterval(() => {
  fetchProtocol() // Only if executing
}, isExecuting ? 500 : 5000)
```

---

## Accessibility

All components support:
- ✅ Keyboard navigation
- ✅ Screen readers (ARIA labels)
- ✅ High contrast
- ✅ Focus indicators
- ✅ Alt text for images

```typescript
// Example: Accessible button
<button
  onClick={handleExecute}
  aria-label="Execute protocol"
  aria-busy={isExecuting}
  disabled={isExecuting}
>
  ▶ Execute
</button>
```

---

## Troubleshooting

### Chat not detecting domain
```
Solution: Check domain keywords in /lib/config.ts DOMAINS config
Verify: Domain keywords include your text
Example: message.includes('pcr') → domain = 'pcr'
```

### Export fails
```
Solution: Verify protocol has all required fields
Check: id, title, domain, status, createdAt, updatedAt
Debug: Check browser console for error messages
```

### Notebook not displaying
```
Solution: Verify notebook JSON structure
Check: cells, metadata, nbformat, nbformat_minor
Fix: Use NotebookViewer's format validation
```

### Progress stuck
```
Solution: Check polling intervals are running
Verify: useEffect cleanup functions
Debug: Check browser network tab for API calls
```

---

## Summary

Week 5 provides:
- ✅ Complete chat interface
- ✅ Professional results display
- ✅ Notebook viewing
- ✅ Multiple export formats
- ✅ Real-time progress tracking
- ✅ Full test coverage
- ✅ Accessibility support
- ✅ Performance optimization

All components are production-ready and fully integrated!

---

*Week 5 Usage Guide - 2026-06-20*
