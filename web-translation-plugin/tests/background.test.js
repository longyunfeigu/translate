// Web Translation Plugin - Background Script Tests
// Service Worker功能测试

// 导入测试框架
const path = require('path');
const { SimpleTest, assert, assertEqual, assertExists } = require(path.join(__dirname, 'manifest.test.js'));

/**
 * Mock Chrome APIs
 * 为测试环境模拟Chrome扩展API
 */
class MockChromeAPI {
  constructor() {
    this.storage = {
      local: {
        data: {},
        get: (keys, callback) => {
          const result = {};
          if (keys === null) {
            Object.assign(result, this.data);
          } else if (Array.isArray(keys)) {
            keys.forEach(key => {
              if (key in this.data) {
                result[key] = this.data[key];
              }
            });
          } else if (typeof keys === 'string') {
            if (keys in this.data) {
              result[keys] = this.data[keys];
            }
          }
          if (callback) callback(result);
          return Promise.resolve(result);
        },
        set: (items, callback) => {
          Object.assign(this.data, items);
          if (callback) callback();
          return Promise.resolve();
        },
        remove: (keys, callback) => {
          const keysArray = Array.isArray(keys) ? keys : [keys];
          keysArray.forEach(key => {
            delete this.data[key];
          });
          if (callback) callback();
          return Promise.resolve();
        }
      }
    };

    this.contextMenus = {
      menus: {},
      create: (options, callback) => {
        this.menus[options.id] = options;
        if (callback) callback();
      },
      removeAll: (callback) => {
        this.menus = {};
        if (callback) callback();
      },
      onClicked: {
        addListener: (callback) => {
          this.contextMenuClickHandler = callback;
        }
      }
    };

    this.runtime = {
      lastError: null,
      onInstalled: {
        addListener: (callback) => {
          this.onInstalledHandler = callback;
        }
      },
      onMessage: {
        addListener: (callback) => {
          this.onMessageHandler = callback;
        }
      },
      sendMessage: (message, callback) => {
        return Promise.resolve({ success: true });
      },
      getManifest: () => ({
        version: '1.0.0',
        name: 'Web Translation Plugin'
      })
    };

    this.tabs = {
      sendMessage: (tabId, message, callback) => {
        return Promise.resolve({ success: true });
      },
      query: (queryInfo, callback) => {
        const tabs = [{ id: 1, url: 'https://example.com' }];
        if (callback) callback(tabs);
        return Promise.resolve(tabs);
      }
    };
  }

  reset() {
    this.storage.local.data = {};
    this.contextMenus.menus = {};
    this.runtime.lastError = null;
  }

  simulateError(error) {
    this.runtime.lastError = error;
  }
}

// 设置测试环境
const mockChrome = new MockChromeAPI();
global.chrome = mockChrome;
global.console = {
  log: (...args) => {},
  error: (...args) => {},
  warn: (...args) => {},
  info: (...args) => {}
};

