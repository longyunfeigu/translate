// Web Translation Plugin - E2E测试运行器
// Comprehensive E2E Test Runner

const E2ETestFramework = require('./e2e-test-framework');
const fs = require('fs');
const path = require('path');

/**
 * E2E测试运行器
 * 统一运行所有端到端测试并生成综合报告
 */
class E2ETestRunner {
  constructor() {
    this.framework = new E2ETestFramework();
    this.testSuites = [];
    this.overallReport = {
      startTime: null,
      endTime: null,
      suites: [],
      summary: {
        totalSuites: 0,
        passedSuites: 0,
        failedSuites: 0,
        totalTests: 0,
        passedTests: 0,
        failedTests: 0,
        successRate: 0
      },
      performance: {},
      errors: [],
      recommendations: []
    };
  }

  /**
   * 注册测试套件
   */
  registerTestSuite(name, testFunction, options = {}) {
    this.testSuites.push({
      name,
      testFunction,
      options,
      priority: options.priority || 1,
      timeout: options.timeout || 30000,
      retryCount: options.retryCount || 0
    });
  }

  /**
   * 运行所有测试套件
   */
  async runAllTests() {
    console.log('🚀 开始运行Web Translation Plugin端到端测试套件\n');
    console.log('=' + '='.repeat(70));
    
    this.overallReport.startTime = Date.now();
    
    // 按优先级排序测试套件
    const sortedSuites = this.testSuites.sort((a, b) => b.priority - a.priority);
    
    for (const suite of sortedSuites) {
      await this.runTestSuite(suite);
    }
    
    this.overallReport.endTime = Date.now();
    
    // 生成综合报告
    await this.generateComprehensiveReport();
    
    console.log('\n' + '='.repeat(70));
    console.log('✨ E2E测试套件执行完成');
    
    return this.overallReport;
  }

  /**
   * 运行单个测试套件
   */
  async runTestSuite(suite) {
    console.log(`\n📋 开始执行测试套件: ${suite.name}`);
    console.log('-'.repeat(50));
    
    const suiteStartTime = Date.now();
    let suiteReport = {
      name: suite.name,
      startTime: suiteStartTime,
      endTime: null,
      duration: 0,
      passed: false,
      tests: [],
      errors: [],
      metrics: {}
    };
    
    try {
      // 重置框架状态
      this.framework.reset();
      
      // 执行测试套件
      const testResults = await this.executeWithTimeout(
        suite.testFunction,
        suite.timeout
      );
      
      suiteReport.endTime = Date.now();
      suiteReport.duration = suiteReport.endTime - suiteStartTime;
      
      // 收集测试结果
      const frameworkReport = this.framework.generateReport();
      suiteReport.tests = frameworkReport.tests;
      suiteReport.errors = frameworkReport.errors;
      suiteReport.metrics = frameworkReport.performance;
      
      // 判断套件是否通过
      const failedTests = suiteReport.tests.filter(test => !test.passed);
      suiteReport.passed = failedTests.length === 0;
      
      // 输出套件结果
      if (suiteReport.passed) {
        console.log(`✅ ${suite.name} - 通过 (${suiteReport.duration}ms)`);
        this.overallReport.summary.passedSuites++;
      } else {
        console.log(`❌ ${suite.name} - 失败 (${failedTests.length}个测试失败)`);
        this.overallReport.summary.failedSuites++;
      }
      
      console.log(`   测试数: ${suiteReport.tests.length}, 通过: ${suiteReport.tests.filter(t => t.passed).length}, 失败: ${failedTests.length}`);
      
    } catch (error) {
      suiteReport.endTime = Date.now();
      suiteReport.duration = suiteReport.endTime - suiteStartTime;
      suiteReport.passed = false;
      suiteReport.errors.push({
        error: error.message,
        stack: error.stack,
        timestamp: Date.now()
      });
      
      console.log(`❌ ${suite.name} - 执行异常: ${error.message}`);
      this.overallReport.summary.failedSuites++;
    }
    
    // 添加到总报告
    this.overallReport.suites.push(suiteReport);
    this.overallReport.summary.totalSuites++;
    
    // 汇总测试统计
    this.overallReport.summary.totalTests += suiteReport.tests.length;
    this.overallReport.summary.passedTests += suiteReport.tests.filter(t => t.passed).length;
    this.overallReport.summary.failedTests += suiteReport.tests.filter(t => !t.passed).length;
  }

