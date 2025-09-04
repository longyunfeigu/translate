// Web Translation Plugin - Messaging System Tests
// 测试背景脚本、内容脚本和弹窗之间的消息传递

// 导入测试框架
const path = require('path');
const { SimpleTest, assert, assertEqual, assertExists } = require(path.join(__dirname, 'manifest.test.js'));
const { MockChromeAPI } = require(path.join(__dirname, 'background.test.js'));

/**
 * 扩展的消息传递模拟器
 */
class MessagingSimulator {
  constructor() {
    this.mockChrome = new MockChromeAPI();
    this.components = {
      background: null,
      content: null,
      popup: null
    };
    this.messageLog = [];
    this.messageHandlers = new Map();
  }

  /**
   * 初始化组件
   */
  initializeComponents() {
    // 模拟Background Script
    this.components.background = {
      name: 'background',
      handlers: new Map(),
      onMessage: (message, sender) => {
        return this.processMessage('background', message, sender);
      }
    };

    // 模拟Content Script
    this.components.content = {
      name: 'content',
      handlers: new Map(),
      onMessage: (message, sender) => {
        return this.processMessage('content', message, sender);
      }
    };

    // 模拟Popup Script
    this.components.popup = {
      name: 'popup',
      handlers: new Map(),
      onMessage: (message, sender) => {
        return this.processMessage('popup', message, sender);
      }
    };

    // 设置默认消息处理器
    this.setupDefaultHandlers();
  }

  /**
   * 设置默认消息处理器
   */
  setupDefaultHandlers() {
    // Background Script处理器
    this.registerHandler('background', 'getSettings', async (message) => {
      return {
        settings: {
          apiKey: 'test-api-key',
          defaultTargetLang: 'zh-CN',
          enableDebugLog: false
        }
      };
    });

    this.registerHandler('background', 'saveSettings', async (message) => {
      if (!message.settings) {
        throw new Error('Settings parameter is required');
      }
      return { saved: true };
    });

    this.registerHandler('background', 'translate', async (message) => {
      if (!message.text) {
        throw new Error('Text parameter is required');
      }
      return {
        translatedText: `[模拟翻译] ${message.text}`,
        sourceLanguage: 'en',
        targetLanguage: message.targetLang || 'zh-CN',
        cached: false
      };
    });

    this.registerHandler('background', 'ping', async (message) => {
      return {
        pong: true,
        timestamp: Date.now(),
        version: '1.0.0'
      };
    });

    // Content Script处理器
    this.registerHandler('content', 'translateText', async (message) => {
      return {
        success: true,
        action: 'showTranslation',
        text: message.text
      };
    });

    this.registerHandler('content', 'getSelectedText', async (message) => {
      return {
        selectedText: 'Hello world' // 模拟选中的文本
      };
    });

    this.registerHandler('content', 'showNotification', async (message) => {
      return {
        success: true,
        shown: true,
        message: message.text
      };
    });

    // Popup Script处理器
    this.registerHandler('popup', 'initialize', async (message) => {
      return {
        initialized: true,
        ready: true
      };
    });
  }

  /**
   * 注册消息处理器
   */
  registerHandler(component, action, handler) {
    if (!this.components[component]) {
      throw new Error(`Unknown component: ${component}`);
    }

    this.components[component].handlers.set(action, handler);
  }