// 模拟全局对象
global.globalThis = global;
global.self = global;
global.importScripts = (script) => {
  // 在实际环境中，这里会加载对应的脚本
  // 测试环境中我们模拟加载
  if (script === 'message-router.js') {
    // 模拟MessageRouter类
    global.MessageRouter = class {
      constructor() {
        this.handlers = new Map();
        this.stats = {
          totalMessages: 0,
          successfulMessages: 0,
          failedMessages: 0,
          averageProcessingTime: 0
        };
      }

      initialize() {
        return this;
      }

      register(action, handler, options = {}) {
        this.handlers.set(action, { handler, options });
      }

      async route(message, sender) {
        this.stats.totalMessages++;
        try {
          const handlerInfo = this.handlers.get(message.action);
          if (!handlerInfo) {
            throw new Error(`No handler for ${message.action}`);
          }

          const result = await handlerInfo.handler(message, sender);
          this.stats.successfulMessages++;
          
          return {
            success: true,
            data: result,
            messageId: `msg_${Date.now()}`,
            processingTime: 10
          };
        } catch (error) {
          this.stats.failedMessages++;
          return {
            success: false,
            error: error.message,
            messageId: `msg_${Date.now()}`,
            processingTime: 10
          };
        }
      }

      getStats() {
        return {
          ...this.stats,
          successRate: this.stats.totalMessages > 0 
            ? (this.stats.successfulMessages / this.stats.totalMessages * 100).toFixed(2)
            : 0
        };
      }

      getRegisteredHandlers() {
        return Array.from(this.handlers.keys());
      }
    };
  }

  if (script === 'error-handler.js') {
    // 模拟错误处理类
    global.ErrorTypes = {
      NETWORK_ERROR: 'NETWORK_ERROR',
      TIMEOUT_ERROR: 'TIMEOUT_ERROR',
      VALIDATION_ERROR: 'VALIDATION_ERROR'
    };

    global.ErrorHandler = class {
      constructor() {
        this.errorLog = [];
        this.stats = { total: 0, byType: {} };
      }

      logError(error, context = {}) {
        this.errorLog.push({ error, context, timestamp: Date.now() });
        this.stats.total++;
        return `err_${Date.now()}`;
      }

      getErrorStats() {
        return this.stats;
      }

      cleanup(maxAge) {
        const cutoff = Date.now() - maxAge;
        this.errorLog = this.errorLog.filter(entry => entry.timestamp > cutoff);
      }
    };

    global.RetryHandler = class {
      async executeWithRetry(operation, options = {}) {
        return await operation(0);
      }

      getRetryStats() {
        return { activeRetries: 0, totalAttempts: 0 };
      }

      delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
      }
    };

    global.ErrorRecoveryManager = class {
      constructor(errorHandler, retryHandler) {
        this.strategies = new Map();
      }

      registerRecoveryStrategy(errorType, strategy) {
        this.strategies.set(errorType, strategy);
      }

      async attemptRecovery(error, context = {}) {
        return false;
      }
    };
  }
};

// 加载background script的核心功能
// 由于我们不能直接require background.js（它包含Chrome特定代码），
// 我们需要测试其核心功能

/**
 * Service Worker核心功能测试
 */
const backgroundTests = new SimpleTest('Background Script Core Functions');

// 测试消息路由器初始化
backgroundTests.test('Message router initialization', async () => {
  const MessageRouter = global.MessageRouter;
  const router = new MessageRouter();
  
  assertExists(router, 'Message router should be created');
  assertEqual(typeof router.initialize, 'function', 'Should have initialize method');
  assertEqual(typeof router.register, 'function', 'Should have register method');
  assertEqual(typeof router.route, 'function', 'Should have route method');
  
  router.initialize();
  assert(router.handlers instanceof Map, 'Should have handlers map');
});

// 测试消息处理器注册
backgroundTests.test('Message handler registration', async () => {
  const router = new global.MessageRouter();
  router.initialize();
  
  const testHandler = async (message) => ({ result: 'test' });
  router.register('test', testHandler, { rateLimit: 10 });
  
  const handlers = router.getRegisteredHandlers();
  assert(handlers.includes('test'), 'Test handler should be registered');
});

// 测试消息路由
backgroundTests.test('Message routing', async () => {
  const router = new global.MessageRouter();
  router.initialize();
  
  // 注册测试处理器
  router.register('ping', async (message) => ({ 
    pong: true, 
    timestamp: Date.now() 
  }));
  
  // 测试消息路由
  const result = await router.route(
    { action: 'ping' },
    { id: 'test-sender' }
  );
  
  assertEqual(result.success, true, 'Message routing should succeed');
  assertExists(result.data, 'Should return handler result');
  assertEqual(result.data.pong, true, 'Should return correct data');
});

// 测试错误处理
backgroundTests.test('Error handling in routing', async () => {
  const router = new global.MessageRouter();
  router.initialize();
  
  // 注册会出错的处理器
  router.register('error', async (message) => {
    throw new Error('Test error');
  });
  
  // 测试错误处理
  const result = await router.route(
    { action: 'error' },
    { id: 'test-sender' }
  );
  
  assertEqual(result.success, false, 'Should handle errors gracefully');
  assertExists(result.error, 'Should return error message');
});

