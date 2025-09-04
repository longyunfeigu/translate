// Web Translation Plugin - Error Handler
// 统一错误处理和用户友好消息

/**
 * 错误处理器类
 * 提供统一的错误处理、分类和用户友好消息生成
 */
class ErrorHandler {
  constructor(options = {}) {
    this.options = {
      // 是否启用详细错误日志
      enableDetailedLogging: false,
      // 错误日志存储键
      errorLogKey: 'error_logs',
      // 最大错误日志数量
      maxErrorLogs: 100,
      // 是否自动上报错误
      autoReport: false,
      ...options
    };

    // 错误分类映射
    this.errorCategories = {
      API_ERROR: 'api',
      NETWORK_ERROR: 'network',
      CONFIG_ERROR: 'config',
      VALIDATION_ERROR: 'validation',
      STORAGE_ERROR: 'storage',
      TRANSLATION_ERROR: 'translation',
      UI_ERROR: 'ui',
      UNKNOWN_ERROR: 'unknown'
    };

    // 错误严重程度
    this.errorSeverity = {
      CRITICAL: 'critical',
      HIGH: 'high',
      MEDIUM: 'medium',
      LOW: 'low',
      INFO: 'info'
    };

    // 错误统计
    this.stats = {
      totalErrors: 0,
      errorsByCategory: {},
      errorsBySeverity: {},
      lastError: null,
      startTime: Date.now()
    };

    // 错误监听器
    this.errorListeners = new Set();
  }

  /**
   * 处理错误
   */
  async handleError(error, context = {}) {
    try {
      const errorInfo = this.analyzeError(error, context);
      
      // 更新统计信息
      this.updateStats(errorInfo);
      
      // 记录错误日志
      await this.logError(errorInfo);
      
      // 通知错误监听器
      this.notifyListeners(errorInfo);
      
      // 返回用户友好的错误信息
      return this.createUserFriendlyError(errorInfo);
      
    } catch (handlingError) {
      console.error('错误处理过程中出现异常:', handlingError);
      return this.createFallbackError(error);
    }
  }

  /**
   * 分析错误
   */
  analyzeError(error, context = {}) {
    const errorInfo = {
      id: this.generateErrorId(),
      timestamp: Date.now(),
      message: error.message || '未知错误',
      stack: error.stack,
      name: error.name || 'Error',
      context: { ...context },
      category: this.categorizeError(error),
      severity: this.assessSeverity(error, context),
      originalError: error,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      url: typeof location !== 'undefined' ? location.href : null
    };

    // 特殊错误类型的额外信息
    if (error.status) {
      errorInfo.httpStatus = error.status;
    }
    
    if (error.code) {
      errorInfo.errorCode = error.code;
    }
    
    if (error.type) {
      errorInfo.errorType = error.type;
    }

    return errorInfo;
  }

  /**
   * 错误分类
   */
  categorizeError(error) {
    const errorName = error.name || '';
    const errorMessage = (error.message || '').toLowerCase();
    
    // API相关错误
    if (errorName === 'APIError' || 
        error.status || 
        errorMessage.includes('api') ||
        errorMessage.includes('fetch')) {
      return this.errorCategories.API_ERROR;
    }
    
    // 网络错误
    if (errorName === 'NetworkError' ||
        errorName === 'TimeoutError' ||
        errorMessage.includes('network') ||
        errorMessage.includes('timeout') ||
        errorMessage.includes('connection')) {
      return this.errorCategories.NETWORK_ERROR;
    }
    
    // 配置错误
    if (errorMessage.includes('config') ||
        errorMessage.includes('setting') ||
        errorMessage.includes('api key') ||
        errorMessage.includes('密钥')) {
      return this.errorCategories.CONFIG_ERROR;
    }
    
    // 验证错误
    if (errorMessage.includes('validation') ||
        errorMessage.includes('invalid') ||
        errorMessage.includes('验证') ||
        errorMessage.includes('格式')) {
      return this.errorCategories.VALIDATION_ERROR;
    }
    
    // 存储错误
    if (errorName === 'StorageError' ||
        errorMessage.includes('storage') ||
        errorMessage.includes('存储')) {
      return this.errorCategories.STORAGE_ERROR;
    }
    
    // 翻译错误
    if (errorMessage.includes('translation') ||
        errorMessage.includes('translate') ||
        errorMessage.includes('翻译')) {
      return this.errorCategories.TRANSLATION_ERROR;
    }
    
    // UI错误
    if (errorMessage.includes('element') ||
        errorMessage.includes('dom') ||
        errorMessage.includes('ui') ||
        errorMessage.includes('界面')) {
      return this.errorCategories.UI_ERROR;
    }
    
    return this.errorCategories.UNKNOWN_ERROR;
  }