  /**
   * 处理消息
   */
  async processMessage(targetComponent, message, sender) {
    const messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    
    // 记录消息
    const logEntry = {
      id: messageId,
      target: targetComponent,
      sender: sender,
      message: message,
      timestamp: Date.now(),
      success: false,
      response: null,
      error: null,
      processingTime: 0
    };

    const startTime = Date.now();

    try {
      const component = this.components[targetComponent];
      const handler = component.handlers.get(message.action);

      if (!handler) {
        throw new Error(`No handler for action: ${message.action}`);
      }

      const response = await handler(message, sender);
      const processingTime = Date.now() - startTime;

      logEntry.success = true;
      logEntry.response = response;
      logEntry.processingTime = processingTime;

      this.messageLog.push(logEntry);

      return {
        success: true,
        data: response,
        messageId,
        processingTime
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;

      logEntry.success = false;
      logEntry.error = error.message;
      logEntry.processingTime = processingTime;

      this.messageLog.push(logEntry);

      return {
        success: false,
        error: error.message,
        messageId,
        processingTime
      };
    }
  }

  /**
   * 模拟扩展组件之间的消息发送
   */
  async sendMessage(from, to, message) {
    const sender = { id: from, timestamp: Date.now() };
    return await this.processMessage(to, message, sender);
  }

  /**
   * 模拟右键菜单点击
   */
  async simulateContextMenuClick(selectionText) {
    // 模拟右键菜单点击事件
    const message = {
      action: 'translateText',
      text: selectionText,
      source: 'contextMenu'
    };

    // Background处理右键菜单点击
    const bgResponse = await this.sendMessage('context-menu', 'background', {
      action: 'contextMenuClick',
      selectionText
    });

    if (bgResponse.success) {
      // 发送消息给Content Script
      return await this.sendMessage('background', 'content', message);
    }

    return bgResponse;
  }

  /**
   * 获取消息日志
   */
  getMessageLog() {
    return this.messageLog;
  }

  /**
   * 获取统计信息
   */
  getStats() {
    const total = this.messageLog.length;
    const successful = this.messageLog.filter(log => log.success).length;
    const failed = total - successful;
    const avgProcessingTime = total > 0 
      ? this.messageLog.reduce((sum, log) => sum + log.processingTime, 0) / total
      : 0;

    return {
      totalMessages: total,
      successfulMessages: successful,
      failedMessages: failed,
      successRate: total > 0 ? (successful / total * 100).toFixed(2) : 0,
      averageProcessingTime: Math.round(avgProcessingTime)
    };
  }

  /**
   * 清理消息日志
   */
  clearLog() {
    this.messageLog = [];
  }

  /**
   * 重置模拟器
   */
  reset() {
    this.clearLog();
    this.mockChrome.reset();
    this.initializeComponents();
  }
}

/**
 * 基础消息传递测试
 */
const basicMessagingTests = new SimpleTest('Basic Messaging');

basicMessagingTests.test('Component initialization', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  assertExists(simulator.components.background, 'Background component should exist');
  assertExists(simulator.components.content, 'Content component should exist');
  assertExists(simulator.components.popup, 'Popup component should exist');
  
  // 验证处理器注册
  assert(simulator.components.background.handlers.size > 0, 'Background should have handlers');
  assert(simulator.components.content.handlers.size > 0, 'Content should have handlers');
  assert(simulator.components.popup.handlers.size > 0, 'Popup should have handlers');
});

basicMessagingTests.test('Simple message passing', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 测试ping消息
  const result = await simulator.sendMessage('popup', 'background', {
    action: 'ping'
  });
  
  assertEqual(result.success, true, 'Ping message should succeed');
  assertEqual(result.data.pong, true, 'Should receive pong response');
  assertExists(result.data.timestamp, 'Should include timestamp');
});

basicMessagingTests.test('Error handling in messaging', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 测试未知动作
  const result = await simulator.sendMessage('popup', 'background', {
    action: 'unknownAction'
  });
  
  assertEqual(result.success, false, 'Unknown action should fail');
  assertExists(result.error, 'Should return error message');
  assert(result.error.includes('No handler'), 'Should indicate missing handler');
});

basicMessagingTests.test('Message validation', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 测试缺少参数的翻译请求
  const result = await simulator.sendMessage('popup', 'background', {
    action: 'translate'
    // 缺少text参数
  });
  
  assertEqual(result.success, false, 'Should validate required parameters');
  assert(result.error.includes('Text parameter'), 'Should indicate missing parameter');
});

/**
 * 复杂消息流测试
 */
const complexMessagingTests = new SimpleTest('Complex Messaging Flows');

