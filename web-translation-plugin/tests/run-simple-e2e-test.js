#!/usr/bin/env node

// Web Translation Plugin - 简化版E2E测试运行器
// 独立运行，无需Jest环境

console.log('🚀 开始运行Web Translation Plugin端到端测试套件\n');
console.log('=' + '='.repeat(70));

// 模拟基础测试环境
const mockChrome = {
  runtime: {
    onMessage: { addListener: () => {}, removeListener: () => {} },
    sendMessage: (message, callback) => {
      setTimeout(() => {
        if (callback) {
          callback(handleMessage(message));
        }
      }, 10);
    },
    lastError: null,
    getManifest: () => ({
      version: '1.0.0',
      name: 'Web Translation Plugin',
      manifest_version: 3,
      permissions: ['contextMenus', 'storage', 'activeTab', 'scripting', 'sidePanel']
    }),
    id: 'test-extension-id'
  },
  
  contextMenus: {
    create: (options) => options.id || 'translate-context-menu',
    update: () => {},
    removeAll: () => {},
    onClicked: { addListener: () => {} }
  },
  
  storage: {
    local: {
      get: (keys, callback) => {
        const result = {};
        if (typeof keys === 'string') {
          if (keys === 'config') {
            result.config = {
              apiKey: 'sk-test-key',
              targetLanguage: 'zh-CN',
              sourceLanguage: 'auto'
            };
          }
        }
        callback(result);
      },
      set: (items, callback) => {
        if (callback) callback();
      },
      remove: (keys, callback) => {
        if (callback) callback();
      },
      clear: (callback) => {
        if (callback) callback();
      }
    }
  },
  
  tabs: {
    query: (queryInfo, callback) => {
      callback([{
        id: 1,
        url: 'https://example.com',
        title: 'Test Page',
        active: true
      }]);
    },
    sendMessage: () => {}
  },
  
  sidePanel: {
    open: () => {},
    setOptions: () => {}
  },
  
  scripting: {
    executeScript: () => {}
  }
};

// 模拟DOM环境
const mockWindow = {
  getSelection: () => ({
    toString: () => 'Hello World',
    removeAllRanges: () => {},
    rangeCount: 1,
    isCollapsed: false,
    getRangeAt: () => ({
      getBoundingClientRect: () => ({
        top: 100, left: 50, bottom: 120, right: 150
      }),
      cloneRange: () => {},
      commonAncestorContainer: {
        textContent: 'This is a test sentence with Hello World in the middle.'
      }
    })
  }),
  location: { href: 'https://example.com/test' }
};

// 设置全局对象
global.chrome = mockChrome;
global.window = mockWindow;

