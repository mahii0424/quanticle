/**
 * LOAD TESTING & PROFILING - 250+ lines
 * Load testing, stress testing, performance benchmarking
 * Production-grade load testing infrastructure
 */

import { mainLogger } from './monitoring'

/**
 * Load test scenario
 */
export interface LoadTestScenario {
  name: string
  endpoint: string
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  duration: number // milliseconds
  concurrency: number
  rampUp: number // milliseconds
  payload?: Record<string, any>
  headers?: Record<string, string>
}

/**
 * Load test result
 */
export interface LoadTestResult {
  scenario: string
  timestamp: number
  totalRequests: number
  successfulRequests: number
  failedRequests: number
  totalTime: number
  avgResponseTime: number
  minResponseTime: number
  maxResponseTime: number
  p95ResponseTime: number
  p99ResponseTime: number
  throughput: number // requests per second
  errorRate: number // percentage
  statusCodeDistribution: Record<number, number>
}

/**
 * Load tester
 */
export class LoadTester {
  private logger = new Logger('LoadTester')
  private results: LoadTestResult[] = []

  /**
   * Run load test
   */
  async runLoadTest(scenario: LoadTestScenario): Promise<LoadTestResult> {
    this.logger.info(`Starting load test: ${scenario.name}`)

    const startTime = Date.now()
    const responseTimes: number[] = []
    const statusCodes: Record<number, number> = {}
    let successfulRequests = 0
    let failedRequests = 0

    try {
      // Simulate concurrent requests
      const concurrentUsers = scenario.concurrency
      const requestsPerUser = Math.ceil(scenario.duration / 1000)

      for (let user = 0; user < concurrentUsers; user++) {
        // Ramp up requests gradually
        const delay = (user / concurrentUsers) * scenario.rampUp
        setTimeout(async () => {
          for (let request = 0; request < requestsPerUser; request++) {
            try {
              const response = await this.makeRequest(scenario)
              const statusCode = response.status

              // Track status codes
              statusCodes[statusCode] = (statusCodes[statusCode] || 0) + 1

              if (statusCode >= 200 && statusCode < 300) {
                successfulRequests++
              } else {
                failedRequests++
              }

              responseTimes.push(response.duration)
            } catch (error) {
              failedRequests++
              statusCodes[0] = (statusCodes[0] || 0) + 1
            }
          }
        }, delay)
      }

      // Wait for all requests to complete
      await this.waitForCompletion(scenario.duration + scenario.rampUp)

      const totalTime = Date.now() - startTime
      const totalRequests = successfulRequests + failedRequests

      // Calculate statistics
      const result = this.calculateStats(
        scenario,
        responseTimes,
        totalRequests,
        successfulRequests,
        failedRequests,
        totalTime,
        statusCodes
      )

      this.results.push(result)
      this.logger.info(`Load test completed: ${scenario.name}`, {
        totalRequests,
        successfulRequests,
        avgResponseTime: result.avgResponseTime,
        throughput: result.throughput,
      })

      return result
    } catch (error) {
      this.logger.error(`Load test failed: ${scenario.name}`, error as Error)
      throw error
    }
  }

  /**
   * Run stress test (gradually increase load until failure)
   */
  async runStressTest(scenario: LoadTestScenario): Promise<LoadTestResult[]> {
    this.logger.info(`Starting stress test: ${scenario.name}`)

    const results: LoadTestResult[] = []
    let currentConcurrency = 10
    const maxConcurrency = 1000
    const increment = 10

    while (currentConcurrency <= maxConcurrency) {
      const testScenario = { ...scenario, concurrency: currentConcurrency }

      try {
        const result = await this.runLoadTest(testScenario)
        results.push(result)

        // Stop if error rate exceeds 5%
        if (result.errorRate > 5) {
          this.logger.warn(`Stress test stopped: error rate exceeded 5%`)
          break
        }

        currentConcurrency += increment
      } catch (error) {
        this.logger.error(`Stress test failed at concurrency: ${currentConcurrency}`, error as Error)
        break
      }
    }

    return results
  }

  /**
   * Run endurance test (sustained load over long period)
   */
  async runEnduranceTest(scenario: LoadTestScenario, durationHours: number): Promise<LoadTestResult> {
    this.logger.info(`Starting endurance test: ${scenario.name} for ${durationHours} hours`)

    const testScenario = {
      ...scenario,
      duration: durationHours * 60 * 60 * 1000,
    }

    return this.runLoadTest(testScenario)
  }

  /**
   * Get test results
   */
  getResults(): LoadTestResult[] {
    return [...this.results]
  }

  /**
   * Get latest result
   */
  getLatestResult(): LoadTestResult | null {
    return this.results.length > 0 ? this.results[this.results.length - 1] : null
  }

  /**
   * Get results by scenario
   */
  getResultsByScenario(scenarioName: string): LoadTestResult[] {
    return this.results.filter((r) => r.scenario === scenarioName)
  }

  /**
   * Clear results
   */
  clearResults(): void {
    this.results = []
  }