complexMessagingTests.test('Settings management flow', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 1. Popup请求获取设置
  const getResult = await simulator.sendMessage('popup', 'background', {
    action: 'getSettings'
  });
  
  assertEqual(getResult.success, true, 'Should get settings successfully');
  assertExists(getResult.data.settings, 'Should return settings object');
  assertExists(getResult.data.settings.apiKey, 'Should include API key');
  
  // 2. Popup保存新设置
  const newSettings = {
    apiKey: 'new-api-key',
    defaultTargetLang: 'ja',
    enableDebugLog: true
  };
  
  const saveResult = await simulator.sendMessage('popup', 'background', {
    action: 'saveSettings',
    settings: newSettings
  });
  
  assertEqual(saveResult.success, true, 'Should save settings successfully');
  assertEqual(saveResult.data.saved, true, 'Should confirm save operation');
});

complexMessagingTests.test('Translation workflow', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  const testText = 'Hello world';
  const targetLang = 'zh-CN';
  
  // 1. 发起翻译请求
  const translateResult = await simulator.sendMessage('popup', 'background', {
    action: 'translate',
    text: testText,
    targetLang: targetLang
  });
  
  assertEqual(translateResult.success, true, 'Translation should succeed');
  assertExists(translateResult.data.translatedText, 'Should return translated text');
  assertEqual(translateResult.data.targetLanguage, targetLang, 'Should match target language');
  assert(
    translateResult.data.translatedText.includes(testText),
    'Translated text should reference original'
  );
  
  // 2. 发送结果给Content Script显示
  const displayResult = await simulator.sendMessage('background', 'content', {
    action: 'showNotification',
    text: translateResult.data.translatedText
  });
  
  assertEqual(displayResult.success, true, 'Should display translation');
  assertEqual(displayResult.data.shown, true, 'Should confirm display');
});

complexMessagingTests.test('Context menu workflow', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  const selectedText = 'This is selected text';
  
  // 模拟右键菜单点击流程
  const result = await simulator.simulateContextMenuClick(selectedText);
  
  assertEqual(result.success, true, 'Context menu workflow should succeed');
  assertEqual(result.data.action, 'showTranslation', 'Should trigger translation display');
  assertEqual(result.data.text, selectedText, 'Should pass selected text');
});

complexMessagingTests.test('Content script text selection', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 1. Popup请求获取选中文本
  const getTextResult = await simulator.sendMessage('popup', 'content', {
    action: 'getSelectedText'
  });
  
  assertEqual(getTextResult.success, true, 'Should get selected text');
  assertExists(getTextResult.data.selectedText, 'Should return selected text');
  
  // 2. 使用选中文本进行翻译
  const translateResult = await simulator.sendMessage('popup', 'background', {
    action: 'translate',
    text: getTextResult.data.selectedText,
    targetLang: 'zh-CN'
  });
  
  assertEqual(translateResult.success, true, 'Should translate selected text');
});

/**
 * 消息统计和性能测试
 */
const performanceTests = new SimpleTest('Messaging Performance');

performanceTests.test('Message processing speed', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  const startTime = Date.now();
  const messageCount = 50;
  
  // 发送多个消息
  const promises = [];
  for (let i = 0; i < messageCount; i++) {
    promises.push(simulator.sendMessage('popup', 'background', {
      action: 'ping'
    }));
  }
  
  const results = await Promise.all(promises);
  const endTime = Date.now();
  
  // 验证所有消息都成功
  const successful = results.filter(r => r.success).length;
  assertEqual(successful, messageCount, 'All messages should succeed');
  
  // 检查性能
  const totalTime = endTime - startTime;
  const averageTime = totalTime / messageCount;
  
  assert(averageTime < 100, `Average processing time should be < 100ms (was ${averageTime}ms)`);
  
  console.log(`Processed ${messageCount} messages in ${totalTime}ms (avg: ${averageTime}ms)`);
});

performanceTests.test('Concurrent message handling', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 同时发送不同类型的消息
  const concurrentRequests = [
    simulator.sendMessage('popup', 'background', { action: 'ping' }),
    simulator.sendMessage('popup', 'background', { action: 'getSettings' }),
    simulator.sendMessage('popup', 'background', { 
      action: 'translate', 
      text: 'Hello', 
      targetLang: 'zh-CN' 
    }),
    simulator.sendMessage('content', 'background', { action: 'ping' }),
    simulator.sendMessage('popup', 'content', { action: 'getSelectedText' })
  ];
  
  const results = await Promise.all(concurrentRequests);
  
  // 验证所有请求都成功
  const successful = results.filter(r => r.success).length;
  assertEqual(successful, concurrentRequests.length, 'All concurrent requests should succeed');
  
  // 获取统计信息
  const stats = simulator.getStats();
  assertEqual(stats.successfulMessages, concurrentRequests.length, 'Stats should reflect successful messages');
});

