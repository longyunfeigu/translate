// Web Translation Plugin - Message Routing Tests
// 测试消息传递和协调机制的完整功能

// 模拟Chrome Extension API
const mockChrome = {
  runtime: {
    onMessage: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    },
    onConnect: {
      addListener: jest.fn()
    },
    onStartup: {
      addListener: jest.fn()
    },
    sendMessage: jest.fn(),
    connect: jest.fn(),
    id: 'test-extension-id'
  },
  storage: {
    local: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn()
    }
  },
  contextMenus: {
    create: jest.fn(),
    update: jest.fn(),
    removeAll: jest.fn(),
    onClicked: {
      addListener: jest.fn()
    }
  },
  tabs: {
    sendMessage: jest.fn()
  }
};

// 设置全局Chrome对象
global.chrome = mockChrome;
global.globalThis = global;

// 导入要测试的模块
const { MessageActions, MessageSources, MessagePriority, ErrorTypes, MessageFactory, MessageValidator } = require('../../src/messaging/message-types.js');
const { MessageRouter } = require('../../src/background/message-router.js');
const ConnectionManager = require('../../src/messaging/connection-manager.js');
const EnhancedMessageValidator = require('../../src/utils/message-validator.js');

describe('消息传递和协调机制测试', () => {
  let messageRouter;
  let connectionManager;
  let messageValidator;
  
  beforeEach(() => {
    // 清理模拟调用记录
    jest.clearAllMocks();
    
    // 初始化组件
    messageRouter = new MessageRouter();
    connectionManager = new ConnectionManager();
    messageValidator = new EnhancedMessageValidator();
    
    messageRouter.initialize();
  });
  
  afterEach(() => {
    // 清理资源
    if (messageRouter) {
      messageRouter.cleanup();
    }
    if (connectionManager) {
      connectionManager.destroy();
    }
  });

  describe('消息类型和常量', () => {
    test('应该定义所有必需的消息动作', () => {
      expect(MessageActions.TRANSLATE_TEXT).toBeDefined();
      expect(MessageActions.GET_CONFIG).toBeDefined();
      expect(MessageActions.SET_CONFIG).toBeDefined();
      expect(MessageActions.PING).toBeDefined();
      expect(MessageActions.BATCH_REQUEST).toBeDefined();
    });
    
    test('应该定义消息来源类型', () => {
      expect(MessageSources.BACKGROUND).toBe('background');
      expect(MessageSources.CONTENT_SCRIPT).toBe('content_script');
      expect(MessageSources.POPUP).toBe('popup');
      expect(MessageSources.OPTIONS).toBe('options');
    });
    
    test('应该定义优先级枚举', () => {
      expect(MessagePriority.LOW).toBe(0);
      expect(MessagePriority.NORMAL).toBe(1);
      expect(MessagePriority.HIGH).toBe(2);
      expect(MessagePriority.CRITICAL).toBe(3);
    });
    
    test('应该定义错误类型', () => {
      expect(ErrorTypes.VALIDATION_ERROR).toBeDefined();
      expect(ErrorTypes.NETWORK_ERROR).toBeDefined();
      expect(ErrorTypes.API_ERROR).toBeDefined();
      expect(ErrorTypes.TIMEOUT_ERROR).toBeDefined();
    });
  });

  describe('消息工厂 (MessageFactory)', () => {
    test('应该创建基础消息', () => {
      const message = MessageFactory.createMessage('testAction', { data: 'test' });
      
      expect(message.action).toBe('testAction');
      expect(message.data).toBe('test');
      expect(message.messageId).toBeDefined();
      expect(message.timestamp).toBeDefined();
      expect(message.source).toBe(MessageSources.BACKGROUND);
      expect(message.priority).toBe(MessagePriority.NORMAL);
    });
    
    test('应该创建翻译消息', () => {
      const message = MessageFactory.createTranslateMessage('Hello', {
        targetLang: 'zh-CN',
        source: MessageSources.CONTENT_SCRIPT
      });
      
      expect(message.action).toBe(MessageActions.TRANSLATE_TEXT);
      expect(message.text).toBe('Hello');
      expect(message.targetLang).toBe('zh-CN');
      expect(message.sourceLang).toBe('auto');
      expect(message.useCache).toBe(true);
    });
    
    test('应该创建配置消息', () => {
      const config = { apiKey: 'test-key', model: 'gpt-3.5-turbo' };
      const message = MessageFactory.createConfigMessage(config);
      
      expect(message.action).toBe(MessageActions.SET_CONFIG);
      expect(message.config).toEqual(config);
      expect(message.validate).toBe(true);
      expect(message.merge).toBe(true);
    });
    
    test('应该创建成功响应', () => {
      const response = MessageFactory.createResponse(true, { result: 'success' }, {
        messageId: 'test-id',
        processingTime: 100
      });
      
      expect(response.success).toBe(true);
      expect(response.data).toEqual({ result: 'success' });
      expect(response.messageId).toBe('test-id');
      expect(response.processingTime).toBe(100);
    });
    
    test('应该创建错误响应', () => {
      const error = new Error('Test error');
      const response = MessageFactory.createErrorResponse(error, {
        errorType: ErrorTypes.VALIDATION_ERROR,
        recoverable: true
      });
      
      expect(response.success).toBe(false);
      expect(response.error).toBe('Test error');
      expect(response.errorType).toBe(ErrorTypes.VALIDATION_ERROR);
      expect(response.recoverable).toBe(true);
    });
  });

  describe('消息验证器 (MessageValidator)', () => {
    test('应该验证有效消息', () => {
      const validMessage = {
        action: 'testAction',
        data: 'test'
      };
      
      const errors = MessageValidator.validate(validMessage);
      expect(errors).toHaveLength(0);
    });
    
    test('应该拒绝无效消息', () => {
      const invalidMessage = {
        // 缺少action字段
        data: 'test'
      };
      
      const errors = MessageValidator.validate(invalidMessage);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('action');
    });
    
    test('应该验证翻译消息', () => {
      const translateMessage = {
        action: MessageActions.TRANSLATE_TEXT,
        text: 'Hello world'
      };
      
      const errors = MessageValidator.validate(translateMessage, ['BASE_MESSAGE', 'TRANSLATE_MESSAGE']);
      expect(errors).toHaveLength(0);
    });
    
    test('应该拒绝空的翻译文本', () => {
      const invalidTranslateMessage = {
        action: MessageActions.TRANSLATE_TEXT
        // 缺少text字段
      };
      
      const errors = MessageValidator.validate(invalidTranslateMessage, ['BASE_MESSAGE', 'TRANSLATE_MESSAGE']);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('增强消息验证器 (EnhancedMessageValidator)', () => {
    test('应该执行完整的消息验证', async () => {
      const message = MessageFactory.createTranslateMessage('Hello world');
      const sender = { id: 'test-sender', tab: { url: 'https://example.com' } };
      
      const result = await messageValidator.validateMessage(message, sender);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.sanitizedMessage).toBeDefined();
      expect(result.metadata.validationTime).toBeGreaterThan(0);
      expect(result.metadata.securityChecks).toBeDefined();
    });
    
    test('应该检测安全威胁', async () => {
      const maliciousMessage = {
        action: MessageActions.TRANSLATE_TEXT,
        text: 'Hello <script>alert("xss")</script>'
      };
      
      const result = await messageValidator.validateMessage(maliciousMessage);
      
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.metadata.securityChecks.some(check => check.result === 'failed')).toBe(true);
    });
    
    test('应该执行速率限制检查', async () => {
      const message = MessageFactory.createMessage('testAction');
      const sender = { id: 'test-sender' };
      
      // 第一次调用应该通过
      const result1 = await messageValidator.validateMessage(message, sender);
      expect(result1.valid).toBe(true);
      
      // 快速连续调用多次应该触发速率限制
      for (let i = 0; i < 150; i++) {
        await messageValidator.validateMessage(message, sender);
      }
      
      const resultRateLimited = await messageValidator.validateMessage(message, sender);
      expect(resultRateLimited.valid).toBe(false);
      expect(resultRateLimited.errors.some(error => error.includes('速率限制'))).toBe(true);
    });
    
    test('应该清理和标准化消息', async () => {
      const message = {
        action: MessageActions.TRANSLATE_TEXT,
        text: 'Hello world'
        // 缺少messageId和timestamp
      };
      
      const result = await messageValidator.validateMessage(message);
      
      expect(result.sanitizedMessage.messageId).toBeDefined();
      expect(result.sanitizedMessage.timestamp).toBeDefined();
      expect(result.sanitizedMessage.source).toBeDefined();
    });
  });

  describe('消息路由器 (MessageRouter)', () => {
    test('应该注册和路由消息处理器', async () => {
      const mockHandler = jest.fn().mockResolvedValue('test result');
      messageRouter.register('testAction', mockHandler);
      
      const message = { action: 'testAction', data: 'test' };
      const sender = { id: 'test-sender' };
      
      const result = await messageRouter.route(message, sender);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe('test result');
      expect(mockHandler).toHaveBeenCalledWith(message, sender, expect.any(Object));
    });
    
    test('应该处理未注册的动作', async () => {
      const message = { action: 'unknownAction' };
      const sender = { id: 'test-sender' };
      
      const result = await messageRouter.route(message, sender);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('No handler registered');
    });
    
    test('应该执行中间件链', async () => {
      const middleware1 = jest.fn().mockImplementation(async (context) => {
        context.middleware1Executed = true;
      });
      const middleware2 = jest.fn().mockImplementation(async (context) => {
        context.middleware2Executed = true;
      });
      
      messageRouter.use(middleware1);
      messageRouter.use(middleware2);
      
      const mockHandler = jest.fn().mockImplementation(async (message, sender, context) => {
        return {
          middleware1Executed: context.middleware1Executed,
          middleware2Executed: context.middleware2Executed
        };
      });
      
      messageRouter.register('testAction', mockHandler);
      
      const message = { action: 'testAction' };
      const sender = { id: 'test-sender' };
      
      const result = await messageRouter.route(message, sender);
      
      expect(middleware1).toHaveBeenCalled();
      expect(middleware2).toHaveBeenCalled();
      expect(result.data.middleware1Executed).toBe(true);
      expect(result.data.middleware2Executed).toBe(true);
    });
    
    test('应该处理处理器超时', async () => {
      const slowHandler = jest.fn().mockImplementation(() => {
        return new Promise(resolve => setTimeout(resolve, 100));
      });
      
      messageRouter.register('slowAction', slowHandler, { timeout: 50 });
      
      const message = { action: 'slowAction' };
      const sender = { id: 'test-sender' };
      
      const result = await messageRouter.route(message, sender);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('timeout');
    });
    
    test('应该更新统计信息', async () => {
      const mockHandler = jest.fn().mockResolvedValue('success');
      messageRouter.register('testAction', mockHandler);
      
      const initialStats = messageRouter.getStats();
      expect(initialStats.totalMessages).toBe(0);
      
      await messageRouter.route({ action: 'testAction' }, { id: 'test' });
      
      const updatedStats = messageRouter.getStats();
      expect(updatedStats.totalMessages).toBe(1);
      expect(updatedStats.successfulMessages).toBe(1);
    });
  });

  describe('连接管理器 (ConnectionManager)', () => {
    let mockPort;
    
    beforeEach(() => {
      mockPort = {
        name: 'test-connection',
        sender: { id: 'test-sender', tab: { id: 1, url: 'https://example.com' } },
        onMessage: { addListener: jest.fn() },
        onDisconnect: { addListener: jest.fn() },
        postMessage: jest.fn(),
        disconnect: jest.fn()
      };
    });
    
    test('应该处理新连接', () => {
      const connectionEstablishedHandler = jest.fn();
      connectionManager.addEventListener('connectionEstablished', connectionEstablishedHandler);
      
      connectionManager.handleNewConnection(mockPort);
      
      const stats = connectionManager.getStats();
      expect(stats.activeConnections).toBe(1);
      expect(connectionEstablishedHandler).toHaveBeenCalled();
    });
    
    test('应该发送心跳消息', () => {
      connectionManager.handleNewConnection(mockPort);
      const connections = connectionManager.getActiveConnections();
      const connectionId = connections[0].connectionId;
      
      connectionManager.sendHeartbeat(connectionId);
      
      expect(mockPort.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          action: MessageActions.PING,
          heartbeat: true
        })
      );
    });
    
    test('应该处理连接断开', () => {
      const connectionDisconnectedHandler = jest.fn();
      connectionManager.addEventListener('connectionDisconnected', connectionDisconnectedHandler);
      
      connectionManager.handleNewConnection(mockPort);
      const connections = connectionManager.getActiveConnections();
      const connectionId = connections[0].connectionId;
      
      connectionManager.handleConnectionDisconnect(connectionId);
      
      const statsAfterDisconnect = connectionManager.getStats();
      expect(statsAfterDisconnect.activeConnections).toBe(0);
      expect(connectionDisconnectedHandler).toHaveBeenCalled();
    });
    
    test('应该广播消息到所有连接', () => {
      connectionManager.handleNewConnection(mockPort);
      
      const message = { action: 'broadcastTest', data: 'test' };
      const sent = connectionManager.broadcastMessage(message);
      
      expect(sent).toBe(1);
      expect(mockPort.postMessage).toHaveBeenCalledWith(message);
    });
    
    test('应该过滤广播消息', () => {
      mockPort.name = 'content_script';
      connectionManager.handleNewConnection(mockPort);
      
      const message = { action: 'filterTest', data: 'test' };
      const filter = (connection) => connection.name === 'popup'; // 只发给popup
      const sent = connectionManager.broadcastMessage(message, filter);
      
      expect(sent).toBe(0); // 没有popup连接
      expect(mockPort.postMessage).not.toHaveBeenCalled();
    });
    
    test('应该获取连接统计信息', () => {
      connectionManager.handleNewConnection(mockPort);
      
      const stats = connectionManager.getStats();
      
      expect(stats.totalConnections).toBe(1);
      expect(stats.activeConnections).toBe(1);
      expect(stats.connections).toBe(1);
      expect(stats.heartbeatIntervals).toBe(1);
    });
  });

  describe('端到端消息传递测试', () => {
    test('应该完整处理翻译请求流程', async () => {
      // 模拟翻译处理器
      const mockTranslateHandler = jest.fn().mockResolvedValue({
        translatedText: '你好世界',
        sourceLanguage: 'en',
        targetLanguage: 'zh-CN',
        fromCache: false
      });
      
      messageRouter.register(MessageActions.TRANSLATE_TEXT, mockTranslateHandler);
      
      // 创建翻译消息
      const message = MessageFactory.createTranslateMessage('Hello world', {
        targetLang: 'zh-CN',
        source: MessageSources.CONTENT_SCRIPT
      });
      
      const sender = {
        id: 'content-script',
        tab: { id: 1, url: 'https://example.com' }
      };
      
      // 验证消息
      const validationResult = await messageValidator.validateMessage(message, sender);
      expect(validationResult.valid).toBe(true);
      
      // 路由消息
      const routingResult = await messageRouter.route(validationResult.sanitizedMessage, sender);
      
      expect(routingResult.success).toBe(true);
      expect(routingResult.data.translatedText).toBe('你好世界');
      expect(mockTranslateHandler).toHaveBeenCalled();
    });
    
    test('应该处理批处理请求', async () => {
      const mockBatchHandler = jest.fn().mockResolvedValue({
        results: [
          { success: true, data: '你好' },
          { success: true, data: '世界' }
        ],
        totalRequests: 2,
        successfulRequests: 2
      });
      
      messageRouter.register(MessageActions.BATCH_REQUEST, mockBatchHandler);
      
      const batchMessage = MessageFactory.createBatchMessage([
        { action: MessageActions.TRANSLATE_TEXT, text: 'Hello' },
        { action: MessageActions.TRANSLATE_TEXT, text: 'World' }
      ]);
      
      const sender = { id: 'batch-client' };
      
      const result = await messageRouter.route(batchMessage, sender);
      
      expect(result.success).toBe(true);
      expect(result.data.results).toHaveLength(2);
      expect(result.data.successfulRequests).toBe(2);
    });
    
    test('应该处理错误情况', async () => {
      const mockFailingHandler = jest.fn().mockRejectedValue(new Error('处理失败'));
      
      messageRouter.register('failingAction', mockFailingHandler);
      
      const message = { action: 'failingAction', data: 'test' };
      const sender = { id: 'test-sender' };
      
      const result = await messageRouter.route(message, sender);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe('处理失败');
      expect(result.processingTime).toBeGreaterThan(0);
    });
    
    test('应该处理连接和消息的完整生命周期', () => {
      const messageReceivedHandler = jest.fn();
      connectionManager.addEventListener('messageReceived', messageReceivedHandler);
      
      // 建立连接
      connectionManager.handleNewConnection(mockPort);
      
      // 模拟收到消息
      const messageHandler = mockPort.onMessage.addListener.mock.calls[0][0];
      const testMessage = { action: MessageActions.PING, heartbeat: true };
      
      messageHandler(testMessage);
      
      expect(messageReceivedHandler).toHaveBeenCalledWith(
        expect.objectContaining({
          message: testMessage
        })
      );
      
      // 获取连接信息
      const connections = connectionManager.getActiveConnections();
      expect(connections).toHaveLength(1);
      expect(connections[0].messageCount).toBe(1);
    });
  });

  describe('性能和可靠性测试', () => {
    test('应该处理大量并发消息', async () => {
      const mockHandler = jest.fn().mockImplementation(async (message) => {
        // 模拟一些异步处理
        await new Promise(resolve => setTimeout(resolve, Math.random() * 10));
        return { processed: message.id };
      });
      
      messageRouter.register('concurrentTest', mockHandler);
      
      // 创建100个并发消息
      const promises = Array.from({ length: 100 }, (_, i) => {
        const message = { action: 'concurrentTest', id: i };
        const sender = { id: `sender-${i}` };
        return messageRouter.route(message, sender);
      });
      
      const results = await Promise.all(promises);
      
      expect(results).toHaveLength(100);
      expect(results.every(r => r.success)).toBe(true);
      expect(mockHandler).toHaveBeenCalledTimes(100);
    });
    
    test('应该处理大消息', async () => {
      const largeText = 'A'.repeat(10000); // 10KB文本
      const message = MessageFactory.createTranslateMessage(largeText);
      
      const validationResult = await messageValidator.validateMessage(message);
      
      expect(validationResult.valid).toBe(true);
      expect(validationResult.sanitizedMessage.text).toHaveLength(10000);
    });
    
    test('应该拒绝过大的消息', async () => {
      const hugeText = 'A'.repeat(60000); // 60KB文本，超过限制
      const message = MessageFactory.createTranslateMessage(hugeText);
      
      const validationResult = await messageValidator.validateMessage(message);
      
      expect(validationResult.valid).toBe(false);
      expect(validationResult.errors.some(error => error.includes('长度超过限制'))).toBe(true);
    });
    
    test('应该维护准确的统计信息', async () => {
      const mockHandler = jest.fn()
        .mockResolvedValueOnce('success')
        .mockRejectedValueOnce(new Error('failure'))
        .mockResolvedValueOnce('success');
      
      messageRouter.register('statsTest', mockHandler);
      
      // 执行3个请求：成功、失败、成功
      await messageRouter.route({ action: 'statsTest' }, { id: '1' });
      await messageRouter.route({ action: 'statsTest' }, { id: '2' });
      await messageRouter.route({ action: 'statsTest' }, { id: '3' });
      
      const stats = messageRouter.getStats();
      expect(stats.totalMessages).toBe(3);
      expect(stats.successfulMessages).toBe(2);
      expect(stats.failedMessages).toBe(1);
      expect(parseFloat(stats.successRate)).toBeCloseTo(66.67, 1);
    });
  });
});