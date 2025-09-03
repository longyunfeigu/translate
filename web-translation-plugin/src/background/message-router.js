// Web Translation Plugin - Message Router
// 消息路由和处理系统

/**
 * 消息路由器类
 * 负责管理消息处理器、路由规则和中间件
 */
class MessageRouter {
  constructor() {
    this.handlers = new Map();
    this.middlewares = [];
    this.stats = {
      totalMessages: 0,
      successfulMessages: 0,
      failedMessages: 0,
      averageProcessingTime: 0
    };
    this.isInitialized = false;
  }

  /**
   * 初始化路由器
   */
  initialize() {
    if (this.isInitialized) {
      return;
    }

    // 注册基础中间件
    this.use(this.loggingMiddleware.bind(this));
    this.use(this.validationMiddleware.bind(this));
    this.use(this.rateLimitingMiddleware.bind(this));

    this.isInitialized = true;
    console.log('Message router initialized');
  }

  /**
   * 注册消息处理器
   * @param {string} action - 消息动作
   * @param {Function} handler - 处理函数
   * @param {Object} options - 选项配置
   */
  register(action, handler, options = {}) {
    if (typeof action !== 'string' || typeof handler !== 'function') {
      throw new Error('Invalid action or handler');
    }

    this.handlers.set(action, {
      handler,
      options: {
        requiresAuth: false,
        rateLimit: 100, // 每分钟最大请求数
        timeout: 30000, // 超时时间(毫秒)
        retries: 0, // 重试次数
        ...options
      }
    });

    console.log(`Message handler registered for action: ${action}`);
  }

  /**
   * 添加中间件
   * @param {Function} middleware - 中间件函数
   */
  use(middleware) {
    if (typeof middleware !== 'function') {
      throw new Error('Middleware must be a function');
    }

    this.middlewares.push(middleware);
  }

  /**
   * 路由消息到对应处理器
   * @param {Object} message - 消息对象
   * @param {Object} sender - 发送者信息
   * @returns {Promise<Object>} 处理结果
   */
  async route(message, sender) {
    const startTime = Date.now();
    let context = {
      message,
      sender,
      startTime,
      messageId: this.generateMessageId(),
      metadata: {}
    };

    try {
      this.stats.totalMessages++;

      // 执行中间件链
      for (const middleware of this.middlewares) {
        await middleware(context);
      }

      // 查找处理器
      const handlerInfo = this.handlers.get(message.action);
      if (!handlerInfo) {
        throw new Error(`No handler registered for action: ${message.action}`);
      }

      const { handler, options } = handlerInfo;

      // 设置超时
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Message processing timeout')), options.timeout);
      });

      // 执行处理器
      const result = await Promise.race([
        handler(message, sender, context),
        timeoutPromise
      ]);

      const processingTime = Date.now() - startTime;
      this.updateStats(processingTime, true);

