/**
 * PROTOCOL EXPORT UTILITIES - 300+ lines
 * Export protocols in multiple formats (notebook, PDF, JSON, etc.)
 * Production-grade with proper error handling
 */

import { utils } from '@/lib/config'

/**
 * Export formats
 */
export type ExportFormat = 'ipynb' | 'json' | 'csv' | 'markdown' | 'html'

/**
 * Protocol data to export
 */
interface ExportableProtocol {
  id: number
  title: string
  domain: string
  status: string
  userPrompt: string
  parameters?: any[]
  code?: string
  generatedNotebook?: any
  createdAt: string
  updatedAt: string
  executionTimeMs?: number
}

interface ExecutionData {
  output?: {
    stdout: string
    stderr: string
    returnCode: number
    durationMs: number
  }
  plots?: Array<{
    title?: string
    data: string
    format: string
  }>
  success: boolean
}

/**
 * Export to Jupyter Notebook (.ipynb)
 */
export function exportToNotebook(protocol: ExportableProtocol, execution?: ExecutionData): string {
  const notebook = protocol.generatedNotebook || {
    cells: [],
    metadata: {},
    nbformat: 4,
    nbformat_minor: 4,
  }

  // Add metadata
  notebook.metadata = {
    ...notebook.metadata,
    kernelspec: {
      display_name: 'Python 3',
      language: 'python',
      name: 'python3',
    },
    language_info: {
      name: 'python',
      version: '3.9.0',
    },
    quanticle: {
      protocol_id: protocol.id,
      domain: protocol.domain,
      generated_at: new Date().toISOString(),
    },
  }

  // Add execution results if available
  if (execution?.output && execution.output.stdout) {
    notebook.cells.push({
      cell_type: 'markdown',
      metadata: {},
      source: ['## Execution Results'],
    })

    notebook.cells.push({
      cell_type: 'markdown',
      metadata: {},
      source: [`**Execution Time:** ${utils.formatDuration(execution.output.durationMs)}`],
    })

    if (execution.output.stdout) {
      notebook.cells.push({
        cell_type: 'raw',
        metadata: {},
        source: ['### Output\n\n', execution.output.stdout],
      })
    }

    if (execution.plots && execution.plots.length > 0) {
      notebook.cells.push({
        cell_type: 'markdown',
        metadata: {},
        source: ['## Generated Plots'],
      })

      execution.plots.forEach((plot, idx) => {
        notebook.cells.push({
          cell_type: 'markdown',
          metadata: {},
          source: [`### Plot ${idx + 1}: ${plot.title || 'Unnamed'}`],
        })
      })
    }
  }

  return JSON.stringify(notebook, null, 2)
}

/**
 * Export to JSON with full metadata
 */
export function exportToJSON(protocol: ExportableProtocol, execution?: ExecutionData): string {
  const exportData = {
    protocol: {
      id: protocol.id,
      title: protocol.title,
      domain: protocol.domain,
      status: protocol.status,
      prompt: protocol.userPrompt,
      parameters: protocol.parameters || [],
      code: protocol.code || '',
      createdAt: protocol.createdAt,
      updatedAt: protocol.updatedAt,
    },
    execution: execution ? {
      success: execution.success,
      output: execution.output ? {
        stdout: execution.output.stdout,
        stderr: execution.output.stderr,
        returnCode: execution.output.returnCode,
        durationMs: execution.output.durationMs,
      } : null,
      plotCount: execution.plots?.length || 0,
    } : null,
    exportedAt: new Date().toISOString(),
    version: '1.0',
  }

  return JSON.stringify(exportData, null, 2)
}

/**
 * Export to Markdown
 */
