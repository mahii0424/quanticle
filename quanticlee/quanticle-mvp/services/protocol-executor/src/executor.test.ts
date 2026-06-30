/**
 * Tests for protocol executor
 */

import { describe, it, expect } from 'vitest'
import { executeProtocol } from './executor'
import { validateCode } from './validator'

describe('Code Validator', () => {
  it('should accept valid scientific code', () => {
    const code = `
import numpy as np
import matplotlib.pyplot as plt

x = np.linspace(0, 10, 100)
y = np.sin(x)
plt.plot(x, y)
plt.savefig('plot.png')
print('Plot generated')
`
    const result = validateCode(code)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('should reject dangerous imports', () => {
    const code = 'import os\nos.system("rm -rf /")'
    const result = validateCode(code)
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('should reject exec and eval', () => {
    const code = 'exec("dangerous code")'
    const result = validateCode(code)
    expect(result.valid).toBe(false)
  })

  it('should warn about infinite loops', () => {
    const code = `
while True:
    print("looping")
`
    const result = validateCode(code)
    expect(result.warnings.length).toBeGreaterThan(0)
  })

  it('should allow scipy imports', () => {
    const code = 'from scipy import stats'
    const result = validateCode(code)
    expect(result.valid).toBe(true)
  })
})

describe('Protocol Executor', () => {
  it('should execute simple Python code', async () => {
    const code = 'print("Hello, World!")'
    const result = await executeProtocol({ code })

    expect(result.success).toBe(true)
    expect(result.output?.stdout).toContain('Hello, World!')
    expect(result.output?.returnCode).toBe(0)
  })

  it('should handle syntax errors', async () => {
    const code = 'print("unclosed'
    const result = await executeProtocol({ code })

    expect(result.success).toBe(false)
    expect(result.output?.stderr).toMatch(/SyntaxError|EOF|invalid syntax/)
  })

  it('should reject empty code', async () => {
    const result = await executeProtocol({ code: '' })
    expect(result.success).toBe(false)
    expect(result.error).toContain('empty')
  })

  it('should execute numpy calculations', async () => {
    const code = `
import numpy as np
x = np.array([1, 2, 3, 4, 5])
mean = np.mean(x)
print(f"Mean: {mean}")
`
    const result = await executeProtocol({ code })

    expect(result.success).toBe(true)
    expect(result.output?.stdout).toContain('Mean: 3')
  })

  it('should capture stderr separately', async () => {
    const code = `
import sys
print("stdout message")
print("stderr message", file=sys.stderr)
`
    const result = await executeProtocol({ code })

    expect(result.success).toBe(true)
    expect(result.output?.stdout).toContain('stdout message')
    expect(result.output?.stderr).toContain('stderr message')
  })

  it('should enforce timeout', async () => {
    const code = `
import time
time.sleep(10)
`
    const result = await executeProtocol({ code, timeout: 1000 })

    // Timeout should occur
    expect(result.output?.durationMs).toBeLessThan(5000)
  })

  it('should respect timeout boundaries', async () => {
    const code = 'print("quick")'

    // Min timeout
    const result1 = await executeProtocol({ code, timeout: 100 })
    expect(result1.output?.returnCode).toBe(0)

    // Max timeout
    const result2 = await executeProtocol({ code, timeout: 1000000 })
    expect(result2.output?.returnCode).toBe(0)
  })
})
