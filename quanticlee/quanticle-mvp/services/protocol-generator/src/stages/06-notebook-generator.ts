/**
 * Stage 6: Notebook Generator
 * Converts validated protocol into Jupyter notebook format
 * Creates cells for overview, parameters, code, and expected output
 */

import { GeneratedProtocol, NotebookFormat, NotebookCell } from '../types'

/**
 * Create empty notebook
 */
function createEmptyNotebook(): NotebookFormat {
  return {
    cells: [],
    metadata: {
      kernelspec: {
        display_name: 'Python 3',
        language: 'python',
        name: 'python3',
      },
      language_info: {
        name: 'python',
        version: '3.11',
      },
    },
    nbformat: 4,
    nbformat_minor: 4,
  }
}

/**
 * Add markdown cell
 */
function addMarkdownCell(notebook: NotebookFormat, content: string): NotebookFormat {
  return {
    ...notebook,
    cells: [
      ...notebook.cells,
      {
        cell_type: 'markdown',
        metadata: {},
        source: content,
        execution_count: null,
        outputs: [],
      } as NotebookCell,
    ],
  }
}

/**
 * Add code cell
 */
function addCodeCell(notebook: NotebookFormat, code: string): NotebookFormat {
  return {
    ...notebook,
    cells: [
      ...notebook.cells,
      {
        cell_type: 'code',
        metadata: {},
        source: code,
        execution_count: null,
        outputs: [],
      } as NotebookCell,
    ],
  }
}

/**
 * Generate Jupyter notebook from validated protocol
 */
export function generateNotebook(protocol: GeneratedProtocol): NotebookFormat {
  let notebook = createEmptyNotebook()

  // Cell 1: Title and Overview
  const titleMarkdown = `# ${protocol.title}

${protocol.overview}`

  notebook = addMarkdownCell(notebook, titleMarkdown)

  // Cell 2: Imports
  const importsCode = `import numpy as np
import matplotlib.pyplot as plt
from scipy import integrate, stats
import pandas as pd
import warnings
warnings.filterwarnings('ignore')`

  notebook = addCodeCell(notebook, importsCode)

  // Cell 3: Parameters with Explain Why comments
  let parametersCode = '# Protocol Parameters\n'
  parametersCode += '# Each parameter includes scientific justification\n\n'

  for (const param of protocol.parameters) {
    parametersCode += `# ${param.name}\n`
    parametersCode += `# Explain Why: ${param.explainWhy}\n`
    parametersCode += `${param.name} = ${
      typeof param.value === 'string' ? `"${param.value}"` : param.value
    }${param.unit ? ` # ${param.unit}` : ''}\n\n`
  }

  notebook = addCodeCell(notebook, parametersCode)

  // Cell 4: Main simulation code
  notebook = addCodeCell(notebook, protocol.code)

  // Cell 5: Visualization
  notebook = addCodeCell(notebook, protocol.visualization)

  // Cell 6: Expected Output Description
  const outputMarkdown = `## Expected Output

${protocol.expectedOutput}

This output confirms the simulation is working correctly and demonstrates the biological phenomenon being modeled.`

  notebook = addMarkdownCell(notebook, outputMarkdown)

  // Cell 7: Troubleshooting Tips (if provided)
  if (protocol.troubleshootingTips && protocol.troubleshootingTips.length > 0) {
    let troubleshootingMarkdown = `## Troubleshooting\n\n`
    troubleshootingMarkdown += `If you encounter issues, try these solutions:\n\n`
    for (const tip of protocol.troubleshootingTips) {
      troubleshootingMarkdown += `- ${tip}\n`
    }
    notebook = addMarkdownCell(notebook, troubleshootingMarkdown)
  }

  return notebook
}

/**
 * Convert notebook to JSON string
 */
export function notebookToJson(notebook: NotebookFormat): string {
  return JSON.stringify(notebook, null, 2)
}

/**
 * Format notebook for display
 */
export function formatNotebookForDisplay(notebook: NotebookFormat): string {
  let output = `# Notebook Summary\n\n`
  output += `## Cells: ${notebook.cells.length}\n\n`

  for (let i = 0; i < notebook.cells.length; i++) {
    const cell = notebook.cells[i]
    output += `### Cell ${i + 1} (${cell.cell_type})\n`

    if (typeof cell.source === 'string') {
      output += cell.source.substring(0, 200) + (cell.source.length > 200 ? '...' : '')
    } else {
      output += cell.source.join('').substring(0, 200) + '...'
    }
    output += '\n\n'
  }

  return output
}
