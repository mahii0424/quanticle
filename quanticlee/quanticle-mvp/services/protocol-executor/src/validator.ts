/**
 * Code validation for Python protocols
 * Checks for dangerous operations before execution
 */

import {
  CodeValidationResult,
  ValidationError,
  ValidationWarning,
} from './types'

// Dangerous Python patterns that should not be executed
const DANGEROUS_PATTERNS = [
  /import\s+os\s*$/m,
  /import\s+subprocess/m,
  /import\s+sys\s*$/m,
  /__import__/,
  /exec\s*\(/,
  /eval\s*\(/,
  /compile\s*\(/,
  /open\s*\(\s*["']\/etc\/passwd/,
  /os\.system/,
  /subprocess\.call/,
  /subprocess\.run/,
  /subprocess\.Popen/,
]

// Allowed imports for scientific computing
const SAFE_IMPORTS = [
  'numpy',
  'scipy',
  'pandas',
  'matplotlib',
  'sklearn',
  'seaborn',
  'json',
  'math',
  'random',
  'statistics',
  'csv',
  'datetime',
  'time',
  'itertools',
  'functools',
]

// Warnings for potentially problematic patterns
const WARNING_PATTERNS = [
  {
    pattern: /input\s*\(/,
    message: 'User input() may hang during execution',
  },
  {
    pattern: /while\s+True/,
    message: 'Infinite loop detected - may timeout',
  },
  {
    pattern: /time\.sleep/,
    message: 'Long sleep detected - may slow execution',
  },
]

/**
 * Validate Python code before execution
 */
export function validateCode(code: string): CodeValidationResult {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []

  // Check for dangerous patterns
  for (const pattern of DANGEROUS_PATTERNS) {
    const match = code.match(pattern)
    if (match) {
      errors.push({
        message: `Dangerous operation detected: ${pattern.source}`,
      })
    }
  }

  // Check imports
  const importLines = code.split('\n').filter((line) => line.includes('import'))
  for (const importLine of importLines) {
    // Extract imported module
    const match = importLine.match(/import\s+(\w+)/)
    if (match) {
      const module = match[1]
      if (!SAFE_IMPORTS.includes(module)) {
        // Allow from imports
        if (!importLine.includes('from')) {
          errors.push({
            message: `Import of '${module}' is not allowed. Use: ${SAFE_IMPORTS.join(', ')}`,
          })
        }
      }
    }
  }

  // Check for warnings
  const lines = code.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    for (const { pattern, message } of WARNING_PATTERNS) {
      if (pattern.test(line)) {
        warnings.push({
          line: i + 1,
          message,
        })
      }
    }
  }

  // Must have matplotlib imports for visualization
  if (code.includes('plt.') && !code.includes('matplotlib')) {
    errors.push({
      message: 'matplotlib import required for plotting (import matplotlib.pyplot as plt)',
    })
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Check if code contains matplotlib plot commands
 */
export function hasPlotCommands(code: string): boolean {
  return /plt\.(show|savefig|plot|scatter|bar|hist)/.test(code)
}

/**
 * Extract plot filenames from code
 */
export function extractPlotPaths(code: string): string[] {
  const matches = code.match(/plt\.savefig\s*\(\s*["']([^"']+)["']/g)
  if (!matches) return []

  return matches.map((match) => {
    const pathMatch = match.match(/["']([^"']+)["']/)
    return pathMatch ? pathMatch[1] : ''
  })
}
