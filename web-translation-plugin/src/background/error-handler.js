// Web Translation Plugin - Error Handler
// 错误处理和重试机制系统

/**
 * 错误类型定义
 */
const ErrorTypes = {
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  RATE_LIMIT_ERROR: 'RATE_LIMIT_ERROR',
  SERVER_ERROR: 'SERVER_ERROR',
  CLIENT_ERROR: 'CLIENT_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR'
};

/**
 * 自定义错误类
 */
class ExtensionError extends Error {
  constructor(message, type = ErrorTypes.UNKNOWN_ERROR, details = {}) {
    super(message);
    this.name = 'ExtensionError';
    this.type = type;
    this.details = details;
    this.timestamp = Date.now();
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      type: this.type,
      details: this.details,
      timestamp: this.timestamp,
      stack: this.stack
    };
  }
}

/**
 * 重试策略配置
 */
const RetryStrategies = {
  EXPONENTIAL_BACKOFF: 'EXPONENTIAL_BACKOFF',
  LINEAR_BACKOFF: 'LINEAR_BACKOFF',
  FIXED_INTERVAL: 'FIXED_INTERVAL',
  IMMEDIATE: 'IMMEDIATE'
};

/**
 * 错误处理器类
 */
class ErrorHandler {
  constructor() {
    this.errorLog = [];
    this.maxErrorLogSize = 1000;
    this.errorStats = {
      total: 0,
      byType: {},
      recentErrors: []
    };
  }

  /**
   * 记录错误
   * @param {Error|ExtensionError} error - 错误对象
   * @param {Object} context - 上下文信息
   */
  logError(error, context = {}) {
    const errorEntry = {
      error: error instanceof ExtensionError ? error.toJSON() : {
        name: error.name,
        message: error.message,
        stack: error.stack,
        type: this.classifyError(error)
      },
      context,
      timestamp: Date.now(),
      id: this.generateErrorId()
    };

    // 添加到错误日志
    this.errorLog.push(errorEntry);
    
    // 限制日志大小
    if (this.errorLog.length > this.maxErrorLogSize) {
      this.errorLog = this.errorLog.slice(-this.maxErrorLogSize);
    }

    // 更新统计
    this.updateErrorStats(errorEntry);

    // 输出到控制台
    console.error(`[${errorEntry.id}] Error occurred:`, errorEntry);

    return errorEntry.id;
  }

  /**
   * 分类错误类型
   * @param {Error} error - 错误对象
   * @returns {string} 错误类型
   */
  classifyError(error) {
    const message = error.message?.toLowerCase() || '';
    const name = error.name?.toLowerCase() || '';

    if (message.includes('network') || message.includes('fetch')) {
      return ErrorTypes.NETWORK_ERROR;
    }
    
    if (message.includes('timeout') || name.includes('timeout')) {
      return ErrorTypes.TIMEOUT_ERROR;
    }

    if (message.includes('validation') || message.includes('invalid')) {
      return ErrorTypes.VALIDATION_ERROR;
    }

    if (message.includes('auth') || message.includes('unauthorized')) {
      return ErrorTypes.AUTHENTICATION_ERROR;
    }

    if (message.includes('rate limit') || message.includes('too many')) {
      return ErrorTypes.RATE_LIMIT_ERROR;
    }

    if (message.includes('server') && message.includes('5')) {
      return ErrorTypes.SERVER_ERROR;
    }

    if (message.includes('client') || message.includes('4')) {
      return ErrorTypes.CLIENT_ERROR;
    }

    return ErrorTypes.UNKNOWN_ERROR;
  }

  /**
   * 更新错误统计
   * @param {Object} errorEntry - 错误条目
   */
  updateErrorStats(errorEntry) {
    this.errorStats.total++;
    
    const errorType = errorEntry.error.type;
    if (!this.errorStats.byType[errorType]) {
      this.errorStats.byType[errorType] = 0;
    }
    this.errorStats.byType[errorType]++;

    // 保留最近的100个错误
    this.errorStats.recentErrors.push({
      id: errorEntry.id,
      type: errorType,
      message: errorEntry.error.message,
      timestamp: errorEntry.timestamp
    });

    if (this.errorStats.recentErrors.length > 100) {
      this.errorStats.recentErrors = this.errorStats.recentErrors.slice(-100);
    }
  }