  /**
   * 带超时的执行函数
   */
  async executeWithTimeout(testFunction, timeout) {
    return new Promise(async (resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`测试套件执行超时 (${timeout}ms)`));
      }, timeout);
      
      try {
        await testFunction(this.framework);
        clearTimeout(timeoutId);
        resolve();
      } catch (error) {
        clearTimeout(timeoutId);
        reject(error);
      }
    });
  }

  /**
   * 生成综合报告
   */
  async generateComprehensiveReport() {
    const totalDuration = this.overallReport.endTime - this.overallReport.startTime;
    
    // 计算成功率
    if (this.overallReport.summary.totalTests > 0) {
      this.overallReport.summary.successRate = 
        (this.overallReport.summary.passedTests / this.overallReport.summary.totalTests * 100).toFixed(2);
    }
    
    // 计算性能统计
    this.calculatePerformanceMetrics();
    
    // 生成建议
    this.generateRecommendations();
    
    // 输出控制台报告
    this.printConsoleReport(totalDuration);
    
    // 保存详细报告到文件
    await this.saveReportToFile();
  }

  /**
   * 计算性能指标
   */
  calculatePerformanceMetrics() {
    const allTests = this.overallReport.suites.flatMap(suite => suite.tests);
    const durations = allTests
      .map(test => test.metrics?.duration)
      .filter(duration => duration !== undefined);
    
    if (durations.length > 0) {
      this.overallReport.performance = {
        totalTests: allTests.length,
        averageDuration: durations.reduce((sum, d) => sum + d, 0) / durations.length,
        maxDuration: Math.max(...durations),
        minDuration: Math.min(...durations),
        totalDuration: durations.reduce((sum, d) => sum + d, 0)
      };
    }
  }

  /**
   * 生成改进建议
   */
  generateRecommendations() {
    const recommendations = [];
    
    // 基于成功率的建议
    if (this.overallReport.summary.successRate < 95) {
      recommendations.push({
        type: 'quality',
        message: `测试成功率为${this.overallReport.summary.successRate}%，建议检查失败的测试用例并修复相关问题`
      });
    }
    
    // 基于性能的建议
    if (this.overallReport.performance.averageDuration > 1000) {
      recommendations.push({
        type: 'performance',
        message: `平均测试耗时${this.overallReport.performance.averageDuration.toFixed(2)}ms，建议优化测试执行效率`
      });
    }
    
    // 基于错误的建议
    const totalErrors = this.overallReport.suites.reduce((sum, suite) => sum + suite.errors.length, 0);
    if (totalErrors > 0) {
      recommendations.push({
        type: 'reliability',
        message: `发现${totalErrors}个执行错误，建议检查测试环境和代码稳定性`
      });
    }
    
    // 基于套件失败率的建议
    if (this.overallReport.summary.failedSuites > 0) {
      const failedSuiteNames = this.overallReport.suites
        .filter(suite => !suite.passed)
        .map(suite => suite.name);
      
      recommendations.push({
        type: 'coverage',
        message: `失败的测试套件: ${failedSuiteNames.join(', ')}。建议优先修复这些核心功能`
      });
    }
    
    this.overallReport.recommendations = recommendations;
  }

  /**
   * 打印控制台报告
   */
  printConsoleReport(totalDuration) {
    console.log('\n📊 综合测试报告');
    console.log('=' + '='.repeat(40));
    
    console.log('\n📈 总体统计:');
    console.log(`  测试套件: ${this.overallReport.summary.totalSuites} (通过: ${this.overallReport.summary.passedSuites}, 失败: ${this.overallReport.summary.failedSuites})`);
    console.log(`  测试用例: ${this.overallReport.summary.totalTests} (通过: ${this.overallReport.summary.passedTests}, 失败: ${this.overallReport.summary.failedTests})`);
    console.log(`  成功率: ${this.overallReport.summary.successRate}%`);
    console.log(`  总耗时: ${totalDuration}ms (${(totalDuration/1000).toFixed(2)}秒)`);
    
    if (Object.keys(this.overallReport.performance).length > 0) {
      console.log('\n⚡ 性能指标:');
      console.log(`  平均测试耗时: ${this.overallReport.performance.averageDuration.toFixed(2)}ms`);
      console.log(`  最大测试耗时: ${this.overallReport.performance.maxDuration.toFixed(2)}ms`);
      console.log(`  最小测试耗时: ${this.overallReport.performance.minDuration.toFixed(2)}ms`);
    }
    
    // 输出各套件概况
    console.log('\n🔍 套件详情:');
    this.overallReport.suites.forEach(suite => {
      const status = suite.passed ? '✅' : '❌';
      const passedTests = suite.tests.filter(t => t.passed).length;
      console.log(`  ${status} ${suite.name}: ${passedTests}/${suite.tests.length} (${suite.duration}ms)`);
    });
    
    // 输出建议
    if (this.overallReport.recommendations.length > 0) {
      console.log('\n💡 改进建议:');
      this.overallReport.recommendations.forEach((rec, index) => {
        console.log(`  ${index + 1}. [${rec.type.toUpperCase()}] ${rec.message}`);
      });
    }
    
    // 最终结论
    console.log('\n🎯 测试结论:');
    if (this.overallReport.summary.successRate >= 95) {
      console.log('  ✅ 测试结果优秀，扩展功能稳定可靠');
    } else if (this.overallReport.summary.successRate >= 85) {
      console.log('  ⚠️  测试结果良好，建议修复失败的测试用例');
    } else {
      console.log('  ❌ 测试结果需要改进，存在较多功能问题');
    }
  }

  /**
   * 保存报告到文件
   */
  async saveReportToFile() {
    try {
      const reportsDir = path.join(__dirname, 'reports');
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const reportPath = path.join(reportsDir, `e2e-test-report-${timestamp}.json`);
      
      await fs.promises.writeFile(
        reportPath, 
        JSON.stringify(this.overallReport, null, 2),
        'utf8'
      );
      
      console.log(`\n📄 详细报告已保存: ${reportPath}`);
      
      // 也生成一个简化的HTML报告
      await this.generateHTMLReport(reportsDir, timestamp);
      
    } catch (error) {
      console.error('保存报告失败:', error.message);
    }
  }

  /**
   * 生成HTML报告
   */
  async generateHTMLReport(reportsDir, timestamp) {
    const htmlContent = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Web Translation Plugin - E2E测试报告</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 20px; background: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        h1 { color: #2c3e50; border-bottom: 3px solid #3498db; padding-bottom: 10px; }
        h2 { color: #34495e; margin-top: 30px; }
        .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin: 20px 0; }
        .metric { background: #ecf0f1; padding: 15px; border-radius: 5px; text-align: center; }
        .metric .value { font-size: 24px; font-weight: bold; color: #2c3e50; }
        .metric .label { color: #7f8c8d; margin-top: 5px; }
        .success { color: #27ae60; }
        .error { color: #e74c3c; }
        .warning { color: #f39c12; }
        .suite { margin: 15px 0; padding: 15px; border-left: 4px solid #ddd; background: #fafafa; }
        .suite.passed { border-color: #27ae60; }
        .suite.failed { border-color: #e74c3c; }
        .recommendations { background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 5px; margin: 20px 0; }
        table { width: 100%; border-collapse: collapse; margin: 15px 0; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background-color: #f8f9fa; font-weight: 600; }
        .status-passed { color: #27ae60; font-weight: bold; }
        .status-failed { color: #e74c3c; font-weight: bold; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🔧 Web Translation Plugin - E2E测试报告</h1>
        
        <div class="summary">
            <div class="metric">
                <div class="value ${this.overallReport.summary.successRate >= 95 ? 'success' : 'error'}">${this.overallReport.summary.successRate}%</div>
                <div class="label">测试成功率</div>
            </div>
            <div class="metric">
                <div class="value">${this.overallReport.summary.totalTests}</div>
                <div class="label">总测试数</div>
            </div>
            <div class="metric">
                <div class="value">${this.overallReport.summary.totalSuites}</div>
                <div class="label">测试套件</div>
            </div>
            <div class="metric">
                <div class="value">${((this.overallReport.endTime - this.overallReport.startTime) / 1000).toFixed(2)}s</div>
                <div class="label">总耗时</div>
            </div>
        </div>

        <h2>📋 测试套件概况</h2>
        ${this.overallReport.suites.map(suite => `
        <div class="suite ${suite.passed ? 'passed' : 'failed'}">
            <h3>${suite.passed ? '✅' : '❌'} ${suite.name}</h3>
            <p>测试数: ${suite.tests.length} | 通过: ${suite.tests.filter(t => t.passed).length} | 失败: ${suite.tests.filter(t => !t.passed).length} | 耗时: ${suite.duration}ms</p>
        </div>
        `).join('')}

        ${this.overallReport.recommendations.length > 0 ? `
        <h2>💡 改进建议</h2>
        <div class="recommendations">
            <ul>
                ${this.overallReport.recommendations.map(rec => `<li><strong>[${rec.type.toUpperCase()}]</strong> ${rec.message}</li>`).join('')}
            </ul>
        </div>
        ` : ''}

        <h2>📊 详细测试结果</h2>
        <table>
            <thead>
                <tr>
                    <th>测试套件</th>
                    <th>测试名称</th>
                    <th>状态</th>
                    <th>耗时 (ms)</th>
                    <th>备注</th>
                </tr>
            </thead>
            <tbody>
                ${this.overallReport.suites.map(suite => 
                  suite.tests.map(test => `
                    <tr>
                        <td>${suite.name}</td>
                        <td>${test.name}</td>
                        <td class="status-${test.passed ? 'passed' : 'failed'}">${test.passed ? 'PASS' : 'FAIL'}</td>
                        <td>${test.metrics?.duration ? test.metrics.duration.toFixed(2) : 'N/A'}</td>
                        <td>${test.message || ''}</td>
                    </tr>
                  `).join('')
                ).join('')}
            </tbody>
        </table>

        <p style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; color: #7f8c8d; text-align: center;">
            报告生成时间: ${new Date().toLocaleString('zh-CN')}
        </p>
    </div>
</body>
</html>`;

    const htmlPath = path.join(reportsDir, `e2e-test-report-${timestamp}.html`);
    await fs.promises.writeFile(htmlPath, htmlContent, 'utf8');
    console.log(`📄 HTML报告已保存: ${htmlPath}`);
  }
}

module.exports = E2ETestRunner;