// Web Translation Plugin - Message Types
// 消息类型定义和常量

/**
 * 消息动作类型常量
 */
const MessageActions = {
  // 核心翻译功能
  TRANSLATE_TEXT: 'translateText',
  GET_TRANSLATION_HISTORY: 'getTranslationHistory',
  CLEAR_TRANSLATION_HISTORY: 'clearTranslationHistory',
  
  // 配置管理
  GET_CONFIG: 'getConfig',
  SET_CONFIG: 'setConfig',
  RESET_CONFIG: 'resetConfig',
  VALIDATE_CONFIG: 'validateConfig',
  GET_CONFIG_STATS: 'getConfigStats',
  EXPORT_CONFIG: 'exportConfig',
  IMPORT_CONFIG: 'importConfig',
  
  // 设置管理（向后兼容）
  GET_SETTINGS: 'getSettings',
  SAVE_SETTINGS: 'saveSettings',
  
  // API相关
  TEST_API_KEY: 'testApiKey',
  TEST_API_CONNECTION: 'testApiConnection',
  
  // 缓存管理
  GET_CACHE: 'getCache',
  SET_CACHE: 'setCache',
  CLEAR_CACHE: 'clearCache',
  GET_CACHE_STATS: 'getCacheStats',
  
  // 存储管理
  GET_STORAGE_USAGE: 'getStorageUsage',
  GET_STORAGE_STATS: 'getStorageStats',
  CLEANUP_STORAGE: 'cleanupStorage',
  
  // 内容脚本通信
  GET_SELECTED_TEXT: 'getSelectedText',
  CONTENT_SCRIPT_READY: 'contentScriptReady',
  SHOW_NOTIFICATION: 'showNotification',
  HIDE_NOTIFICATION: 'hideNotification',
  
  // 侧边栏通信
  OPEN_SIDEBAR: 'openSidebar',
  CLOSE_SIDEBAR: 'closeSidebar',
  UPDATE_SIDEBAR: 'updateSidebar',
  SIDEBAR_READY: 'sidebarReady',
  
  // 系统相关
  PING: 'ping',
  GET_STATUS: 'getStatus',
  GET_STATS: 'getStats',
  GET_ERROR_STATS: 'getErrorStats',
  CLEAR_ERRORS: 'clearErrors',
  
  // 批处理
  BATCH_REQUEST: 'batchRequest',
  BATCH_TRANSLATE: 'batchTranslate',
  
  // 语言检测
  DETECT_LANGUAGE: 'detectLanguage',
  GET_SUPPORTED_LANGUAGES: 'getSupportedLanguages'
};

/**
 * 消息来源类型
 */
const MessageSources = {
  BACKGROUND: 'background',
  CONTENT_SCRIPT: 'content_script',
  POPUP: 'popup',
  OPTIONS: 'options',
  SIDEBAR: 'sidebar',
  CONTEXT_MENU: 'context_menu',
  EXTERNAL: 'external'
};

/**
 * 消息优先级
 */
const MessagePriority = {
  LOW: 0,
  NORMAL: 1,
  HIGH: 2,
  CRITICAL: 3
};

/**
 * 错误类型
 */
const ErrorTypes = {
  VALIDATION_ERROR: 'validation_error',
  NETWORK_ERROR: 'network_error',
  API_ERROR: 'api_error',
  TIMEOUT_ERROR: 'timeout_error',
  AUTHENTICATION_ERROR: 'authentication_error',
  RATE_LIMIT_ERROR: 'rate_limit_error',
  STORAGE_ERROR: 'storage_error',
  TRANSLATION_ERROR: 'translation_error',
  CONFIG_ERROR: 'config_error',
  UNKNOWN_ERROR: 'unknown_error'
};

/**
 * 消息状态
 */
const MessageStatus = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  TIMEOUT: 'timeout',
  CANCELLED: 'cancelled'
};

/**
 * 连接状态
 */
const ConnectionStatus = {
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  RECONNECTING: 'reconnecting',
  ERROR: 'error'
};

/**
 * 消息格式验证模式
 */