      return {
        success: true,
        data: result,
        messageId: context.messageId,
        processingTime,
        metadata: context.metadata
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      this.updateStats(processingTime, false);

      console.error(`Message routing error for action ${message.action}:`, error);

      return {
        success: false,
        error: error.message || 'Internal processing error',
        messageId: context.messageId,
        processingTime,
        metadata: context.metadata
      };
    }
  }

  /**
   * 日志中间件
   */
  async loggingMiddleware(context) {
    const { message, sender } = context;
    console.log(`[${context.messageId}] Routing message:`, {
      action: message.action,
      sender: sender.tab?.url || 'extension',
      timestamp: new Date().toISOString()
    });
  }

  /**
   * 验证中间件
   */
  async validationMiddleware(context) {
    const { message } = context;

    if (!message || typeof message !== 'object') {
      throw new Error('Invalid message format');
    }

    if (!message.action || typeof message.action !== 'string') {
      throw new Error('Message action is required');
    }

    // 添加消息验证通过标记
    context.metadata.validated = true;
  }

  /**
   * 速率限制中间件
   */
  async rateLimitingMiddleware(context) {
    const { message, sender } = context;
    const handlerInfo = this.handlers.get(message.action);

    if (handlerInfo && handlerInfo.options.rateLimit) {
      const key = `${sender.id || 'unknown'}_${message.action}`;
      const now = Date.now();
      const windowMs = 60000; // 1分钟窗口

      if (!this.rateLimitCache) {
        this.rateLimitCache = new Map();
      }

      const requestData = this.rateLimitCache.get(key);
      
      if (requestData) {
        // 清理过期的请求记录
        requestData.requests = requestData.requests.filter(
          timestamp => now - timestamp < windowMs
        );

        if (requestData.requests.length >= handlerInfo.options.rateLimit) {
          throw new Error('Rate limit exceeded');
        }

        requestData.requests.push(now);
      } else {
        this.rateLimitCache.set(key, {
          requests: [now]
        });
      }
    }

    context.metadata.rateLimited = false;
  }

  /**
   * 生成消息ID
   */
  generateMessageId() {
    return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 更新统计信息
   */
  updateStats(processingTime, success) {
    if (success) {
      this.stats.successfulMessages++;
    } else {
      this.stats.failedMessages++;
    }

    // 更新平均处理时间
    const totalProcessingTime = this.stats.averageProcessingTime * (this.stats.totalMessages - 1) + processingTime;
    this.stats.averageProcessingTime = totalProcessingTime / this.stats.totalMessages;
  }

  /**
   * 获取统计信息
   */
  getStats() {
    return {
      ...this.stats,
      successRate: this.stats.totalMessages > 0 
        ? (this.stats.successfulMessages / this.stats.totalMessages * 100).toFixed(2)
        : 0,
      failureRate: this.stats.totalMessages > 0
        ? (this.stats.failedMessages / this.stats.totalMessages * 100).toFixed(2)
        : 0
    };
  }

  /**
   * 重置统计信息
   */
  resetStats() {
    this.stats = {
      totalMessages: 0,
      successfulMessages: 0,
      failedMessages: 0,
      averageProcessingTime: 0
    };
  }

  /**
   * 获取已注册的处理器列表
   */
  getRegisteredHandlers() {
    return Array.from(this.handlers.keys());
  }

  /**
   * 注销处理器
   */
  unregister(action) {
    return this.handlers.delete(action);
  }

  /**
   * 清理资源
   */
  cleanup() {
    this.handlers.clear();
    this.middlewares.length = 0;
    this.resetStats();
    
    if (this.rateLimitCache) {
      this.rateLimitCache.clear();
    }

    this.isInitialized = false;
    console.log('Message router cleaned up');
  }
}

/**
 * 消息验证器
 */
class MessageValidator {
  /**
   * 验证消息格式
   */
  static validateMessage(message) {
    const errors = [];

    if (!message || typeof message !== 'object') {
      errors.push('Message must be an object');
      return errors;
    }

    if (!message.action || typeof message.action !== 'string') {
      errors.push('Message action is required and must be a string');
    }

    // 特定动作的验证规则
    switch (message.action) {
      case 'translate':
        if (!message.text || typeof message.text !== 'string') {
          errors.push('Translation requires text parameter');
        }
        if (message.text && message.text.length > 5000) {
          errors.push('Text too long for translation');
        }
        break;

      case 'saveSettings':
        if (!message.settings || typeof message.settings !== 'object') {
          errors.push('Settings parameter is required');
        }
        break;

      case 'getCache':
        if (!message.cacheKey || typeof message.cacheKey !== 'string') {
          errors.push('Cache key is required');
        }
        break;

      case 'batchRequest':
        if (!Array.isArray(message.requests)) {
          errors.push('Batch requests must be an array');
        }
        if (message.requests && message.requests.length > 10) {
          errors.push('Too many requests in batch (max 10)');
        }
        break;
    }

    return errors;
  }

  /**
   * 验证发送者
   */
  static validateSender(sender) {
    const errors = [];

    if (!sender) {
      errors.push('Sender information is required');
      return errors;
    }

    // 检查发送者类型
    if (!sender.id && !sender.tab) {
      errors.push('Invalid sender: missing identification');
    }

    return errors;
  }
}

// 导出模块
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MessageRouter, MessageValidator };
}

// Chrome扩展环境下的全局导出
if (typeof globalThis !== 'undefined') {
  globalThis.MessageRouter = MessageRouter;
  globalThis.MessageValidator = MessageValidator;
}