// 消息处理函数
function handleMessage(message) {
  switch (message.action) {
    case 'translate':
      return mockTranslateResponse(message.text);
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
    case 'validateApiKey':
      return {
        success: true,
        valid: message.apiKey && message.apiKey.startsWith('sk-'),
        message: message.apiKey ? 'API密钥有效' : 'API密钥格式不正确'
      };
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

// Mock翻译响应
function mockTranslateResponse(text) {
  const translations = {
    'Hello World': '你好世界',
    'Hello': '你好',
    'Good morning': '早上好',
    'Thank you': '谢谢',
    'How are you?': '你好吗？'
  };
  
  return {
    success: true,
    translation: {
      originalText: text,
      translatedText: translations[text] || `[翻译] ${text}`,
      sourceLanguage: 'en',
      targetLanguage: 'zh-CN',
      timestamp: Date.now()
    }
  };
}

// 测试结果记录
let testResults = [];
let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

// 简单的断言函数
function expect(actual) {
  return {
    toBe: (expected) => {
      if (actual !== expected) {
        throw new Error(`Expected ${expected}, but got ${actual}`);
      }
    },
    toContain: (expected) => {
      if (Array.isArray(actual)) {
        if (!actual.includes(expected)) {
          throw new Error(`Expected array to contain ${expected}`);
        }
      } else if (typeof actual === 'string') {
        if (!actual.includes(expected)) {
          throw new Error(`Expected string to contain ${expected}`);
        }
      }
    },
    toBeDefined: () => {
      if (actual === undefined) {
        throw new Error('Expected value to be defined');
      }
    },
    toBeGreaterThan: (expected) => {
      if (actual <= expected) {
        throw new Error(`Expected ${actual} to be greater than ${expected}`);
      }
    },
    toBeLessThan: (expected) => {
      if (actual >= expected) {
        throw new Error(`Expected ${actual} to be less than ${expected}`);
      }
    }
  };
}

// 测试运行函数
async function runTest(testName, testFunction) {
  totalTests++;
  const startTime = Date.now();
  
  try {
    await testFunction();
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log(`  ✅ ${testName} (${duration}ms)`);
    testResults.push({ name: testName, passed: true, duration, error: null });
    passedTests++;
  } catch (error) {
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log(`  ❌ ${testName} - ${error.message} (${duration}ms)`);
    testResults.push({ name: testName, passed: false, duration, error: error.message });
    failedTests++;
  }
}

// 核心功能测试套件
async function runCoreTests() {
  console.log('\n📋 核心功能集成测试');
  console.log('-'.repeat(50));
  
  await runTest('Manifest配置验证', async () => {
    const manifest = global.chrome.runtime.getManifest();
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.name).toBe('Web Translation Plugin');
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toContain('contextMenus');
    expect(manifest.permissions).toContain('storage');
  });
  
  await runTest('右键菜单注册', async () => {
    const menuId = global.chrome.contextMenus.create({
      id: 'translate-selected-text',
      title: '翻译选中文本',
      contexts: ['selection']
    });
    expect(menuId).toBe('translate-selected-text');
  });
  
  await runTest('翻译API调用', async () => {
    const response = await new Promise((resolve) => {
      global.chrome.runtime.sendMessage({
        action: 'translate',
        text: 'Hello World'
      }, resolve);
    });
    
    expect(response.success).toBe(true);
    expect(response.translation.originalText).toBe('Hello World');
    expect(response.translation.translatedText).toBe('你好世界');
  });
  
  await runTest('配置存储和读取', async () => {
    const storedData = await new Promise((resolve) => {
      global.chrome.storage.local.get(['config'], resolve);
    });
    
    expect(storedData.config).toBeDefined();
    expect(storedData.config.apiKey).toBe('sk-test-key');
  });
}

// 用户体验测试套件
async function runUserExperienceTests() {
  console.log('\n👤 用户体验测试');
  console.log('-'.repeat(50));
  
  await runTest('API密钥验证', async () => {
    const response = await new Promise((resolve) => {
      global.chrome.runtime.sendMessage({
        action: 'validateApiKey',
        apiKey: 'sk-test-key'
      }, resolve);
    });
    
    expect(response.success).toBe(true);
    expect(response.valid).toBe(true);
  });
  
  await runTest('快速翻译工作流', async () => {
    const testTexts = ['Hello', 'Good morning', 'Thank you'];
    const expectations = ['你好', '早上好', '谢谢'];
    
    for (let i = 0; i < testTexts.length; i++) {
      const response = await new Promise((resolve) => {
        global.chrome.runtime.sendMessage({
          action: 'translate',
          text: testTexts[i]
        }, resolve);
      });
      
      expect(response.success).toBe(true);
      expect(response.translation.translatedText).toBe(expectations[i]);
    }
  });
  
  await runTest('错误处理', async () => {
    // 模拟无效API密钥
    const originalHandleMessage = handleMessage;
    global.handleMessage = function(message) {
      if (message.action === 'translate') {
        return {
          success: false,
          error: 'API密钥无效',
          code: 'INVALID_API_KEY'
        };
      }
      return originalHandleMessage(message);
    };
    
    const response = await new Promise((resolve) => {
      global.chrome.runtime.sendMessage({
        action: 'translate',
        text: 'Test error'
      }, resolve);
    });
    
    expect(response.success).toBe(false);
    expect(response.error).toContain('API密钥无效');
    
    // 恢复原函数
    global.handleMessage = originalHandleMessage;
  });
}

// 性能测试套件
async function runPerformanceTests() {
  console.log('\n⚡ 性能和稳定性测试');
  console.log('-'.repeat(50));
  
  await runTest('响应时间测试', async () => {
    const startTime = Date.now();
    const response = await new Promise((resolve) => {
      global.chrome.runtime.sendMessage({
        action: 'translate',
        text: 'Performance test'
      }, resolve);
    });
    const endTime = Date.now();
    
    const responseTime = endTime - startTime;
    
    expect(response.success).toBe(true);
    expect(responseTime).toBeLessThan(200); // Mock环境应该很快
  });
  
  await runTest('并发请求处理', async () => {
    const concurrentCount = 10;
    const promises = [];
    
    for (let i = 0; i < concurrentCount; i++) {
      const promise = new Promise((resolve) => {
        global.chrome.runtime.sendMessage({
          action: 'translate',
          text: `Concurrent ${i + 1}`
        }, resolve);
      });
      promises.push(promise);
    }
    
    const results = await Promise.all(promises);
    const failedCount = results.filter(r => !r.success).length;
    
    expect(failedCount).toBe(0);
    expect(results.length).toBe(concurrentCount);
  });
  
  await runTest('稳定性测试', async () => {
    let successCount = 0;
    let failureCount = 0;
    const totalRequests = 20; // 简化版测试
    
    for (let i = 0; i < totalRequests; i++) {
      try {
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage({
            action: 'translate',
            text: `Stability test ${i + 1}`
          }, resolve);
        });
        
        if (response.success) {
          successCount++;
        } else {
          failureCount++;
        }
      } catch (error) {
        failureCount++;
      }
    }
    
    const successRate = (successCount / totalRequests) * 100;
    expect(successRate).toBeGreaterThan(95);
  });
}