const ValidationSchemas = {
  // 基础消息格式
  BASE_MESSAGE: {
    action: { type: 'string', required: true },
    messageId: { type: 'string', required: false },
    timestamp: { type: 'number', required: false },
    source: { type: 'string', required: false },
    priority: { type: 'number', required: false, default: MessagePriority.NORMAL }
  },
  
  // 翻译消息格式
  TRANSLATE_MESSAGE: {
    text: { type: 'string', required: true, maxLength: 10000 },
    targetLang: { type: 'string', required: false, default: 'zh-CN' },
    sourceLang: { type: 'string', required: false, default: 'auto' },
    style: { type: 'string', required: false, default: 'standard' },
    useCache: { type: 'boolean', required: false, default: true }
  },
  
  // 配置消息格式
  CONFIG_MESSAGE: {
    config: { type: 'object', required: true },
    validate: { type: 'boolean', required: false, default: true },
    merge: { type: 'boolean', required: false, default: true }
  },
  
  // API测试消息格式
  API_TEST_MESSAGE: {
    apiKey: { type: 'string', required: false },
    apiModel: { type: 'string', required: false },
    timeout: { type: 'number', required: false, default: 30000 }
  },
  
  // 批处理消息格式
  BATCH_MESSAGE: {
    requests: { type: 'array', required: true, maxLength: 10 },
    parallel: { type: 'boolean', required: false, default: false },
    maxConcurrency: { type: 'number', required: false, default: 3 }
  }
};

/**
 * 响应格式模式
 */
const ResponseSchemas = {
  // 基础响应格式
  BASE_RESPONSE: {
    success: { type: 'boolean', required: true },
    messageId: { type: 'string', required: false },
    timestamp: { type: 'number', required: false },
    processingTime: { type: 'number', required: false }
  },
  
  // 成功响应格式
  SUCCESS_RESPONSE: {
    data: { type: 'any', required: false },
    metadata: { type: 'object', required: false }
  },
  
  // 错误响应格式
  ERROR_RESPONSE: {
    error: { type: 'string', required: true },
    errorType: { type: 'string', required: false },
    errorCode: { type: 'string', required: false },
    details: { type: 'object', required: false },
    recoverable: { type: 'boolean', required: false, default: false }
  }
};

/**
 * 消息路由配置
 */
const RouteConfig = {
  // 翻译相关路由
  [MessageActions.TRANSLATE_TEXT]: {
    handler: 'handleTranslate',
    timeout: 60000,
    rateLimit: 30,
    requiresAuth: false,
    validation: ['BASE_MESSAGE', 'TRANSLATE_MESSAGE'],
    priority: MessagePriority.HIGH
  },
  
  [MessageActions.GET_TRANSLATION_HISTORY]: {
    handler: 'handleGetTranslationHistory',
    timeout: 10000,
    rateLimit: 20,
    validation: ['BASE_MESSAGE']
  },
  
  // 配置相关路由
  [MessageActions.GET_CONFIG]: {
    handler: 'handleGetConfig',
    timeout: 5000,
    rateLimit: 100,
    validation: ['BASE_MESSAGE']
  },
  
  [MessageActions.SET_CONFIG]: {
    handler: 'handleSetConfig',
    timeout: 10000,
    rateLimit: 50,
    validation: ['BASE_MESSAGE', 'CONFIG_MESSAGE'],
    priority: MessagePriority.HIGH
  },
  
  // API相关路由
  [MessageActions.TEST_API_CONNECTION]: {
    handler: 'handleTestApiConnection',
    timeout: 30000,
    rateLimit: 10,
    validation: ['BASE_MESSAGE', 'API_TEST_MESSAGE']
  },
  
  // 系统相关路由
  [MessageActions.PING]: {
    handler: 'handlePing',
    timeout: 1000,
    rateLimit: 1000,
    validation: ['BASE_MESSAGE'],
    priority: MessagePriority.LOW
  },
  
  // 批处理路由
  [MessageActions.BATCH_REQUEST]: {
    handler: 'handleBatchRequest',
    timeout: 120000,
    rateLimit: 10,
    validation: ['BASE_MESSAGE', 'BATCH_MESSAGE'],
    priority: MessagePriority.NORMAL
  }
};

/**
 * 消息工厂类
 */
class MessageFactory {
  /**
   * 创建基础消息
   */
  static createMessage(action, payload = {}, options = {}) {
    const message = {
      action,
      messageId: options.messageId || this.generateMessageId(),
      timestamp: Date.now(),
      source: options.source || MessageSources.BACKGROUND,
      priority: options.priority || MessagePriority.NORMAL,
      ...payload
    };
    
    return message;
  }
  
  /**
   * 创建翻译消息
   */
  static createTranslateMessage(text, options = {}) {
    return this.createMessage(MessageActions.TRANSLATE_TEXT, {
      text,
      targetLang: options.targetLang || 'zh-CN',
      sourceLang: options.sourceLang || 'auto',
      style: options.style || 'standard',
      useCache: options.useCache !== false
    }, options);
  }
  