  /**
   * 生成错误ID
   * @returns {string} 错误ID
   */
  generateErrorId() {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  /**
   * 获取错误统计
   * @returns {Object} 错误统计信息
   */
  getErrorStats() {
    return {
      ...this.errorStats,
      errorRate: this.calculateErrorRate(),
      lastHourErrors: this.getRecentErrorCount(3600000), // 1小时
      lastDayErrors: this.getRecentErrorCount(86400000)   // 24小时
    };
  }

  /**
   * 计算错误率
   * @returns {number} 错误率百分比
   */
  calculateErrorRate() {
    const oneHourAgo = Date.now() - 3600000;
    const recentErrors = this.errorLog.filter(entry => entry.timestamp > oneHourAgo);
    
    // 这里需要与总请求数比较，暂时返回每小时错误数
    return recentErrors.length;
  }

  /**
   * 获取指定时间范围内的错误数量
   * @param {number} timeRange - 时间范围（毫秒）
   * @returns {number} 错误数量
   */
  getRecentErrorCount(timeRange) {
    const cutoff = Date.now() - timeRange;
    return this.errorLog.filter(entry => entry.timestamp > cutoff).length;
  }

  /**
   * 清理旧错误日志
   * @param {number} maxAge - 最大保留时间（毫秒）
   */
  cleanup(maxAge = 86400000 * 7) { // 默认7天
    const cutoff = Date.now() - maxAge;
    this.errorLog = this.errorLog.filter(entry => entry.timestamp > cutoff);
  }
}

/**
 * 重试处理器类
 */
class RetryHandler {
  constructor() {
    this.retryAttempts = new Map();
  }

  /**
   * 执行带重试的异步操作
   * @param {Function} operation - 要执行的操作
   * @param {Object} options - 重试选项
   * @returns {Promise} 操作结果
   */
  async executeWithRetry(operation, options = {}) {
    const config = {
      maxRetries: 3,
      strategy: RetryStrategies.EXPONENTIAL_BACKOFF,
      baseDelay: 1000,
      maxDelay: 30000,
      timeout: 30000,
      retryCondition: this.defaultRetryCondition,
      onRetry: null,
      ...options
    };

    const operationId = this.generateOperationId();
    let lastError = null;

    for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
      try {
        // 设置超时
        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(() => reject(new ExtensionError('Operation timeout', ErrorTypes.TIMEOUT_ERROR)), config.timeout);
        });

        // 执行操作
        const result = await Promise.race([operation(attempt), timeoutPromise]);
        