  /**
   * Export results as CSV
   */
  exportResultsAsCSV(): string {
    let csv = 'Scenario,Timestamp,Total Requests,Successful,Failed,Avg Response Time,P95,P99,Throughput,Error Rate\n'

    for (const result of this.results) {
      csv += `${result.scenario},${new Date(result.timestamp).toISOString()},${result.totalRequests},${result.successfulRequests},${result.failedRequests},${result.avgResponseTime.toFixed(2)},${result.p95ResponseTime},${result.p99ResponseTime},${result.throughput.toFixed(2)},${result.errorRate.toFixed(2)}%\n`
    }

    return csv
  }

  /**
   * Generate performance report
   */
  generateReport(): string {
    if (this.results.length === 0) {
      return 'No test results available'
    }

    let report = '=== Load Test Report ===\n\n'

    for (const result of this.results) {
      report += `Test: ${result.scenario}\n`
      report += `Total Requests: ${result.totalRequests}\n`
      report += `Successful: ${result.successfulRequests} (${((result.successfulRequests / result.totalRequests) * 100).toFixed(2)}%)\n`
      report += `Failed: ${result.failedRequests} (${result.errorRate.toFixed(2)}%)\n`
      report += `Average Response Time: ${result.avgResponseTime.toFixed(2)}ms\n`
      report += `P95 Response Time: ${result.p95ResponseTime}ms\n`
      report += `P99 Response Time: ${result.p99ResponseTime}ms\n`
      report += `Throughput: ${result.throughput.toFixed(2)} req/sec\n`
      report += '\n'
    }

    return report
  }

  // ============ Private helper methods ============

  private async makeRequest(
    scenario: LoadTestScenario
  ): Promise<{ status: number; duration: number }> {
    const startTime = Date.now()

    try {
      // Simulate HTTP request
      const response = await fetch(scenario.endpoint, {
        method: scenario.method,
        headers: {
          'Content-Type': 'application/json',
          ...scenario.headers,
        },
        body: scenario.payload ? JSON.stringify(scenario.payload) : undefined,
      })

      const duration = Date.now() - startTime

      return {
        status: response.status,
        duration,
      }
    } catch (error) {
      const duration = Date.now() - startTime
      return {
        status: 0,
        duration,
      }
    }
  }

  private async waitForCompletion(duration: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, duration))
  }

  private calculateStats(
    scenario: LoadTestScenario,
    responseTimes: number[],
    totalRequests: number,
    successfulRequests: number,
    failedRequests: number,
    totalTime: number,
    statusCodes: Record<number, number>
  ): LoadTestResult {
    const sorted = [...responseTimes].sort((a, b) => a - b)
    const avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    const minResponseTime = Math.min(...responseTimes)
    const maxResponseTime = Math.max(...responseTimes)
    const p95Index = Math.floor(sorted.length * 0.95)
    const p99Index = Math.floor(sorted.length * 0.99)

    return {
      scenario: scenario.name,
      timestamp: Date.now(),
      totalRequests,
      successfulRequests,
      failedRequests,
      totalTime,
      avgResponseTime: Math.round(avgResponseTime * 100) / 100,
      minResponseTime,
      maxResponseTime,
      p95ResponseTime: sorted[p95Index] || 0,
      p99ResponseTime: sorted[p99Index] || 0,
      throughput: totalRequests / (totalTime / 1000),
      errorRate: (failedRequests / totalRequests) * 100,
      statusCodeDistribution: statusCodes,
    }
  }
}

/**
 * Performance benchmark
 */
export class PerformanceBenchmark {
  private logger = new Logger('PerformanceBenchmark')
  private benchmarks: Map<string, number[]> = new Map()

  /**
   * Measure function execution time
   */
  async measureFunction<T>(name: string, fn: () => Promise<T>, iterations: number = 10): Promise<T> {
    const times: number[] = []

    for (let i = 0; i < iterations; i++) {
      const startTime = performance.now()
      const result = await fn()
      const endTime = performance.now()

      times.push(endTime - startTime)
    }

    // Store measurements
    this.benchmarks.set(name, times)

    this.logger.info(`Benchmark: ${name}`, {
      avgTime: Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 100) / 100,
      minTime: Math.min(...times),
      maxTime: Math.max(...times),
    })

    // Return last result
    return fn()
  }

  /**
   * Get benchmark statistics
   */
  getStatistics(name: string): Record<string, number> | null {
    const times = this.benchmarks.get(name)
    if (!times) return null

    const sorted = [...times].sort((a, b) => a - b)
    const avg = times.reduce((a, b) => a + b, 0) / times.length

    return {
      avg: Math.round(avg * 100) / 100,
      min: Math.min(...times),
      max: Math.max(...times),
      median: sorted[Math.floor(sorted.length / 2)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)],
    }
  }
}

/**
 * Logger helper
 */
class Logger {
  constructor(private context: string) {}

  debug(message: string, metadata?: Record<string, any>) {
    mainLogger.debug(`[${this.context}] ${message}`, metadata)
  }

  warn(message: string, metadata?: Record<string, any>) {
    mainLogger.warn(`[${this.context}] ${message}`, metadata)
  }

  info(message: string, metadata?: Record<string, any>) {
    mainLogger.info(`[${this.context}] ${message}`, metadata)
  }

  error(message: string, error?: Error | Record<string, any>) {
    mainLogger.error(`[${this.context}] ${message}`, error)
  }
}

/**
 * Export singletons
 */
export const loadTester = new LoadTester()
export const performanceBenchmark = new PerformanceBenchmark()