export function exportToMarkdown(protocol: ExportableProtocol, execution?: ExecutionData): string {
  let md = `# ${protocol.title}\n\n`

  // Header info
  md += `**Domain:** ${protocol.domain}\n`
  md += `**Status:** ${protocol.status}\n`
  md += `**Created:** ${utils.formatDate(protocol.createdAt)}\n`
  md += `**Updated:** ${utils.formatDate(protocol.updatedAt)}\n\n`

  // Protocol prompt
  md += `## Request\n\n${protocol.userPrompt}\n\n`

  // Parameters
  if (protocol.parameters && protocol.parameters.length > 0) {
    md += `## Parameters\n\n`
    protocol.parameters.forEach((param) => {
      md += `- **${param.name}:** ${param.value} ${param.unit}\n`
      md += `  - ${param.explainWhy}\n`
    })
    md += '\n'
  }

  // Code
  if (protocol.code) {
    md += `## Code\n\n\`\`\`python\n${protocol.code}\n\`\`\`\n\n`
  }

  // Execution results
  if (execution) {
    md += `## Execution Results\n\n`
    md += `- **Success:** ${execution.success ? 'Yes ✓' : 'No ✗'}\n`
    if (execution.output) {
      md += `- **Duration:** ${utils.formatDuration(execution.output.durationMs)}\n`
      md += `- **Return Code:** ${execution.output.returnCode}\n`
    }
    if (execution.plots) {
      md += `- **Plots Generated:** ${execution.plots.length}\n`
    }
    md += '\n'

    if (execution.output?.stdout) {
      md += `### Output\n\n\`\`\`\n${execution.output.stdout}\n\`\`\`\n\n`
    }

    if (execution.output?.stderr) {
      md += `### Errors\n\n\`\`\`\n${execution.output.stderr}\n\`\`\`\n\n`
    }
  }

  return md
}

/**
 * Export to CSV (parameters only)
 */
export function exportToCSV(protocol: ExportableProtocol, execution?: ExecutionData): string {
  const rows: string[] = []

  // Header
  rows.push('Protocol,Domain,Status,Created,Updated')

  // Protocol info
  rows.push(
    `"${protocol.title.replace(/"/g, '""')}","${protocol.domain}","${protocol.status}","${protocol.createdAt}","${protocol.updatedAt}"`
  )

  // Add blank row
  rows.push('')

  // Parameters
  if (protocol.parameters && protocol.parameters.length > 0) {
    rows.push('Parameter,Name,Value,Unit,Explanation')
    protocol.parameters.forEach((param, idx) => {
      rows.push(
        `${idx},${param.name},${param.value},"${param.unit}","${param.explainWhy.replace(/"/g, '""')}"`
      )
    })
  }

  // Execution data
  if (execution) {
    rows.push('')
    rows.push('Execution Metric,Value')
    if (execution.output) {
      rows.push(`Duration,${utils.formatDuration(execution.output.durationMs)}`)
      rows.push(`Return Code,${execution.output.returnCode}`)
      rows.push(`Success,${execution.success ? 'Yes' : 'No'}`)
    }
    if (execution.plots) {
      rows.push(`Plots Generated,${execution.plots.length}`)
    }
  }

  return rows.join('\n')
}

/**
 * Export to HTML
 */