        // 成功，清理重试记录
        this.retryAttempts.delete(operationId);
        return result;

      } catch (error) {
        lastError = error;
        
        // 记录重试尝试
        if (!this.retryAttempts.has(operationId)) {
          this.retryAttempts.set(operationId, []);
        }
        this.retryAttempts.get(operationId).push({
          attempt,
          error: error.message,
          timestamp: Date.now()
        });

        // 检查是否应该重试
        if (attempt >= config.maxRetries || !config.retryCondition(error, attempt)) {
          break;
        }

        // 计算延迟时间
        const delay = this.calculateDelay(config.strategy, attempt, config.baseDelay, config.maxDelay);
        
        // 调用重试回调
        if (config.onRetry) {
          await config.onRetry(error, attempt, delay);
        }

        console.warn(`Retry attempt ${attempt + 1}/${config.maxRetries} after ${delay}ms:`, error.message);

        // 等待后重试
        await this.delay(delay);
      }
    }

    // 所有重试都失败，抛出最后一个错误
    this.retryAttempts.delete(operationId);
    throw lastError;
  }

  /**
   * 默认重试条件
   * @param {Error} error - 错误对象
   * @param {number} attempt - 尝试次数
   * @returns {boolean} 是否应该重试
   */
  defaultRetryCondition(error, attempt) {
    // 以下错误不重试
    const nonRetryableErrors = [
      ErrorTypes.VALIDATION_ERROR,
      ErrorTypes.AUTHENTICATION_ERROR
    ];

    const errorType = error.type || ErrorTypes.UNKNOWN_ERROR;
    return !nonRetryableErrors.includes(errorType);
  }

  /**
   * 计算延迟时间
   * @param {string} strategy - 重试策略
   * @param {number} attempt - 尝试次数
   * @param {number} baseDelay - 基础延迟
   * @param {number} maxDelay - 最大延迟
   * @returns {number} 延迟时间（毫秒）
   */
  calculateDelay(strategy, attempt, baseDelay, maxDelay) {
    let delay;

    switch (strategy) {
      case RetryStrategies.EXPONENTIAL_BACKOFF:
        delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
        break;
      
      case RetryStrategies.LINEAR_BACKOFF:
        delay = Math.min(baseDelay * (attempt + 1), maxDelay);
        break;
      
      case RetryStrategies.FIXED_INTERVAL:
        delay = baseDelay;
        break;
      
      case RetryStrategies.IMMEDIATE:
        delay = 0;
        break;
      
      default:
        delay = baseDelay;
    }

    // 添加随机抖动（±10%）
    const jitter = delay * 0.1 * (Math.random() - 0.5) * 2;
    return Math.max(0, Math.round(delay + jitter));
  }

  /**
   * 延迟函数
   * @param {number} ms - 延迟毫秒数
   * @returns {Promise} Promise对象
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 生成操作ID
   * @returns {string} 操作ID
   */
  generateOperationId() {
    return `op_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  /**
   * 获取重试统计
   * @returns {Object} 重试统计
   */
  getRetryStats() {
    const activeRetries = this.retryAttempts.size;
    const totalAttempts = Array.from(this.retryAttempts.values())
      .reduce((total, attempts) => total + attempts.length, 0);

    return {
      activeRetries,
      totalAttempts,
      averageAttemptsPerOperation: activeRetries > 0 ? totalAttempts / activeRetries : 0
    };
  }
}

/**
 * 错误恢复策略
 */
class ErrorRecoveryManager {
  constructor(errorHandler, retryHandler) {
    this.errorHandler = errorHandler;
    this.retryHandler = retryHandler;
    this.recoveryStrategies = new Map();
  }

  /**
   * 注册恢复策略
   * @param {string} errorType - 错误类型
   * @param {Function} strategy - 恢复策略函数
   */
  registerRecoveryStrategy(errorType, strategy) {
    this.recoveryStrategies.set(errorType, strategy);
  }

  /**
   * 尝试错误恢复
   * @param {Error} error - 错误对象
   * @param {Object} context - 上下文信息
   * @returns {Promise<boolean>} 是否成功恢复
   */
  async attemptRecovery(error, context = {}) {
    const errorType = error.type || this.errorHandler.classifyError(error);
    const strategy = this.recoveryStrategies.get(errorType);

    if (!strategy) {
      console.warn(`No recovery strategy found for error type: ${errorType}`);
      return false;
    }

    try {
      const result = await strategy(error, context);
      console.log(`Recovery successful for error type: ${errorType}`);
      return result;
    } catch (recoveryError) {
      console.error(`Recovery failed for error type: ${errorType}:`, recoveryError);
      this.errorHandler.logError(recoveryError, { 
        originalError: error.message,
        recoveryAttempt: true 
      });
      return false;
    }
  }
}

// 导出模块
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ErrorTypes,
    ExtensionError,
    RetryStrategies,
    ErrorHandler,
    RetryHandler,
    ErrorRecoveryManager
  };
}

// Chrome扩展环境下的全局导出
if (typeof globalThis !== 'undefined') {
  globalThis.ErrorTypes = ErrorTypes;
  globalThis.ExtensionError = ExtensionError;
  globalThis.RetryStrategies = RetryStrategies;
  globalThis.ErrorHandler = ErrorHandler;
  globalThis.RetryHandler = RetryHandler;
  globalThis.ErrorRecoveryManager = ErrorRecoveryManager;
}