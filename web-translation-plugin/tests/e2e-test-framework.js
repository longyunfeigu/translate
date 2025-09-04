// Web Translation Plugin - 端到端测试框架
// E2E Test Framework for Chrome Extension

/**
 * 端到端测试框架 - 用于完整的用户流程测试
 * 模拟真实的Chrome扩展环境和用户交互
 */
class E2ETestFramework {
  constructor() {
    this.testResults = [];
    this.performanceMetrics = {};
    this.errorLog = [];
    this.mockStorage = new Map();
    this.mockElements = new Map();
    this.contextMenuId = null;
    
    // 初始化测试环境
    this.setupTestEnvironment();
  }

  /**
   * 设置测试环境
   */
  setupTestEnvironment() {
    // Mock Chrome Extension API
    global.chrome = {
      runtime: {
        onMessage: {
          addListener: jest.fn(),
          removeListener: jest.fn()
        },
        sendMessage: jest.fn((message, callback) => {
          // 模拟异步消息传递
          setTimeout(() => {
            if (callback) {
              callback(this.handleMessage(message));
            }
          }, 10);
        }),
        lastError: null,
        getManifest: () => ({
          version: '1.0.0',
          name: 'Web Translation Plugin'
        }),
        id: 'test-extension-id'
      },
      
      contextMenus: {
        create: jest.fn((options) => {
          this.contextMenuId = options.id || 'translate-context-menu';
          return this.contextMenuId;
        }),
        update: jest.fn(),
        removeAll: jest.fn(),
        onClicked: {
          addListener: jest.fn()
        }
      },
      
      storage: {
        local: {
          get: jest.fn((keys, callback) => {
            const result = {};
            if (Array.isArray(keys)) {
              keys.forEach(key => {
                if (this.mockStorage.has(key)) {
                  result[key] = this.mockStorage.get(key);
                }
              });
            } else if (typeof keys === 'string') {
              if (this.mockStorage.has(keys)) {
                result[keys] = this.mockStorage.get(keys);
              }
            } else if (keys === null || keys === undefined) {
              // 获取所有存储的值
              for (let [key, value] of this.mockStorage) {
                result[key] = value;
              }
            }
            callback(result);
          }),
          set: jest.fn((items, callback) => {
            Object.keys(items).forEach(key => {
              this.mockStorage.set(key, items[key]);
            });
            if (callback) callback();
          }),
          remove: jest.fn((keys, callback) => {
            if (Array.isArray(keys)) {
              keys.forEach(key => this.mockStorage.delete(key));
            } else {
              this.mockStorage.delete(keys);
            }
            if (callback) callback();
          }),
          clear: jest.fn((callback) => {
            this.mockStorage.clear();
            if (callback) callback();
          })
        }
      },
      
      tabs: {
        query: jest.fn((queryInfo, callback) => {
          callback([{
            id: 1,
            url: 'https://example.com',
            title: 'Test Page',
            active: true
          }]);
        }),
        sendMessage: jest.fn()
      },
      
      sidePanel: {
        open: jest.fn(),
        setOptions: jest.fn()
      },
      
      scripting: {
        executeScript: jest.fn()
      }
    };

    // Mock DOM 环境
    this.setupDOMEnvironment();
    
    // Mock Fetch API
    global.fetch = jest.fn();
  }

  /**
   * 设置DOM环境
   */
  setupDOMEnvironment() {
    // Mock selection
    const mockSelection = {
      toString: jest.fn(() => 'Hello World'),
      removeAllRanges: jest.fn(),
      rangeCount: 1,
      isCollapsed: false,
      getRangeAt: jest.fn(() => ({
        getBoundingClientRect: () => ({
          top: 100, left: 50, bottom: 120, right: 150
        }),
        cloneRange: jest.fn(),
        commonAncestorContainer: {
          textContent: 'This is a test sentence with Hello World in the middle.'
        }
      }))
    };

    global.window = {
      getSelection: jest.fn(() => mockSelection),
      location: { href: 'https://example.com/test' },
      document: global.document
    };

    // Mock document
    global.document = {
      readyState: 'complete',
      querySelector: jest.fn(),
      querySelectorAll: jest.fn(() => []),
      createElement: jest.fn((tagName) => ({
        tagName: tagName.toUpperCase(),
        style: {},
        classList: {
          add: jest.fn(),
          remove: jest.fn(),
          contains: jest.fn(() => false)
        },
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        textContent: '',
        innerHTML: ''
      })),
      body: {
        appendChild: jest.fn(),
        removeChild: jest.fn()
      },
      addEventListener: jest.fn()
    };
  }