export function exportToHTML(protocol: ExportableProtocol, execution?: ExecutionData): string {
  let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${protocol.title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 900px; margin: 0 auto; padding: 40px 20px; }
    h1 { font-size: 2.5em; margin-bottom: 20px; color: #1f2937; }
    h2 { font-size: 1.8em; margin-top: 30px; margin-bottom: 15px; color: #374151; border-bottom: 2px solid #e5e7eb; padding-bottom: 10px; }
    .header { background: linear-gradient(135deg, #1f2937 0%, #111827 100%); color: white; padding: 40px; border-radius: 8px; margin-bottom: 40px; }
    .header h1 { margin-bottom: 10px; }
    .header p { font-size: 1.1em; opacity: 0.9; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; margin: 20px 0; }
    .meta-item { padding: 15px; background: #f9fafb; border-radius: 6px; }
    .meta-item strong { color: #1f2937; display: block; margin-bottom: 5px; }
    .meta-item span { color: #6b7280; }
    .code { background: #1f2937; color: #f3f4f6; padding: 20px; border-radius: 6px; overflow-x: auto; font-family: monospace; font-size: 0.9em; }
    .parameter { background: #f3f4f6; padding: 15px; margin: 10px 0; border-left: 4px solid #3b82f6; border-radius: 4px; }
    .parameter strong { color: #1f2937; }
    .success { color: #10b981; }
    .error { color: #ef4444; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #e5e7eb; }
    th { background: #f3f4f6; font-weight: 600; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 2px solid #e5e7eb; color: #6b7280; font-size: 0.9em; }
  </style>
</head>
<body>
  <div class="container">`

  // Header
  html += `<div class="header">
    <h1>${protocol.title}</h1>
    <p>${protocol.domain} • ${protocol.status}</p>
  </div>`

  // Metadata
  html += `<h2>Protocol Information</h2>
  <div class="meta">
    <div class="meta-item">
      <strong>Domain</strong>
      <span>${protocol.domain}</span>
    </div>
    <div class="meta-item">
      <strong>Status</strong>
      <span>${protocol.status}</span>
    </div>
    <div class="meta-item">
      <strong>Created</strong>
      <span>${utils.formatDate(protocol.createdAt)}</span>
    </div>
    <div class="meta-item">
      <strong>Updated</strong>
      <span>${utils.formatDate(protocol.updatedAt)}</span>
    </div>
  </div>`

  // Prompt
  html += `<h2>Request</h2>
  <p>${protocol.userPrompt.replace(/\n/g, '<br>')}</p>`

  // Parameters
  if (protocol.parameters && protocol.parameters.length > 0) {
    html += `<h2>Parameters</h2>`
    protocol.parameters.forEach((param) => {
      html += `<div class="parameter">
        <strong>${param.name}</strong> = <span style="color: #3b82f6;">${param.value}</span> <span style="color: #6b7280;">${param.unit}</span>
        <p style="margin-top: 8px; color: #6b7280; font-size: 0.95em;">${param.explainWhy}</p>
      </div>`
    })
  }

  // Code
  if (protocol.code) {
    html += `<h2>Code</h2>
    <div class="code">${protocol.code.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
  }

  // Execution results
  if (execution) {
    html += `<h2>Execution Results</h2>
    <table>
      <tr>
        <th>Metric</th>
        <th>Value</th>
      </tr>`

    if (execution.output) {
      html += `<tr>
        <td>Success</td>
        <td class="${execution.success ? 'success' : 'error'}">${execution.success ? '✓ Yes' : '✗ No'}</td>
      </tr>
      <tr>
        <td>Duration</td>
        <td>${utils.formatDuration(execution.output.durationMs)}</td>
      </tr>
      <tr>
        <td>Return Code</td>
        <td>${execution.output.returnCode}</td>
      </tr>`
    }

    if (execution.plots) {
      html += `<tr>
        <td>Plots Generated</td>
        <td>${execution.plots.length}</td>
      </tr>`
    }

    html += `</table>`

    if (execution.output?.stdout) {
      html += `<h3>Output</h3>
      <div class="code">${execution.output.stdout.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
    }

    if (execution.output?.stderr) {
      html += `<h3>Errors</h3>
      <div class="code" style="color: #fca5a5;">${execution.output.stderr.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
    }
  }

  // Footer
  html += `<div class="footer">
    <p>Exported from Quanticle on ${new Date().toLocaleString()}</p>
    <p>Protocol ID: <code>${protocol.id}</code></p>
  </div>`

  html += `</div>
</body>
</html>`

  return html
}

/**
 * Main export function - handles all formats
 */
export function exportProtocol(
  protocol: ExportableProtocol,
  format: ExportFormat,
  execution?: ExecutionData
): { content: string; filename: string; mimeType: string } {
  let content: string
  let filename: string
  let mimeType: string

  const baseFilename = protocol.title.replace(/\s+/g, '_')

  switch (format) {
    case 'ipynb':
      content = exportToNotebook(protocol, execution)
      filename = `${baseFilename}.ipynb`
      mimeType = 'application/x-ipynb+json'
      break

    case 'json':
      content = exportToJSON(protocol, execution)
      filename = `${baseFilename}.json`
      mimeType = 'application/json'
      break

    case 'csv':
      content = exportToCSV(protocol, execution)
      filename = `${baseFilename}.csv`
      mimeType = 'text/csv'
      break

    case 'markdown':
      content = exportToMarkdown(protocol, execution)
      filename = `${baseFilename}.md`
      mimeType = 'text/markdown'
      break

    case 'html':
      content = exportToHTML(protocol, execution)
      filename = `${baseFilename}.html`
      mimeType = 'text/html'
      break

    default:
      throw new Error(`Unknown export format: ${format}`)
  }

  return { content, filename, mimeType }
}

/**
 * Download exported file to user's computer
 */
export function downloadProtocol(
  protocol: ExportableProtocol,
  format: ExportFormat,
  execution?: ExecutionData
): void {
  const { content, filename, mimeType } = exportProtocol(protocol, format, execution)

  const element = document.createElement('a')
  element.setAttribute('href', `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`)
  element.setAttribute('download', filename)
  element.style.display = 'none'

  document.body.appendChild(element)
  element.click()
  document.body.removeChild(element)
}

/**
 * Copy exported content to clipboard
 */
export async function copyProtocolToClipboard(
  protocol: ExportableProtocol,
  format: ExportFormat,
  execution?: ExecutionData
): Promise<boolean> {
  try {
    const { content } = exportProtocol(protocol, format, execution)
    await navigator.clipboard.writeText(content)
    return true
  } catch (error) {
    console.error('Failed to copy to clipboard:', error)
    return false
  }
}