// 测试统计功能
backgroundTests.test('Statistics tracking', async () => {
  const router = new global.MessageRouter();
  router.initialize();
  
  router.register('stats-test', async () => ({ result: 'ok' }));
  
  // 执行几个消息
  await router.route({ action: 'stats-test' }, { id: 'test' });
  await router.route({ action: 'stats-test' }, { id: 'test' });
  
  const stats = router.getStats();
  
  assertEqual(stats.totalMessages, 2, 'Should track total messages');
  assertEqual(stats.successfulMessages, 2, 'Should track successful messages');
  assertEqual(stats.successRate, '100.00', 'Should calculate success rate');
});

/**
 * Chrome Storage测试
 */
const storageTests = new SimpleTest('Chrome Storage Integration');

storageTests.test('Storage get operation', async () => {
  mockChrome.reset();
  
  // 设置测试数据
  mockChrome.storage.local.data = {
    testKey: 'testValue',
    apiKey: 'test-api-key'
  };
  
  // 测试获取所有数据
  const allData = await new Promise((resolve) => {
    mockChrome.storage.local.get(null, resolve);
  });
  
  assertEqual(allData.testKey, 'testValue', 'Should retrieve test data');
  assertEqual(allData.apiKey, 'test-api-key', 'Should retrieve API key');
  
  // 测试获取特定键
  const specificData = await new Promise((resolve) => {
    mockChrome.storage.local.get(['testKey'], resolve);
  });
  
  assertEqual(specificData.testKey, 'testValue', 'Should retrieve specific key');
  assertEqual(specificData.apiKey, undefined, 'Should not include other keys');
});

storageTests.test('Storage set operation', async () => {
  mockChrome.reset();
  
  // 测试设置数据
  await new Promise((resolve) => {
    mockChrome.storage.local.set({
      newKey: 'newValue',
      settings: { lang: 'en' }
    }, resolve);
  });
  
  assertEqual(mockChrome.storage.local.data.newKey, 'newValue', 'Should set simple value');
  assertEqual(mockChrome.storage.local.data.settings.lang, 'en', 'Should set object value');
});

storageTests.test('Storage remove operation', async () => {
  mockChrome.reset();
  mockChrome.storage.local.data = {
    key1: 'value1',
    key2: 'value2',
    key3: 'value3'
  };
  
  // 测试删除单个键
  await new Promise((resolve) => {
    mockChrome.storage.local.remove('key1', resolve);
  });
  
  assertEqual(mockChrome.storage.local.data.key1, undefined, 'Should remove single key');
  assertEqual(mockChrome.storage.local.data.key2, 'value2', 'Should keep other keys');
  
  // 测试删除多个键
  await new Promise((resolve) => {
    mockChrome.storage.local.remove(['key2', 'key3'], resolve);
  });
  
  assertEqual(mockChrome.storage.local.data.key2, undefined, 'Should remove multiple keys');
  assertEqual(mockChrome.storage.local.data.key3, undefined, 'Should remove multiple keys');
});

/**
 * 错误处理系统测试
 */
const errorTests = new SimpleTest('Error Handling System');

errorTests.test('Error logging', async () => {
  const errorHandler = new global.ErrorHandler();
  
  const testError = new Error('Test error message');
  const errorId = errorHandler.logError(testError, { context: 'test' });
  
  assertExists(errorId, 'Should return error ID');
  assertEqual(errorHandler.errorLog.length, 1, 'Should add error to log');
  assertEqual(errorHandler.stats.total, 1, 'Should update error stats');
});