  /**
   * 评估错误严重程度
   */
  assessSeverity(error, context = {}) {
    // 根据HTTP状态码判断
    if (error.status) {
      if (error.status >= 500) return this.errorSeverity.CRITICAL;
      if (error.status === 429) return this.errorSeverity.HIGH;
      if (error.status >= 400) return this.errorSeverity.MEDIUM;
    }
    
    // 根据错误类型判断
    const errorName = error.name || '';
    const errorMessage = (error.message || '').toLowerCase();
    
    // 关键错误
    if (errorMessage.includes('api key') ||
        errorMessage.includes('authentication') ||
        errorMessage.includes('authorization') ||
        errorMessage.includes('密钥')) {
      return this.errorSeverity.CRITICAL;
    }
    
    // 高优先级错误
    if (errorName === 'NetworkError' ||
        errorName === 'TimeoutError' ||
        errorMessage.includes('quota') ||
        errorMessage.includes('limit')) {
      return this.errorSeverity.HIGH;
    }
    
    // 中等优先级错误
    if (errorMessage.includes('validation') ||
        errorMessage.includes('format') ||
        errorMessage.includes('config')) {
      return this.errorSeverity.MEDIUM;
    }
    
    // 根据上下文判断
    if (context.isCriticalOperation) {
      return this.errorSeverity.HIGH;
    }
    
    if (context.isUserInitiated) {
      return this.errorSeverity.MEDIUM;
    }
    
    return this.errorSeverity.LOW;
  }

  /**
   * 创建用户友好的错误信息
   */
  createUserFriendlyError(errorInfo) {
    const userMessages = this.getUserFriendlyMessages(errorInfo);
    
    return {
      id: errorInfo.id,
      category: errorInfo.category,
      severity: errorInfo.severity,
      title: userMessages.title,
      message: userMessages.message,
      suggestion: userMessages.suggestion,
      actions: userMessages.actions,
      timestamp: errorInfo.timestamp,
      canRetry: this.canRetry(errorInfo),
      shouldReport: this.shouldReport(errorInfo)
    };
  }

