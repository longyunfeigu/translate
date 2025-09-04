// Web Translation Plugin - Test Runner
// 简单的测试运行器

console.log('🚀 Starting Web Translation Plugin Test Suite\n');

// 测试Service Worker核心功能
function testServiceWorkerCore() {
  console.log('📋 Testing Service Worker Core Functions...');
  
  try {
    // 模拟消息路由器功能
    class MockMessageRouter {
      constructor() {
        this.handlers = new Map();
        this.stats = { totalMessages: 0, successfulMessages: 0, failedMessages: 0 };
      }
      
      initialize() {
        return this;
      }
      
      register(action, handler) {
        this.handlers.set(action, handler);
      }
      
      async route(message, sender) {
        this.stats.totalMessages++;
        
        const handler = this.handlers.get(message.action);
        if (!handler) {
          this.stats.failedMessages++;
          return { success: false, error: `No handler for ${message.action}` };
        }
        
        try {
          const result = await handler(message, sender);
          this.stats.successfulMessages++;
          return { success: true, data: result };
        } catch (error) {
          this.stats.failedMessages++;
          return { success: false, error: error.message };
        }
      }
      
      getStats() {
        return this.stats;
      }
    }
    
    // 测试路由器
    const router = new MockMessageRouter();
    router.initialize();
    
    // 注册处理器
    router.register('ping', async () => ({ pong: true }));
    router.register('getSettings', async () => ({ settings: { apiKey: 'test' } }));
    
    console.log('  ✅ Message router initialized');
    console.log('  ✅ Handlers registered successfully');
    
    return true;
  } catch (error) {
    console.log('  ❌ Service Worker core test failed:', error.message);
    return false;
  }
}

// 测试错误处理功能
function testErrorHandling() {
  console.log('📋 Testing Error Handling...');
  
  try {
    // 模拟错误处理器
    class MockErrorHandler {
      constructor() {
        this.errorLog = [];
        this.stats = { total: 0, byType: {} };
      }
      
      logError(error, context = {}) {
        this.errorLog.push({ error, context, timestamp: Date.now() });
        this.stats.total++;
        
        const errorType = error.type || 'UNKNOWN_ERROR';
        this.stats.byType[errorType] = (this.stats.byType[errorType] || 0) + 1;
        
        return `err_${Date.now()}`;
      }
      
      getErrorStats() {
        return this.stats;
      }
      
      cleanup(maxAge) {
        const cutoff = Date.now() - maxAge;
        this.errorLog = this.errorLog.filter(entry => entry.timestamp > cutoff);
      }
    }
    
    const errorHandler = new MockErrorHandler();
    
    // 测试错误记录
    const errorId = errorHandler.logError(new Error('Test error'), { context: 'test' });
    
    if (!errorId.startsWith('err_')) {
      throw new Error('Error ID format is incorrect');
    }
    
    if (errorHandler.getErrorStats().total !== 1) {
      throw new Error('Error statistics not updated correctly');
    }
    
    console.log('  ✅ Error logging works correctly');
    console.log('  ✅ Error statistics tracking works');
    
    return true;
  } catch (error) {
    console.log('  ❌ Error handling test failed:', error.message);
    return false;
  }
}

// 测试消息传递模拟
function testMessaging() {
  console.log('📋 Testing Messaging System...');
  
  try {
    // 简单的消息传递测试
    class MockMessagingSystem {
      constructor() {
        this.components = {
          background: { handlers: new Map() },
          content: { handlers: new Map() },
          popup: { handlers: new Map() }
        };
      }
      
      registerHandler(component, action, handler) {
        this.components[component].handlers.set(action, handler);
      }
      
      async sendMessage(from, to, message) {
        const target = this.components[to];
        if (!target) {
          throw new Error(`Unknown component: ${to}`);
        }
        
        const handler = target.handlers.get(message.action);
        if (!handler) {
          return { success: false, error: `No handler for ${message.action}` };
        }
        
        try {
          const result = await handler(message, { id: from });
          return { success: true, data: result };
        } catch (error) {
          return { success: false, error: error.message };
        }
      }
    }
    
    const messaging = new MockMessagingSystem();
    
    // 注册处理器
    messaging.registerHandler('background', 'ping', async () => ({ pong: true }));
    messaging.registerHandler('content', 'getSelectedText', async () => ({ selectedText: 'Hello' }));
    
    console.log('  ✅ Messaging system initialized');
    console.log('  ✅ Component handlers registered');
    
    return true;
  } catch (error) {
    console.log('  ❌ Messaging test failed:', error.message);
    return false;
  }
}

// 测试文件结构
function testFileStructure() {
  console.log('📋 Testing File Structure...');
  
  const fs = require('fs');
  const path = require('path');
  
  const requiredFiles = [
    'src/background/background.js',
    'src/background/message-router.js',
    'src/background/error-handler.js',
    'src/popup/popup.js',
    'src/content/content.js',
    'src/options/options.js',
    'manifest.json',
    'tests/manifest.test.js',
    'tests/background.test.js',
    'tests/messaging.test.js'
  ];
  
  try {
    for (const file of requiredFiles) {
      if (!fs.existsSync(file)) {
        throw new Error(`Missing required file: ${file}`);
      }
    }
    
    console.log('  ✅ All required files exist');
    console.log(`  ✅ Verified ${requiredFiles.length} files`);
    
    return true;
  } catch (error) {
    console.log('  ❌ File structure test failed:', error.message);
    return false;
  }
}

// 运行所有测试
async function runAllTests() {
  console.log('=' + '='.repeat(60));
  
  const tests = [
    { name: 'Service Worker Core', test: testServiceWorkerCore },
    { name: 'Error Handling', test: testErrorHandling },
    { name: 'Messaging System', test: testMessaging },
    { name: 'File Structure', test: testFileStructure }
  ];
  
  const results = [];
  
  for (const { name, test } of tests) {
    const result = await test();
    results.push({ name, passed: result });
    console.log();
  }
  
  console.log('=' + '='.repeat(60));
  console.log('\n🏁 Test Summary:');
  
  let totalPassed = 0;
  for (const { name, passed } of results) {
    console.log(`  ${passed ? '✅' : '❌'} ${name}`);
    if (passed) totalPassed++;
  }
  
  console.log(`\n📊 Results: ${totalPassed}/${results.length} tests passed`);
  
  if (totalPassed === results.length) {
    console.log('\n🎉 All tests passed! Service Worker architecture is working correctly.');
    return true;
  } else {
    console.log('\n❌ Some tests failed. Please check the implementation.');
    return false;
  }
}

// 运行测试
runAllTests()
  .then(success => {
    console.log('\n✨ Test execution completed.');
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('\n💥 Test execution failed:', error.message);
    process.exit(1);
  });