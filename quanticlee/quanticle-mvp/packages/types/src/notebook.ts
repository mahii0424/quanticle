/**
 * Jupyter notebook structure and types
 * Based on nbformat v4 specification
 */

export interface NotebookCell {
  cell_type: 'code' | 'markdown' | 'raw'
  metadata: Record<string, unknown>
  source: string | string[]
  execution_count?: number | null
  outputs?: CellOutput[]
}

export interface CodeCell extends NotebookCell {
  cell_type: 'code'
  execution_count: number | null
  outputs: CellOutput[]
}

export interface MarkdownCell extends NotebookCell {
  cell_type: 'markdown'
}

export interface RawCell extends NotebookCell {
  cell_type: 'raw'
}

export interface CellOutput {
  output_type: 'execute_result' | 'display_data' | 'stream' | 'error'
  [key: string]: unknown
}

export interface StreamOutput extends CellOutput {
  output_type: 'stream'
  name: 'stdout' | 'stderr'
  text: string | string[]
}

export interface DisplayDataOutput extends CellOutput {
  output_type: 'display_data'
  data: Record<string, unknown>
  metadata: Record<string, unknown>
}

export interface ExecuteResultOutput extends CellOutput {
  output_type: 'execute_result'
  execution_count: number
  data: Record<string, unknown>
  metadata: Record<string, unknown>
}

export interface ErrorOutput extends CellOutput {
  output_type: 'error'
  ename: string
  evalue: string
  traceback: string[]
}

export interface NotebookMetadata {
  kernelspec?: {
    display_name: string
    language: string
    name: string
  }
  language_info?: {
    name: string
    version: string
    [key: string]: unknown
  }
  [key: string]: unknown
}

export interface NotebookFormat {
  cells: NotebookCell[]
  metadata: NotebookMetadata
  nbformat: number
  nbformat_minor: number
}

/**
 * Create empty notebook
 */
export function createEmptyNotebook(): NotebookFormat {
  return {
    cells: [],
    metadata: {
      kernelspec: {
        display_name: 'Python 3',
        language: 'python',
        name: 'python3'
      },
      language_info: {
        name: 'python',
        version: '3.11'
      }
    },
    nbformat: 4,
    nbformat_minor: 4
  }
}

/**
 * Add markdown cell
 */
export function addMarkdownCell(
  notebook: NotebookFormat,
  content: string
): NotebookFormat {
  return {
    ...notebook,
    cells: [
      ...notebook.cells,
      {
        cell_type: 'markdown',
        metadata: {},
        source: content
      }
    ]
  }
}

/**
 * Add code cell
 */
export function addCodeCell(
  notebook: NotebookFormat,
  code: string,
  execution_count: number | null = null
): NotebookFormat {
  return {
    ...notebook,
    cells: [
      ...notebook.cells,
      {
        cell_type: 'code',
        execution_count,
        metadata: {},
        outputs: [],
        source: code
      }
    ]
  }
}