  /**
   * 获取用户友好消息
   */
  getUserFriendlyMessages(errorInfo) {
    const category = errorInfo.category;
    const severity = errorInfo.severity;
    const httpStatus = errorInfo.httpStatus;
    
    // API错误消息
    if (category === this.errorCategories.API_ERROR) {
      if (httpStatus === 401) {
        return {
          title: 'API密钥验证失败',
          message: '您的OpenAI API密钥无效或已过期，请检查并重新设置。',
          suggestion: '请在设置页面更新您的API密钥',
          actions: ['openSettings', 'retry']
        };
      }
      
      if (httpStatus === 429) {
        return {
          title: 'API调用频率过高',
          message: '您的API调用过于频繁，请稍后再试。',
          suggestion: '请等待一段时间后重新尝试翻译',
          actions: ['retry', 'waitAndRetry']
        };
      }
      
      if (httpStatus >= 500) {
        return {
          title: 'OpenAI服务异常',
          message: 'OpenAI服务暂时不可用，请稍后重试。',
          suggestion: '这通常是临时性问题，请稍后再试',
          actions: ['retry', 'checkStatus']
        };
      }
      
      return {
        title: 'API调用失败',
        message: '翻译服务调用失败，请检查网络连接和设置。',
        suggestion: '请检查网络连接和API设置',
        actions: ['checkConnection', 'openSettings', 'retry']
      };
    }
    
    // 网络错误消息
    if (category === this.errorCategories.NETWORK_ERROR) {
      return {
        title: '网络连接错误',
        message: '无法连接到翻译服务，请检查您的网络连接。',
        suggestion: '请检查网络连接后重试',
        actions: ['checkConnection', 'retry']
      };
    }
    
    // 配置错误消息
    if (category === this.errorCategories.CONFIG_ERROR) {
      return {
        title: '配置错误',
        message: '翻译设置有误，请检查您的配置。',
        suggestion: '请检查API密钥和其他设置',
        actions: ['openSettings', 'resetConfig']
      };
    }
    
    // 验证错误消息
    if (category === this.errorCategories.VALIDATION_ERROR) {
      return {
        title: '输入验证失败',
        message: '输入的内容格式不正确或超出限制。',
        suggestion: '请检查输入内容的格式和长度',
        actions: ['checkInput', 'retry']
      };
    }
    
    // 存储错误消息
    if (category === this.errorCategories.STORAGE_ERROR) {
      return {
        title: '存储访问失败',
        message: '无法访问本地存储，某些功能可能受限。',
        suggestion: '请检查浏览器权限设置',
        actions: ['checkPermissions', 'clearStorage']
      };
    }
    
    // 翻译错误消息
    if (category === this.errorCategories.TRANSLATION_ERROR) {
      return {
        title: '翻译失败',
        message: '翻译过程中出现错误，请稍后重试。',
        suggestion: '请检查文本内容或稍后重试',
        actions: ['retry', 'checkInput']
      };
    }
    
    // 默认错误消息
    return {
      title: '操作失败',
      message: '遇到了未知错误，请稍后重试。',
      suggestion: '如果问题持续出现，请联系技术支持',
      actions: ['retry', 'reportError']
    };
  }

  /**
   * 判断是否可以重试
   */
  canRetry(errorInfo) {
    const category = errorInfo.category;
    const httpStatus = errorInfo.httpStatus;
    
    // 不可重试的情况
    if (httpStatus === 401 || httpStatus === 403) return false;
    if (category === this.errorCategories.VALIDATION_ERROR) return false;
    if (category === this.errorCategories.CONFIG_ERROR) return false;
    
    return true;
  }

  /**
   * 判断是否应该上报错误
   */
  shouldReport(errorInfo) {
    const severity = errorInfo.severity;
    const category = errorInfo.category;
    
    // 自动上报严重错误
    if (severity === this.errorSeverity.CRITICAL) return true;
    if (severity === this.errorSeverity.HIGH) return true;
    
    // 不上报配置和验证错误
    if (category === this.errorCategories.CONFIG_ERROR) return false;
    if (category === this.errorCategories.VALIDATION_ERROR) return false;
    
    return this.options.autoReport;
  }

  /**
   * 创建回退错误信息
   */
  createFallbackError(originalError) {
    return {
      id: this.generateErrorId(),
      category: this.errorCategories.UNKNOWN_ERROR,
      severity: this.errorSeverity.MEDIUM,
      title: '系统错误',
      message: '遇到了未知错误，请稍后重试。',
      suggestion: '如果问题持续出现，请重新加载页面',
      actions: ['retry', 'reload'],
      timestamp: Date.now(),
      canRetry: true,
      shouldReport: true
    };
  }