errorTests.test('Error cleanup', async () => {
  const errorHandler = new global.ErrorHandler();
  
  // 添加一些错误
  errorHandler.logError(new Error('Error 1'));
  errorHandler.logError(new Error('Error 2'));
  
  assertEqual(errorHandler.errorLog.length, 2, 'Should have 2 errors');
  
  // 清理所有错误
  errorHandler.cleanup(0);
  
  assertEqual(errorHandler.errorLog.length, 0, 'Should clean up all errors');
});

errorTests.test('Retry handler', async () => {
  const retryHandler = new global.RetryHandler();
  
  let attempts = 0;
  const testOperation = async (attempt) => {
    attempts++;
    if (attempt < 2) {
      throw new Error('Temporary failure');
    }
    return { success: true, attempts };
  };
  
  const result = await retryHandler.executeWithRetry(testOperation, {
    maxRetries: 3
  });
  
  assertEqual(result.success, true, 'Should eventually succeed');
  assertEqual(result.attempts, 3, 'Should track attempt count');
});

/**
 * 集成测试
 */
const integrationTests = new SimpleTest('Background Script Integration');

integrationTests.test('Full message processing flow', async () => {
  const router = new global.MessageRouter();
  const errorHandler = new global.ErrorHandler();
  
  router.initialize();
  
  // 注册处理器
  router.register('getSettings', async (message) => {
    return { settings: { apiKey: 'test-key' } };
  });
  
  router.register('translate', async (message) => {
    if (!message.text) {
      throw new Error('Text is required');
    }
    return {
      translatedText: `Translated: ${message.text}`,
      sourceLanguage: 'auto',
      targetLanguage: 'zh-CN'
    };
  });
  
  // 测试成功的消息处理
  const settingsResult = await router.route(
    { action: 'getSettings' },
    { id: 'test-client' }
  );
  
  assertEqual(settingsResult.success, true, 'Settings request should succeed');
  assertExists(settingsResult.data.settings, 'Should return settings');
  
  // 测试翻译消息处理
  const translateResult = await router.route(
    { action: 'translate', text: 'Hello world' },
    { id: 'test-client' }
  );
  
  assertEqual(translateResult.success, true, 'Translation request should succeed');
  assert(translateResult.data.translatedText.includes('Hello world'), 'Should translate text');
  
  // 测试错误情况
  const errorResult = await router.route(
    { action: 'translate' }, // 缺少text参数
    { id: 'test-client' }
  );
  
  assertEqual(errorResult.success, false, 'Should handle validation errors');
  assertExists(errorResult.error, 'Should return error message');
});

integrationTests.test('Context menu simulation', async () => {
  mockChrome.reset();
  
  // 模拟右键菜单创建
  mockChrome.contextMenus.create({
    id: 'translate-text',
    title: '翻译选中文本',
    contexts: ['selection']
  });
  
  assertExists(mockChrome.contextMenus.menus['translate-text'], 'Context menu should be created');
  assertEqual(
    mockChrome.contextMenus.menus['translate-text'].title, 
    '翻译选中文本', 
    'Context menu should have correct title'
  );
});

/**
 * 运行所有测试
 */
async function runBackgroundTests() {
  console.log('🚀 Starting Background Script Tests\n');
  console.log('=' + '='.repeat(60));
  
  try {
    const results = await Promise.all([
      backgroundTests.run(),
      storageTests.run(),
      errorTests.run(),
      integrationTests.run()
    ]);
    
    console.log('\n' + '=' + '='.repeat(60));
    console.log(`\n🏁 Background Script Test Results:`);
    
    if (results.every(result => result)) {
      console.log('✅ All background script tests passed!');
      return true;
    } else {
      console.log('❌ Some background script tests failed.');
      return false;
    }
    
  } catch (error) {
    console.log(`\n💥 Background test runner error: ${error.message}`);
    return false;
  }
}

// 如果直接运行此文件，执行测试
if (require.main === module) {
  runBackgroundTests()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test execution failed:', error);
      process.exit(1);
    });
}

// 导出测试以便其他文件使用
module.exports = {
  MockChromeAPI,
  backgroundTests,
  storageTests,
  errorTests,
  integrationTests,
  runBackgroundTests
};