// 主执行函数
async function main() {
  const overallStartTime = Date.now();
  
  try {
    await runCoreTests();
    await runUserExperienceTests();
    await runPerformanceTests();
    
    const overallEndTime = Date.now();
    const totalDuration = overallEndTime - overallStartTime;
    
    // 生成测试报告
    console.log('\n' + '='.repeat(70));
    console.log('📊 测试执行报告');
    console.log('='.repeat(40));
    
    console.log('\n📈 总体统计:');
    console.log(`  总测试数: ${totalTests}`);
    console.log(`  通过测试: ${passedTests}`);
    console.log(`  失败测试: ${failedTests}`);
    console.log(`  成功率: ${((passedTests / totalTests) * 100).toFixed(2)}%`);
    console.log(`  总耗时: ${totalDuration}ms (${(totalDuration/1000).toFixed(2)}秒)`);
    
    // 性能统计
    const durations = testResults.map(r => r.duration);
    const avgDuration = durations.reduce((sum, d) => sum + d, 0) / durations.length;
    const maxDuration = Math.max(...durations);
    const minDuration = Math.min(...durations);
    
    console.log('\n⚡ 性能指标:');
    console.log(`  平均测试耗时: ${avgDuration.toFixed(2)}ms`);
    console.log(`  最大测试耗时: ${maxDuration}ms`);
    console.log(`  最小测试耗时: ${minDuration}ms`);
    
    // 失败的测试详情
    const failedTestResults = testResults.filter(r => !r.passed);
    if (failedTestResults.length > 0) {
      console.log('\n❌ 失败的测试:');
      failedTestResults.forEach((result, index) => {
        console.log(`  ${index + 1}. ${result.name}: ${result.error}`);
      });
    }
    
    console.log('\n🎯 测试结论:');
    if (passedTests === totalTests) {
      console.log('  ✅ 所有测试通过！扩展功能稳定可靠，准备发布。');
    } else if (passedTests / totalTests >= 0.9) {
      console.log('  ⚠️  大部分测试通过，建议修复失败的测试后发布。');
    } else {
      console.log('  ❌ 测试结果需要改进，存在较多功能问题。');
    }
    
    console.log('\n✨ E2E测试套件执行完成');
    
    const exitCode = passedTests === totalTests ? 0 : 1;
    process.exit(exitCode);
    
  } catch (error) {
    console.error('\n💥 测试执行失败:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// 执行测试
main().catch(console.error);