  /**
   * 创建配置消息
   */
  static createConfigMessage(config, options = {}) {
    return this.createMessage(MessageActions.SET_CONFIG, {
      config,
      validate: options.validate !== false,
      merge: options.merge !== false
    }, options);
  }
  
  /**
   * 创建批处理消息
   */
  static createBatchMessage(requests, options = {}) {
    return this.createMessage(MessageActions.BATCH_REQUEST, {
      requests,
      parallel: options.parallel || false,
      maxConcurrency: options.maxConcurrency || 3
    }, options);
  }
  
  /**
   * 创建响应消息
   */
  static createResponse(success, data = null, options = {}) {
    const response = {
      success,
      messageId: options.messageId,
      timestamp: Date.now(),
      processingTime: options.processingTime || 0
    };
    
    if (success) {
      if (data !== null) response.data = data;
      if (options.metadata) response.metadata = options.metadata;
    } else {
      response.error = options.error || 'Unknown error';
      if (options.errorType) response.errorType = options.errorType;
      if (options.errorCode) response.errorCode = options.errorCode;
      if (options.details) response.details = options.details;
      response.recoverable = options.recoverable || false;
    }
    
    return response;
  }
  
  /**
   * 创建错误响应
   */
  static createErrorResponse(error, options = {}) {
    return this.createResponse(false, null, {
      error: error.message || error,
      errorType: options.errorType || ErrorTypes.UNKNOWN_ERROR,
      errorCode: options.errorCode,
      details: options.details,
      recoverable: options.recoverable || false,
      messageId: options.messageId,
      processingTime: options.processingTime
    });
  }
  
  /**
   * 生成消息ID
   */
  static generateMessageId() {
    return `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
}

/**
 * 消息验证工具
 */
class MessageValidator {
  /**
   * 验证消息格式
   */
  static validate(message, schemaNames = ['BASE_MESSAGE']) {
    const errors = [];
    
    if (!message || typeof message !== 'object') {
      errors.push('消息必须是对象类型');
      return errors;
    }
    
    // 验证每个指定的模式
    for (const schemaName of schemaNames) {
      const schema = ValidationSchemas[schemaName];
      if (!schema) {
        errors.push(`未知的验证模式: ${schemaName}`);
        continue;
      }
      
      const schemaErrors = this.validateSchema(message, schema);
      errors.push(...schemaErrors);
    }
    
    return errors;
  }
  
  /**
   * 根据模式验证对象
   */
  static validateSchema(obj, schema) {
    const errors = [];
    
    for (const [key, rules] of Object.entries(schema)) {
      const value = obj[key];
      
      // 检查必需字段
      if (rules.required && (value === undefined || value === null)) {
        errors.push(`缺少必需字段: ${key}`);
        continue;
      }
      
      // 跳过未定义的可选字段
      if (value === undefined) {
        if (rules.default !== undefined) {
          obj[key] = rules.default;
        }
        continue;
      }
      
      // 类型验证
      if (rules.type && !this.validateType(value, rules.type)) {
        errors.push(`字段 ${key} 类型错误，期望 ${rules.type}，实际 ${typeof value}`);
        continue;
      }
      
      // 长度验证
      if (rules.maxLength && value.length > rules.maxLength) {
        errors.push(`字段 ${key} 长度超过限制 (${value.length}/${rules.maxLength})`);
      }
      
      if (rules.minLength && value.length < rules.minLength) {
        errors.push(`字段 ${key} 长度不足 (${value.length}/${rules.minLength})`);
      }
    }
    
    return errors;
  }
  
  /**
   * 验证类型
   */
  static validateType(value, expectedType) {
    switch (expectedType) {
      case 'string': return typeof value === 'string';
      case 'number': return typeof value === 'number';
      case 'boolean': return typeof value === 'boolean';
      case 'object': return typeof value === 'object' && value !== null;
      case 'array': return Array.isArray(value);
      case 'any': return true;
      default: return false;
    }
  }
}

// 导出所有定义
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MessageActions,
    MessageSources,
    MessagePriority,
    ErrorTypes,
    MessageStatus,
    ConnectionStatus,
    ValidationSchemas,
    ResponseSchemas,
    RouteConfig,
    MessageFactory,
    MessageValidator
  };
}

// Chrome扩展环境下的全局导出
if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, {
    MessageActions,
    MessageSources,
    MessagePriority,
    ErrorTypes,
    MessageStatus,
    ConnectionStatus,
    ValidationSchemas,
    ResponseSchemas,
    RouteConfig,
    MessageFactory,
    MessageValidator
  });
}