performanceTests.test('Message logging and statistics', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 发送一些消息
  await simulator.sendMessage('popup', 'background', { action: 'ping' });
  await simulator.sendMessage('popup', 'background', { action: 'getSettings' });
  await simulator.sendMessage('popup', 'background', { action: 'unknownAction' }); // 这个会失败
  
  const stats = simulator.getStats();
  const log = simulator.getMessageLog();
  
  assertEqual(stats.totalMessages, 3, 'Should track total message count');
  assertEqual(stats.successfulMessages, 2, 'Should track successful messages');
  assertEqual(stats.failedMessages, 1, 'Should track failed messages');
  assertEqual(log.length, 3, 'Should maintain message log');
  
  // 验证日志条目
  const failedEntry = log.find(entry => !entry.success);
  assertExists(failedEntry, 'Should have failed message entry');
  assertExists(failedEntry.error, 'Failed entry should have error');
  
  // 清理测试
  simulator.clearLog();
  assertEqual(simulator.getMessageLog().length, 0, 'Should clear message log');
});

/**
 * 错误场景测试
 */
const errorScenarioTests = new SimpleTest('Error Scenarios');

errorScenarioTests.test('Handler exceptions', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 注册一个会抛出异常的处理器
  simulator.registerHandler('background', 'errorTest', async (message) => {
    throw new Error('Simulated handler error');
  });
  
  const result = await simulator.sendMessage('popup', 'background', {
    action: 'errorTest'
  });
  
  assertEqual(result.success, false, 'Should handle handler exceptions');
  assert(result.error.includes('Simulated handler error'), 'Should propagate error message');
});

errorScenarioTests.test('Invalid message formats', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 测试没有action的消息
  const result = await simulator.processMessage('background', {}, { id: 'test' });
  
  assertEqual(result.success, false, 'Should reject messages without action');
});

errorScenarioTests.test('Component isolation', async () => {
  const simulator = new MessagingSimulator();
  simulator.initializeComponents();
  
  // 在一个组件中注册处理器
  simulator.registerHandler('background', 'testAction', async () => ({ result: 'background' }));
  
  // 尝试在另一个组件中调用
  const bgResult = await simulator.sendMessage('popup', 'background', { action: 'testAction' });
  const contentResult = await simulator.sendMessage('popup', 'content', { action: 'testAction' });
  
  assertEqual(bgResult.success, true, 'Background should handle registered action');
  assertEqual(contentResult.success, false, 'Content should not handle background action');
});

/**
 * 运行所有消息传递测试
 */
async function runMessagingTests() {
  console.log('🚀 Starting Messaging System Tests\n');
  console.log('=' + '='.repeat(70));
  
  try {
    const results = await Promise.all([
      basicMessagingTests.run(),
      complexMessagingTests.run(),
      performanceTests.run(),
      errorScenarioTests.run()
    ]);
    
    console.log('\n' + '=' + '='.repeat(70));
    console.log(`\n🏁 Messaging System Test Results:`);
    
    if (results.every(result => result)) {
      console.log('✅ All messaging tests passed!');
      return true;
    } else {
      console.log('❌ Some messaging tests failed.');
      return false;
    }
    
  } catch (error) {
    console.log(`\n💥 Messaging test runner error: ${error.message}`);
    return false;
  }
}

// 如果直接运行此文件，执行测试
if (require.main === module) {
  runMessagingTests()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Messaging test execution failed:', error);
      process.exit(1);
    });
}

// 导出测试以便其他文件使用
module.exports = {
  MessagingSimulator,
  basicMessagingTests,
  complexMessagingTests,
  performanceTests,
  errorScenarioTests,
  runMessagingTests
};