  /**
   * 处理消息路由
   */
  handleMessage(message) {
    switch (message.action) {
      case 'translate':
        return this.mockTranslateResponse(message.text);
      case 'getConfig':
        return { 
          success: true, 
          config: { 
            apiKey: 'test-api-key',
            targetLanguage: 'zh-CN',
            sourceLanguage: 'auto'
          }
        };
      case 'saveConfig':
        return { success: true };
      case 'getTranslationHistory':
        return { 
          success: true, 
          history: [
            { 
              originalText: 'Hello', 
              translatedText: '你好', 
              timestamp: Date.now() 
            }
          ]
        };
      default:
        return { success: false, error: 'Unknown action' };
    }
  }

  /**
   * Mock翻译响应
   */
  mockTranslateResponse(text, delay = 100) {
    return new Promise((resolve) => {
      setTimeout(() => {
        const translations = {
          'Hello World': '你好世界',
          'Hello': '你好',
          'Good morning': '早上好',
          'Thank you': '谢谢',
          'How are you?': '你好吗？'
        };
        
        resolve({
          success: true,
          translation: {
            originalText: text,
            translatedText: translations[text] || `[翻译] ${text}`,
            sourceLanguage: 'en',
            targetLanguage: 'zh-CN',
            timestamp: Date.now()
          }
        });
      }, delay);
    });
  }

  /**
   * 性能监控器
   */
  startPerformanceMonitoring(testName) {
    this.performanceMetrics[testName] = {
      startTime: performance.now(),
      memoryStart: process.memoryUsage ? process.memoryUsage().heapUsed : 0
    };
  }

  endPerformanceMonitoring(testName) {
    if (this.performanceMetrics[testName]) {
      const metrics = this.performanceMetrics[testName];
      metrics.endTime = performance.now();
      metrics.duration = metrics.endTime - metrics.startTime;
      metrics.memoryEnd = process.memoryUsage ? process.memoryUsage().heapUsed : 0;
      metrics.memoryDelta = metrics.memoryEnd - metrics.memoryStart;
    }
  }

  /**
   * 记录测试结果
   */
  recordTestResult(testName, passed, message = '', metrics = {}) {
    this.testResults.push({
      name: testName,
      passed,
      message,
      timestamp: Date.now(),
      metrics: { ...metrics, ...this.performanceMetrics[testName] }
    });
  }

  /**
   * 错误记录
   */
  logError(error, context = '') {
    this.errorLog.push({
      error: error.message || error,
      context,
      timestamp: Date.now(),
      stack: error.stack
    });
  }

  /**
   * 重置测试环境
   */
  reset() {
    this.testResults = [];
    this.performanceMetrics = {};
    this.errorLog = [];
    this.mockStorage.clear();
    this.mockElements.clear();
    
    // 重置所有mock
    if (global.chrome) {
      Object.values(global.chrome.runtime).forEach(api => {
        if (api && typeof api.mockClear === 'function') {
          api.mockClear();
        }
      });
      
      Object.values(global.chrome.storage.local).forEach(api => {
        if (api && typeof api.mockClear === 'function') {
          api.mockClear();
        }
      });
    }

    if (global.fetch && typeof global.fetch.mockClear === 'function') {
      global.fetch.mockClear();
    }
  }

  /**
   * 生成测试报告
   */
  generateReport() {
    const totalTests = this.testResults.length;
    const passedTests = this.testResults.filter(result => result.passed).length;
    const failedTests = totalTests - passedTests;
    
    const report = {
      summary: {
        total: totalTests,
        passed: passedTests,
        failed: failedTests,
        successRate: totalTests > 0 ? (passedTests / totalTests * 100).toFixed(2) : 0
      },
      tests: this.testResults,
      errors: this.errorLog,
      performance: this.calculatePerformanceStats()
    };

    return report;
  }

  /**
   * 计算性能统计
   */
  calculatePerformanceStats() {
    const durations = this.testResults
      .map(result => result.metrics?.duration)
      .filter(duration => duration !== undefined);

    if (durations.length === 0) return {};

    return {
      averageDuration: durations.reduce((sum, duration) => sum + duration, 0) / durations.length,
      maxDuration: Math.max(...durations),
      minDuration: Math.min(...durations),
      totalDuration: durations.reduce((sum, duration) => sum + duration, 0)
    };
  }

  /**
   * 等待异步操作完成
   */
  async waitFor(condition, timeout = 5000, interval = 100) {
    const start = Date.now();
    
    while (Date.now() - start < timeout) {
      if (await condition()) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, interval));
    }
    
    throw new Error(`等待条件超时: ${timeout}ms`);
  }

  /**
   * 模拟用户点击
   */
  simulateClick(element) {
    if (element && element.click) {
      element.click();
    } else if (element && element.addEventListener) {
      // 触发点击事件
      const event = { type: 'click', target: element };
      element.dispatchEvent && element.dispatchEvent(event);
    }
  }

  /**
   * 模拟右键点击
   */
  simulateRightClick(element) {
    if (element && element.addEventListener) {
      const event = { 
        type: 'contextmenu', 
        target: element,
        preventDefault: jest.fn()
      };
      element.dispatchEvent && element.dispatchEvent(event);
    }
  }
}

module.exports = E2ETestFramework;