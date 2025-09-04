// Error Handler Unit Tests
// 测试错误处理器的各项功能

// Mock chrome storage API
global.chrome = {
  storage: {
    local: {
      set: jest.fn(),
      get: jest.fn(),
      remove: jest.fn()
    }
  }
};

// 导入被测试的类
const ErrorHandler = require('../../src/utils/error-handler');

describe('Error Handler Tests', () => {
  let errorHandler;
  
  beforeEach(() => {
    jest.clearAllMocks();
    errorHandler = new ErrorHandler({
      enableDetailedLogging: false,
      maxErrorLogs: 50,
      autoReport: false
    });
  });

  describe('构造函数和初始化', () => {
    test('应该正确初始化默认配置', () => {
      const defaultHandler = new ErrorHandler();
      
      expect(defaultHandler.options.enableDetailedLogging).toBe(false);
      expect(defaultHandler.options.errorLogKey).toBe('error_logs');
      expect(defaultHandler.options.maxErrorLogs).toBe(100);
      expect(defaultHandler.options.autoReport).toBe(false);
    });

    test('应该应用自定义配置', () => {
      const customOptions = {
        enableDetailedLogging: true,
        errorLogKey: 'custom_errors',
        maxErrorLogs: 200,
        autoReport: true
      };
      
      const customHandler = new ErrorHandler(customOptions);
      
      expect(customHandler.options.enableDetailedLogging).toBe(true);
      expect(customHandler.options.errorLogKey).toBe('custom_errors');
      expect(customHandler.options.maxErrorLogs).toBe(200);
      expect(customHandler.options.autoReport).toBe(true);
    });

    test('应该初始化错误分类和统计', () => {
      expect(errorHandler.errorCategories).toHaveProperty('API_ERROR');
      expect(errorHandler.errorCategories).toHaveProperty('NETWORK_ERROR');
      expect(errorHandler.errorCategories).toHaveProperty('CONFIG_ERROR');
      
      expect(errorHandler.errorSeverity).toHaveProperty('CRITICAL');
      expect(errorHandler.errorSeverity).toHaveProperty('HIGH');
      expect(errorHandler.errorSeverity).toHaveProperty('MEDIUM');
      
      expect(errorHandler.stats.totalErrors).toBe(0);
      expect(errorHandler.stats.errorsByCategory).toEqual({});
      expect(errorHandler.stats.errorsBySeverity).toEqual({});
    });
  });

  describe('错误分析功能', () => {
    test('应该正确分析基本错误信息', () => {
      const error = new Error('Test error message');
      error.stack = 'Error stack trace';
      
      const errorInfo = errorHandler.analyzeError(error, { testContext: true });
      
      expect(errorInfo.id).toMatch(/^err_\d+_[a-z0-9]+$/);
      expect(errorInfo.timestamp).toBeCloseTo(Date.now(), -3);
      expect(errorInfo.message).toBe('Test error message');
      expect(errorInfo.stack).toBe('Error stack trace');
      expect(errorInfo.name).toBe('Error');
      expect(errorInfo.context).toEqual({ testContext: true });
      expect(errorInfo.category).toBeDefined();
      expect(errorInfo.severity).toBeDefined();
    });

    test('应该处理带有额外属性的错误', () => {
      const error = new Error('API Error');
      error.status = 401;
      error.code = 'invalid_api_key';
      error.type = 'authentication_error';
      
      const errorInfo = errorHandler.analyzeError(error);
      
      expect(errorInfo.httpStatus).toBe(401);
      expect(errorInfo.errorCode).toBe('invalid_api_key');
      expect(errorInfo.errorType).toBe('authentication_error');
    });
  });

  describe('错误分类功能', () => {
    test('应该正确分类API错误', () => {
      const apiErrors = [
        new Error('API调用失败'),
        { name: 'APIError', message: 'API error' },
        { message: 'fetch failed', status: 500 }
      ];

      apiErrors.forEach(error => {
        const category = errorHandler.categorizeError(error);
        expect(category).toBe(errorHandler.errorCategories.API_ERROR);
      });
    });

    test('应该正确分类网络错误', () => {
      const networkErrors = [
        { name: 'NetworkError', message: 'Network failed' },
        { name: 'TimeoutError', message: 'Request timeout' },
        new Error('网络连接错误'),
        new Error('connection refused')
      ];

      networkErrors.forEach(error => {
        const category = errorHandler.categorizeError(error);
        expect(category).toBe(errorHandler.errorCategories.NETWORK_ERROR);
      });
    });

    test('应该正确分类配置错误', () => {
      const configErrors = [
        new Error('API密钥无效'),
        new Error('配置文件错误'),
        new Error('settings not found'),
        new Error('config validation failed')
      ];

      configErrors.forEach(error => {
        const category = errorHandler.categorizeError(error);
        expect(category).toBe(errorHandler.errorCategories.CONFIG_ERROR);
      });
    });

    test('应该正确分类验证错误', () => {
      const validationErrors = [
        new Error('验证失败'),
        new Error('invalid format'),
        new Error('validation error'),
        new Error('格式不正确')
      ];

      validationErrors.forEach(error => {
        const category = errorHandler.categorizeError(error);
        expect(category).toBe(errorHandler.errorCategories.VALIDATION_ERROR);
      });
    });

    test('应该正确分类存储错误', () => {
      const storageErrors = [
        { name: 'StorageError', message: 'Storage failed' },
        new Error('存储访问失败'),
        new Error('storage quota exceeded')
      ];

      storageErrors.forEach(error => {
        const category = errorHandler.categorizeError(error);
        expect(category).toBe(errorHandler.errorCategories.STORAGE_ERROR);
      });
    });

    test('应该将未知错误分类为UNKNOWN_ERROR', () => {
      const unknownError = new Error('未知的错误类型');
      const category = errorHandler.categorizeError(unknownError);
      expect(category).toBe(errorHandler.errorCategories.UNKNOWN_ERROR);
    });
  });

  describe('错误严重程度评估', () => {
    test('应该根据HTTP状态码评估严重程度', () => {
      const testCases = [
        { error: { status: 500 }, expected: errorHandler.errorSeverity.CRITICAL },
        { error: { status: 429 }, expected: errorHandler.errorSeverity.HIGH },
        { error: { status: 404 }, expected: errorHandler.errorSeverity.MEDIUM }
      ];

      testCases.forEach(({ error, expected }) => {
        const severity = errorHandler.assessSeverity(error);
        expect(severity).toBe(expected);
      });
    });

    test('应该根据错误消息内容评估严重程度', () => {
      const testCases = [
        { error: new Error('API密钥无效'), expected: errorHandler.errorSeverity.CRITICAL },
        { error: new Error('authentication failed'), expected: errorHandler.errorSeverity.CRITICAL },
        { error: { name: 'NetworkError' }, expected: errorHandler.errorSeverity.HIGH },
        { error: { name: 'TimeoutError' }, expected: errorHandler.errorSeverity.HIGH },
        { error: new Error('验证失败'), expected: errorHandler.errorSeverity.MEDIUM },
        { error: new Error('format error'), expected: errorHandler.errorSeverity.MEDIUM }
      ];

      testCases.forEach(({ error, expected }) => {
        const severity = errorHandler.assessSeverity(error);
        expect(severity).toBe(expected);
      });
    });

    test('应该根据上下文调整严重程度', () => {
      const error = new Error('一般错误');
      
      const highSeverity = errorHandler.assessSeverity(error, { isCriticalOperation: true });
      const mediumSeverity = errorHandler.assessSeverity(error, { isUserInitiated: true });
      const lowSeverity = errorHandler.assessSeverity(error, {});
      
      expect(highSeverity).toBe(errorHandler.errorSeverity.HIGH);
      expect(mediumSeverity).toBe(errorHandler.errorSeverity.MEDIUM);
      expect(lowSeverity).toBe(errorHandler.errorSeverity.LOW);
    });
  });

  describe('用户友好错误消息', () => {
    test('应该为API错误生成友好消息', () => {
      const testCases = [
        {
          errorInfo: { category: 'api', httpStatus: 401 },
          expectedTitle: 'API密钥验证失败',
          expectedActions: ['openSettings', 'retry']
        },
        {
          errorInfo: { category: 'api', httpStatus: 429 },
          expectedTitle: 'API调用频率过高',
          expectedActions: ['retry', 'waitAndRetry']
        },
        {
          errorInfo: { category: 'api', httpStatus: 500 },
          expectedTitle: 'OpenAI服务异常',
          expectedActions: ['retry', 'checkStatus']
        }
      ];

      testCases.forEach(({ errorInfo, expectedTitle, expectedActions }) => {
        const messages = errorHandler.getUserFriendlyMessages(errorInfo);
        expect(messages.title).toBe(expectedTitle);
        expect(messages.actions).toEqual(expectedActions);
      });
    });

    test('应该为网络错误生成友好消息', () => {
      const errorInfo = { category: 'network' };
      const messages = errorHandler.getUserFriendlyMessages(errorInfo);
      
      expect(messages.title).toBe('网络连接错误');
      expect(messages.actions).toContain('checkConnection');
      expect(messages.actions).toContain('retry');
    });

    test('应该为配置错误生成友好消息', () => {
      const errorInfo = { category: 'config' };
      const messages = errorHandler.getUserFriendlyMessages(errorInfo);
      
      expect(messages.title).toBe('配置错误');
      expect(messages.actions).toContain('openSettings');
    });

    test('应该为验证错误生成友好消息', () => {
      const errorInfo = { category: 'validation' };
      const messages = errorHandler.getUserFriendlyMessages(errorInfo);
      
      expect(messages.title).toBe('输入验证失败');
      expect(messages.actions).toContain('checkInput');
    });
  });

  describe('重试和上报判断', () => {
    test('应该正确判断是否可以重试', () => {
      const retryableErrors = [
        { category: 'network' },
        { category: 'api', httpStatus: 500 },
        { category: 'api', httpStatus: 429 }
      ];

      const nonRetryableErrors = [
        { category: 'api', httpStatus: 401 },
        { category: 'api', httpStatus: 403 },
        { category: 'validation' },
        { category: 'config' }
      ];

      retryableErrors.forEach(errorInfo => {
        expect(errorHandler.canRetry(errorInfo)).toBe(true);
      });

      nonRetryableErrors.forEach(errorInfo => {
        expect(errorHandler.canRetry(errorInfo)).toBe(false);
      });
    });

    test('应该正确判断是否应该上报', () => {
      const autoReportErrors = [
        { severity: 'critical', category: 'api' },
        { severity: 'high', category: 'network' }
      ];

      const noReportErrors = [
        { severity: 'medium', category: 'config' },
        { severity: 'low', category: 'validation' }
      ];

      autoReportErrors.forEach(errorInfo => {
        expect(errorHandler.shouldReport(errorInfo)).toBe(true);
      });

      noReportErrors.forEach(errorInfo => {
        expect(errorHandler.shouldReport(errorInfo)).toBe(false);
      });
    });
  });

  describe('错误处理主流程', () => {
    test('应该成功处理完整的错误', async () => {
      const error = new Error('测试错误');
      const context = { operation: 'translate' };
      
      const result = await errorHandler.handleError(error, context);
      
      expect(result.id).toMatch(/^err_\d+_[a-z0-9]+$/);
      expect(result.category).toBeDefined();
      expect(result.severity).toBeDefined();
      expect(result.title).toBeDefined();
      expect(result.message).toBeDefined();
      expect(result.suggestion).toBeDefined();
      expect(result.actions).toBeInstanceOf(Array);
      expect(result.timestamp).toBeCloseTo(Date.now(), -3);
      expect(result.canRetry).toBeDefined();
      expect(result.shouldReport).toBeDefined();
    });

    test('应该更新统计信息', async () => {
      const error1 = new Error('API错误');
      error1.status = 500;
      
      const error2 = new Error('网络错误');
      
      await errorHandler.handleError(error1);
      await errorHandler.handleError(error2);
      
      expect(errorHandler.stats.totalErrors).toBe(2);
      expect(errorHandler.stats.errorsByCategory).toHaveProperty('api', 1);
      expect(errorHandler.stats.errorsByCategory).toHaveProperty('unknown', 1);
      expect(errorHandler.stats.errorsBySeverity).toHaveProperty('critical', 1);
    });

    test('应该处理处理过程中的异常', async () => {
      // 模拟分析过程中的异常
      const originalAnalyzeError = errorHandler.analyzeError;
      errorHandler.analyzeError = jest.fn(() => {
        throw new Error('分析失败');
      });

      const result = await errorHandler.handleError(new Error('原始错误'));
      
      expect(result.title).toBe('系统错误');
      expect(result.message).toBe('遇到了未知错误，请稍后重试。');
      
      // 恢复原方法
      errorHandler.analyzeError = originalAnalyzeError;
    });
  });

  describe('错误日志记录', () => {
    test('应该在简单模式下记录控制台日志', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      
      const errorInfo = {
        id: 'test-id',
        category: 'api',
        message: '测试错误',
        timestamp: Date.now()
      };
      
      await errorHandler.logError(errorInfo);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        '[api] 测试错误',
        errorInfo
      );
      
      consoleSpy.mockRestore();
    });

    test('应该在详细模式下记录存储日志', async () => {
      const detailedHandler = new ErrorHandler({ enableDetailedLogging: true });
      chrome.storage.local.get.mockImplementation((key, callback) => {
        callback({ [key]: [] });
      });
      
      const errorInfo = {
        id: 'test-id',
        category: 'api',
        severity: 'high',
        message: '测试错误',
        context: { test: true },
        stack: 'error stack',
        timestamp: Date.now()
      };
      
      await detailedHandler.logError(errorInfo);
      
      expect(chrome.storage.local.set).toHaveBeenCalledWith({
        error_logs: expect.arrayContaining([
          expect.objectContaining({
            id: 'test-id',
            category: 'api',
            severity: 'high'
          })
        ])
      });
    });

    test('应该限制日志数量', async () => {
      const handler = new ErrorHandler({ 
        enableDetailedLogging: true, 
        maxErrorLogs: 3 
      });
      
      // Mock现有日志（5条）
      const existingLogs = Array.from({ length: 5 }, (_, i) => ({
        id: `old-${i}`,
        timestamp: Date.now() - (i + 1) * 1000
      }));
      
      chrome.storage.local.get.mockImplementation((key, callback) => {
        callback({ [key]: existingLogs });
      });
      
      const errorInfo = {
        id: 'new-error',
        category: 'api',
        timestamp: Date.now()
      };
      
      await handler.logError(errorInfo);
      
      expect(chrome.storage.local.set).toHaveBeenCalledWith({
        error_logs: expect.arrayContaining([
          expect.objectContaining({ id: 'new-error' })
        ])
      });
      
      const savedLogs = chrome.storage.local.set.mock.calls[0][0].error_logs;
      expect(savedLogs).toHaveLength(3); // 应该限制为3条
    });
  });

  describe('错误日志管理', () => {
    test('应该获取错误日志', async () => {
      const mockLogs = [
        { id: 'error1', timestamp: Date.now() },
        { id: 'error2', timestamp: Date.now() - 1000 }
      ];
      
      chrome.storage.local.get.mockImplementation((key, callback) => {
        callback({ [key]: mockLogs });
      });
      
      const logs = await errorHandler.getErrorLogs();
      expect(logs).toEqual(mockLogs);
    });

    test('应该处理获取日志失败', async () => {
      chrome.storage.local.get.mockImplementation((key, callback) => {
        callback({});
      });
      
      const logs = await errorHandler.getErrorLogs();
      expect(logs).toEqual([]);
    });

    test('应该清空错误日志', async () => {
      const result = await errorHandler.clearErrorLogs();
      
      expect(chrome.storage.local.remove).toHaveBeenCalledWith('error_logs');
      expect(result.success).toBe(true);
    });
  });

  describe('统计信息和监控', () => {
    test('应该获取详细统计信息', () => {
      // 添加一些统计数据
      errorHandler.stats.totalErrors = 10;
      errorHandler.stats.errorsByCategory = { api: 5, network: 3, config: 2 };
      errorHandler.stats.errorsBySeverity = { critical: 2, high: 4, medium: 4 };
      errorHandler.stats.startTime = Date.now() - 60000; // 1分钟前
      
      const stats = errorHandler.getStats();
      
      expect(stats.totalErrors).toBe(10);
      expect(stats.uptime).toBeCloseTo(60000, -3);
      expect(stats.errorRate).toBeCloseTo(10, -1); // 10错误/分钟
      expect(stats.topErrorCategory).toEqual({ category: 'api', count: 5 });
    });

    test('应该正确识别最多错误的类别', () => {
      errorHandler.stats.errorsByCategory = { api: 5, network: 8, config: 2 };
      
      const topCategory = errorHandler.getTopErrorCategory();
      expect(topCategory).toEqual({ category: 'network', count: 8 });
    });

    test('应该支持重置统计信息', () => {
      errorHandler.stats.totalErrors = 10;
      errorHandler.stats.errorsByCategory = { api: 5 };
      errorHandler.stats.lastError = { id: 'test' };
      
      errorHandler.resetStats();
      
      expect(errorHandler.stats.totalErrors).toBe(0);
      expect(errorHandler.stats.errorsByCategory).toEqual({});
      expect(errorHandler.stats.lastError).toBeNull();
      expect(errorHandler.stats.startTime).toBeCloseTo(Date.now(), -3);
    });
  });

  describe('事件监听器', () => {
    test('应该添加和触发错误监听器', async () => {
      const listener = jest.fn();
      errorHandler.onError(listener);
      
      const error = new Error('测试错误');
      await errorHandler.handleError(error);
      
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          message: '测试错误',
          category: expect.any(String)
        })
      );
    });

    test('应该支持移除错误监听器', async () => {
      const listener = jest.fn();
      const removeListener = errorHandler.onError(listener);
      
      removeListener();
      
      const error = new Error('测试错误');
      await errorHandler.handleError(error);
      
      expect(listener).not.toHaveBeenCalled();
    });

    test('应该验证监听器是函数', () => {
      expect(() => {
        errorHandler.onError('not a function');
      }).toThrow('错误监听器必须是一个函数');
    });

    test('应该处理监听器执行错误', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      
      const faultyListener = jest.fn(() => {
        throw new Error('监听器错误');
      });
      
      errorHandler.onError(faultyListener);
      
      const error = new Error('原始错误');
      await errorHandler.handleError(error);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        '错误监听器执行失败:',
        expect.any(Error)
      );
      
      consoleSpy.mockRestore();
    });
  });

  describe('全局错误处理器', () => {
    test('应该设置全局错误处理器', () => {
      // Mock window对象和addEventListener
      global.window = {
        addEventListener: jest.fn()
      };
      
      const mockErrorHandler = {
        handleError: jest.fn()
      };
      
      ErrorHandler.setupGlobalErrorHandler(mockErrorHandler);
      
      expect(window.addEventListener).toHaveBeenCalledWith('unhandledrejection', expect.any(Function));
      expect(window.addEventListener).toHaveBeenCalledWith('error', expect.any(Function));
      
      // 清理
      delete global.window;
    });
  });

  describe('辅助工具方法', () => {
    test('应该生成唯一的错误ID', () => {
      const id1 = errorHandler.generateErrorId();
      const id2 = errorHandler.generateErrorId();
      
      expect(id1).toMatch(/^err_\d+_[a-z0-9]+$/);
      expect(id2).toMatch(/^err_\d+_[a-z0-9]+$/);
      expect(id1).not.toBe(id2);
    });

    test('应该正确更新统计信息', () => {
      const errorInfo = {
        category: 'api',
        severity: 'high',
        timestamp: Date.now()
      };
      
      errorHandler.updateStats(errorInfo);
      
      expect(errorHandler.stats.totalErrors).toBe(1);
      expect(errorHandler.stats.errorsByCategory.api).toBe(1);
      expect(errorHandler.stats.errorsBySeverity.high).toBe(1);
      expect(errorHandler.stats.lastError).toBe(errorInfo);
    });
  });
});