  /**
   * 记录错误日志
   */
  async logError(errorInfo) {
    try {
      if (!this.options.enableDetailedLogging) {
        // 简单控制台日志
        console.error(`[${errorInfo.category}] ${errorInfo.message}`, errorInfo);
        return;
      }

      // 详细日志记录
      const logEntry = {
        id: errorInfo.id,
        timestamp: errorInfo.timestamp,
        category: errorInfo.category,
        severity: errorInfo.severity,
        message: errorInfo.message,
        context: errorInfo.context,
        stack: errorInfo.stack,
        userAgent: errorInfo.userAgent,
        url: errorInfo.url
      };

      // 获取现有日志
      const existingLogs = await this.getErrorLogs();
      
      // 添加新日志
      existingLogs.unshift(logEntry);
      
      // 限制日志数量
      const trimmedLogs = existingLogs.slice(0, this.options.maxErrorLogs);
      
      // 保存日志（需要存储服务支持）
      if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.local.set({ [this.options.errorLogKey]: trimmedLogs });
      }
      
      console.error(`[${errorInfo.category}] ${errorInfo.message}`, logEntry);
      
    } catch (loggingError) {
      console.error('记录错误日志失败:', loggingError);
      console.error('原始错误:', errorInfo);
    }
  }

  /**
   * 获取错误日志
   */
  async getErrorLogs() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        return new Promise((resolve) => {
          chrome.storage.local.get(this.options.errorLogKey, (result) => {
            resolve(result[this.options.errorLogKey] || []);
          });
        });
      }
      return [];
    } catch (error) {
      console.warn('获取错误日志失败:', error);
      return [];
    }
  }

  /**
   * 清空错误日志
   */
  async clearErrorLogs() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.local.remove(this.options.errorLogKey);
      }
      return { success: true };
    } catch (error) {
      console.error('清空错误日志失败:', error);
      throw error;
    }
  }

  /**
   * 生成错误ID
   */
  generateErrorId() {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return `err_${timestamp}_${random}`;
  }

  /**
   * 更新统计信息
   */
  updateStats(errorInfo) {
    this.stats.totalErrors++;
    this.stats.lastError = errorInfo;
    
    // 按类别统计
    const category = errorInfo.category;
    this.stats.errorsByCategory[category] = (this.stats.errorsByCategory[category] || 0) + 1;
    
    // 按严重程度统计
    const severity = errorInfo.severity;
    this.stats.errorsBySeverity[severity] = (this.stats.errorsBySeverity[severity] || 0) + 1;
  }

  /**
   * 获取错误统计信息
   */
  getStats() {
    return {
      ...this.stats,
      uptime: Date.now() - this.stats.startTime,
      errorRate: this.stats.totalErrors / ((Date.now() - this.stats.startTime) / 1000 / 60), // 每分钟错误数
      topErrorCategory: this.getTopErrorCategory(),
      recentErrors: this.getRecentErrorSummary()
    };
  }

  /**
   * 获取最多错误的类别
   */
  getTopErrorCategory() {
    let maxCount = 0;
    let topCategory = null;
    
    Object.entries(this.stats.errorsByCategory).forEach(([category, count]) => {
      if (count > maxCount) {
        maxCount = count;
        topCategory = category;
      }
    });
    
    return { category: topCategory, count: maxCount };
  }

  /**
   * 获取最近错误摘要
   */
  getRecentErrorSummary() {
    const recentThreshold = Date.now() - (24 * 60 * 60 * 1000); // 24小时内
    // 这里需要实际的错误日志数据来统计，简化处理
    return {
      count: this.stats.lastError && this.stats.lastError.timestamp > recentThreshold ? 1 : 0,
      lastErrorTime: this.stats.lastError?.timestamp
    };
  }

  /**
   * 重置统计信息
   */
  resetStats() {
    this.stats = {
      totalErrors: 0,
      errorsByCategory: {},
      errorsBySeverity: {},
      lastError: null,
      startTime: Date.now()
    };
  }

  /**
   * 添加错误监听器
   */
  onError(callback) {
    if (typeof callback === 'function') {
      this.errorListeners.add(callback);
      return () => this.errorListeners.delete(callback);
    }
    throw new Error('错误监听器必须是一个函数');
  }

  /**
   * 通知错误监听器
   */
  notifyListeners(errorInfo) {
    this.errorListeners.forEach(callback => {
      try {
        callback(errorInfo);
      } catch (error) {
        console.error('错误监听器执行失败:', error);
      }
    });
  }

  /**
   * 全局错误处理器
   */
  static setupGlobalErrorHandler(errorHandler) {
    // 捕获未处理的Promise拒绝
    if (typeof window !== 'undefined') {
      window.addEventListener('unhandledrejection', (event) => {
        errorHandler.handleError(event.reason, { 
          type: 'unhandledrejection',
          promise: event.promise 
        });
      });

      // 捕获未处理的错误
      window.addEventListener('error', (event) => {
        errorHandler.handleError(event.error || new Error(event.message), {
          type: 'javascript_error',
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno
        });
      });
    }
  }
}

// 导出类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ErrorHandler;
} else if (typeof globalThis !== 'undefined') {
  globalThis.ErrorHandler = ErrorHandler;
}