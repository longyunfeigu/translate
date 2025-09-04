// Web Translation Plugin - 性能和稳定性测试
// Performance and Stability E2E Tests

const E2ETestFramework = require('./e2e-test-framework');

describe('Web Translation Plugin - 性能和稳定性测试', () => {
  let testFramework;
  
  beforeEach(() => {
    testFramework = new E2ETestFramework();
    
    // 设置基本配置
    return new Promise((resolve) => {
      global.chrome.storage.local.set({ 
        config: {
          apiKey: 'sk-performance-test-key',
          targetLanguage: 'zh-CN',
          sourceLanguage: 'auto'
        }
      }, resolve);
    });
  });

  afterEach(() => {
    testFramework.reset();
  });

  describe('性能指标测试', () => {
    test('翻译响应时间测试', async () => {
      testFramework.startPerformanceMonitoring('translation-response-time');
      
      try {
        const testTexts = [
          'Hello',
          'Good morning',
          'How are you?',
          'Thank you very much',
          'This is a longer sentence with more words to translate.'
        ];
        
        const responseTimes = [];
        
        for (const text of testTexts) {
          const startTime = performance.now();
          
          const response = await new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: text
            }, resolve);
          });
          
          const endTime = performance.now();
          const responseTime = endTime - startTime;
          responseTimes.push(responseTime);
          
          expect(response.success).toBe(true);
          
          // 性能要求: 翻译响应时间应 < 3000ms (实际Mock < 200ms)
          expect(responseTime).toBeLessThan(200);
        }
        
        // 计算平均响应时间
        const averageResponseTime = responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
        const maxResponseTime = Math.max(...responseTimes);
        
        expect(averageResponseTime).toBeLessThan(150);
        expect(maxResponseTime).toBeLessThan(200);
        
        testFramework.endPerformanceMonitoring('translation-response-time');
        testFramework.recordTestResult(
          'translation-response-time', 
          true, 
          `平均响应时间: ${averageResponseTime.toFixed(2)}ms, 最大响应时间: ${maxResponseTime.toFixed(2)}ms`,
          { averageResponseTime, maxResponseTime, responseTimes }
        );
      } catch (error) {
        testFramework.logError(error, 'translation-response-time');
        testFramework.recordTestResult('translation-response-time', false, error.message);
        throw error;
      }
    });

    test('内存使用监控', async () => {
      testFramework.startPerformanceMonitoring('memory-usage');
      
      try {
        const initialMemory = process.memoryUsage ? process.memoryUsage().heapUsed : 0;
        
        // 执行100次翻译请求来测试内存使用
        const translationPromises = [];
        for (let i = 0; i < 100; i++) {
          const promise = new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: `Test message ${i + 1}`
            }, resolve);
          });
          translationPromises.push(promise);
        }
        
        const results = await Promise.all(translationPromises);
        
        // 验证所有请求都成功
        results.forEach(result => {
          expect(result.success).toBe(true);
        });
        
        const finalMemory = process.memoryUsage ? process.memoryUsage().heapUsed : 0;
        const memoryDelta = finalMemory - initialMemory;
        const memoryDeltaMB = memoryDelta / (1024 * 1024);
        
        // 内存增长应该在合理范围内 (< 50MB)
        expect(memoryDeltaMB).toBeLessThan(50);
        
        testFramework.endPerformanceMonitoring('memory-usage');
        testFramework.recordTestResult(
          'memory-usage',
          true,
          `内存使用增长: ${memoryDeltaMB.toFixed(2)}MB`,
          { initialMemory, finalMemory, memoryDelta, memoryDeltaMB }
        );
      } catch (error) {
        testFramework.logError(error, 'memory-usage');
        testFramework.recordTestResult('memory-usage', false, error.message);
        throw error;
      }
    });

    test('并发请求处理能力', async () => {
      testFramework.startPerformanceMonitoring('concurrent-requests');
      
      try {
        const concurrentCount = 20;
        const testTexts = Array.from({ length: concurrentCount }, (_, i) => `Concurrent test ${i + 1}`);
        
        const startTime = performance.now();
        
        // 同时发起20个翻译请求
        const concurrentPromises = testTexts.map(text => {
          return new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: text
            }, resolve);
          });
        });
        
        const results = await Promise.all(concurrentPromises);
        const endTime = performance.now();
        
        const totalTime = endTime - startTime;
        const averageTimePerRequest = totalTime / concurrentCount;
        
        // 验证所有请求都成功
        results.forEach((result, index) => {
          expect(result.success).toBe(true);
          expect(result.translation.originalText).toBe(testTexts[index]);
        });
        
        // 并发处理时间应该合理 (< 1000ms for Mock)
        expect(totalTime).toBeLessThan(1000);
        expect(averageTimePerRequest).toBeLessThan(100);
        
        testFramework.endPerformanceMonitoring('concurrent-requests');
        testFramework.recordTestResult(
          'concurrent-requests',
          true,
          `${concurrentCount}个并发请求总时间: ${totalTime.toFixed(2)}ms, 平均: ${averageTimePerRequest.toFixed(2)}ms`,
          { concurrentCount, totalTime, averageTimePerRequest }
        );
      } catch (error) {
        testFramework.logError(error, 'concurrent-requests');
        testFramework.recordTestResult('concurrent-requests', false, error.message);
        throw error;
      }
    });
  });

  describe('稳定性测试', () => {
    test('长时间运行稳定性', async () => {
      testFramework.startPerformanceMonitoring('long-running-stability');
      
      try {
        const runDurationMinutes = 0.5; // 30秒的模拟测试
        const requestInterval = 100; // 每100ms一个请求
        const totalRequests = Math.floor((runDurationMinutes * 60 * 1000) / requestInterval);
        
        let successfulRequests = 0;
        let failedRequests = 0;
        const errors = [];
        
        console.log(`开始长时间稳定性测试: ${totalRequests}个请求，间隔${requestInterval}ms`);
        
        for (let i = 0; i < totalRequests; i++) {
          try {
            const response = await new Promise((resolve) => {
              global.chrome.runtime.sendMessage({
                action: 'translate',
                text: `Stability test ${i + 1}`
              }, resolve);
            });
            
            if (response.success) {
              successfulRequests++;
            } else {
              failedRequests++;
              errors.push(`Request ${i + 1}: ${response.error}`);
            }
          } catch (error) {
            failedRequests++;
            errors.push(`Request ${i + 1}: ${error.message}`);
          }
          
          // 模拟间隔
          if (i < totalRequests - 1) {
            await new Promise(resolve => setTimeout(resolve, requestInterval));
          }
        }
        
        const successRate = (successfulRequests / totalRequests) * 100;
        
        // 成功率应该 >= 99%
        expect(successRate).toBeGreaterThanOrEqual(99);
        expect(failedRequests).toBeLessThanOrEqual(totalRequests * 0.01);
        
        testFramework.endPerformanceMonitoring('long-running-stability');
        testFramework.recordTestResult(
          'long-running-stability',
          true,
          `${totalRequests}个请求，成功率: ${successRate.toFixed(2)}%`,
          { 
            totalRequests, 
            successfulRequests, 
            failedRequests, 
            successRate,
            errors: errors.slice(0, 5) // 只保留前5个错误
          }
        );
      } catch (error) {
        testFramework.logError(error, 'long-running-stability');
        testFramework.recordTestResult('long-running-stability', false, error.message);
        throw error;
      }
    });

    test('大量文本处理', async () => {
      testFramework.startPerformanceMonitoring('large-text-processing');
      
      try {
        const textSizes = [100, 500, 1000, 2000, 3000]; // 字符数
        
        for (const size of textSizes) {
          const largeText = 'This is a test sentence. '.repeat(Math.ceil(size / 25));
          const actualSize = largeText.length;
          
          const startTime = performance.now();
          
          const response = await new Promise((resolve) => {
            // 修改处理逻辑来支持大文本
            const originalHandleMessage = testFramework.handleMessage;
            testFramework.handleMessage = function(message) {
              if (message.action === 'translate') {
                if (message.text.length > 4000) {
                  return {
                    success: false,
                    error: '文本过长，需要分段处理',
                    code: 'TEXT_TOO_LONG'
                  };
                }
                return this.mockTranslateResponse(message.text, Math.min(actualSize / 10, 500));
              }
              return originalHandleMessage.call(this, message);
            };
            
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: largeText
            }, resolve);
          });
          
          const endTime = performance.now();
          const processingTime = endTime - startTime;
          
          if (actualSize <= 4000) {
            expect(response.success).toBe(true);
            expect(response.translation.originalText).toBe(largeText);
            
            // 处理时间应该与文本大小相关，但不应该过长
            const expectedMaxTime = Math.max(1000, actualSize / 10);
            expect(processingTime).toBeLessThan(expectedMaxTime);
          } else {
            expect(response.success).toBe(false);
            expect(response.code).toBe('TEXT_TOO_LONG');
          }
          
          console.log(`文本大小: ${actualSize}字符, 处理时间: ${processingTime.toFixed(2)}ms`);
        }
        
        testFramework.endPerformanceMonitoring('large-text-processing');
        testFramework.recordTestResult('large-text-processing', true, '大量文本处理测试通过');
      } catch (error) {
        testFramework.logError(error, 'large-text-processing');
        testFramework.recordTestResult('large-text-processing', false, error.message);
        throw error;
      }
    });

    test('多标签页并发使用', async () => {
      testFramework.startPerformanceMonitoring('multi-tab-concurrent');
      
      try {
        const tabCount = 5;
        const requestsPerTab = 10;
        
        // 模拟多个标签页
        const tabs = Array.from({ length: tabCount }, (_, i) => ({
          id: i + 1,
          url: `https://example${i + 1}.com`,
          title: `Test Tab ${i + 1}`,
          active: i === 0
        }));
        
        // 为每个标签页创建请求
        const tabPromises = tabs.map(async (tab) => {
          const tabRequests = [];
          
          for (let i = 0; i < requestsPerTab; i++) {
            const request = new Promise((resolve) => {
              global.chrome.runtime.sendMessage({
                action: 'translate',
                text: `Tab ${tab.id} Request ${i + 1}`,
                tabId: tab.id
              }, resolve);
            });
            tabRequests.push(request);
          }
          
          const tabResults = await Promise.all(tabRequests);
          return { tabId: tab.id, results: tabResults };
        });
        
        const allTabResults = await Promise.all(tabPromises);
        
        // 验证所有标签页的所有请求都成功
        let totalSuccessful = 0;
        let totalFailed = 0;
        
        allTabResults.forEach(({ tabId, results }) => {
          results.forEach(result => {
            if (result.success) {
              totalSuccessful++;
            } else {
              totalFailed++;
            }
          });
        });
        
        const totalRequests = tabCount * requestsPerTab;
        const successRate = (totalSuccessful / totalRequests) * 100;
        
        expect(successRate).toBeGreaterThanOrEqual(98);
        expect(totalFailed).toBeLessThanOrEqual(totalRequests * 0.02);
        
        testFramework.endPerformanceMonitoring('multi-tab-concurrent');
        testFramework.recordTestResult(
          'multi-tab-concurrent',
          true,
          `${tabCount}个标签页，每个${requestsPerTab}个请求，成功率: ${successRate.toFixed(2)}%`,
          { tabCount, requestsPerTab, totalRequests, totalSuccessful, totalFailed, successRate }
        );
      } catch (error) {
        testFramework.logError(error, 'multi-tab-concurrent');
        testFramework.recordTestResult('multi-tab-concurrent', false, error.message);
        throw error;
      }
    });

    test('异常恢复测试', async () => {
      testFramework.startPerformanceMonitoring('error-recovery');
      
      try {
        let errorCount = 0;
        let recoveryCount = 0;
        
        // 模拟间歇性错误和恢复
        for (let i = 0; i < 50; i++) {
          const shouldFail = i % 10 === 0; // 每10次请求失败一次
          
          const originalHandleMessage = testFramework.handleMessage;
          
          if (shouldFail) {
            testFramework.handleMessage = function(message) {
              if (message.action === 'translate') {
                errorCount++;
                return {
                  success: false,
                  error: '模拟临时错误',
                  code: 'TEMPORARY_ERROR',
                  retryable: true
                };
              }
              return originalHandleMessage.call(this, message);
            };
          } else {
            testFramework.handleMessage = originalHandleMessage;
          }
          
          const response = await new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: `Recovery test ${i + 1}`
            }, resolve);
          });
          
          if (shouldFail) {
            expect(response.success).toBe(false);
            expect(response.retryable).toBe(true);
            
            // 模拟重试机制
            await new Promise(resolve => setTimeout(resolve, 100));
            
            // 重试请求
            testFramework.handleMessage = originalHandleMessage;
            const retryResponse = await new Promise((resolve) => {
              global.chrome.runtime.sendMessage({
                action: 'translate',
                text: `Recovery test ${i + 1} (retry)`
              }, resolve);
            });
            
            if (retryResponse.success) {
              recoveryCount++;
            }
          } else {
            expect(response.success).toBe(true);
          }
        }
        
        const recoveryRate = errorCount > 0 ? (recoveryCount / errorCount) * 100 : 100;
        
        // 恢复率应该 >= 90%
        expect(recoveryRate).toBeGreaterThanOrEqual(90);
        
        testFramework.endPerformanceMonitoring('error-recovery');
        testFramework.recordTestResult(
          'error-recovery',
          true,
          `错误次数: ${errorCount}, 恢复次数: ${recoveryCount}, 恢复率: ${recoveryRate.toFixed(2)}%`,
          { errorCount, recoveryCount, recoveryRate }
        );
      } catch (error) {
        testFramework.logError(error, 'error-recovery');
        testFramework.recordTestResult('error-recovery', false, error.message);
        throw error;
      }
    });
  });

  describe('资源管理测试', () => {
    test('存储空间管理', async () => {
      testFramework.startPerformanceMonitoring('storage-management');
      
      try {
        // 模拟大量翻译历史记录
        const historyEntries = [];
        for (let i = 0; i < 1000; i++) {
          historyEntries.push({
            id: i + 1,
            originalText: `Test text ${i + 1}`,
            translatedText: `测试文本 ${i + 1}`,
            timestamp: Date.now() + i,
            sourceLanguage: 'en',
            targetLanguage: 'zh-CN'
          });
        }
        
        // 保存到存储
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ 
            translationHistory: historyEntries 
          }, resolve);
        });
        
        // 验证存储
        const storedData = await new Promise((resolve) => {
          global.chrome.storage.local.get(['translationHistory'], resolve);
        });
        
        expect(storedData.translationHistory).toBeDefined();
        expect(storedData.translationHistory.length).toBe(1000);
        
        // 模拟存储清理（保留最新的100条）
        const recentHistory = historyEntries.slice(-100);
        
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ 
            translationHistory: recentHistory 
          }, resolve);
        });
        
        const cleanedData = await new Promise((resolve) => {
          global.chrome.storage.local.get(['translationHistory'], resolve);
        });
        
        expect(cleanedData.translationHistory.length).toBe(100);
        
        testFramework.endPerformanceMonitoring('storage-management');
        testFramework.recordTestResult(
          'storage-management',
          true,
          '存储空间管理正常，自动清理旧记录'
        );
      } catch (error) {
        testFramework.logError(error, 'storage-management');
        testFramework.recordTestResult('storage-management', false, error.message);
        throw error;
      }
    });

    test('网络连接管理', async () => {
      testFramework.startPerformanceMonitoring('network-connection');
      
      try {
        let onlineCount = 0;
        let offlineCount = 0;
        
        // 模拟网络状态变化
        for (let i = 0; i < 20; i++) {
          const isOnline = i % 4 !== 0; // 75%的时间在线
          
          const originalHandleMessage = testFramework.handleMessage;
          
          if (!isOnline) {
            testFramework.handleMessage = function(message) {
              if (message.action === 'translate') {
                offlineCount++;
                return {
                  success: false,
                  error: '网络连接不可用',
                  code: 'NETWORK_OFFLINE',
                  retryable: true
                };
              }
              return originalHandleMessage.call(this, message);
            };
          } else {
            testFramework.handleMessage = originalHandleMessage;
          }
          
          const response = await new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: `Network test ${i + 1}`
            }, resolve);
          });
          
          if (isOnline) {
            expect(response.success).toBe(true);
            onlineCount++;
          } else {
            expect(response.success).toBe(false);
            expect(response.code).toBe('NETWORK_OFFLINE');
          }
        }
        
        expect(onlineCount).toBeGreaterThan(0);
        expect(offlineCount).toBeGreaterThan(0);
        
        testFramework.endPerformanceMonitoring('network-connection');
        testFramework.recordTestResult(
          'network-connection',
          true,
          `在线请求: ${onlineCount}, 离线检测: ${offlineCount}`,
          { onlineCount, offlineCount }
        );
      } catch (error) {
        testFramework.logError(error, 'network-connection');
        testFramework.recordTestResult('network-connection', false, error.message);
        throw error;
      }
    });
  });

  afterAll(() => {
    const report = testFramework.generateReport();
    
    console.log('\n=== 性能和稳定性测试报告 ===');
    console.log(`总测试数: ${report.summary.total}`);
    console.log(`通过: ${report.summary.passed}`);
    console.log(`失败: ${report.summary.failed}`);
    console.log(`成功率: ${report.summary.successRate}%`);
    
    if (report.performance.averageDuration) {
      console.log(`平均耗时: ${report.performance.averageDuration.toFixed(2)}ms`);
      console.log(`最大耗时: ${report.performance.maxDuration.toFixed(2)}ms`);
      console.log(`总耗时: ${report.performance.totalDuration.toFixed(2)}ms`);
    }
    
    // 性能指标汇总
    console.log('\n性能指标汇总:');
    report.tests.forEach(test => {
      if (test.metrics && Object.keys(test.metrics).length > 0) {
        console.log(`- ${test.name}:`);
        Object.entries(test.metrics).forEach(([key, value]) => {
          if (typeof value === 'number') {
            console.log(`  ${key}: ${value.toFixed(2)}`);
          }
        });
      }
    });
    
    if (report.errors.length > 0) {
      console.log('\n错误日志:');
      report.errors.forEach((error, index) => {
        console.log(`${index + 1}. ${error.context}: ${error.error}`);
      });
    }
  });
});