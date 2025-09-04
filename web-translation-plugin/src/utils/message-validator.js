// Web Translation Plugin - Message Validator
// 增强版消息验证器，提供完整的消息格式验证和安全检查

/**
 * 增强消息验证器类
 * 提供完整的消息验证、安全检查和格式标准化功能
 */
class EnhancedMessageValidator {
  constructor() {
    // 验证统计信息
    this.stats = {
      totalValidations: 0,
      passedValidations: 0,
      failedValidations: 0,
      securityViolations: 0,
      averageValidationTime: 0
    };
    
    // 安全规则配置
    this.securityRules = {
      maxMessageSize: 1024 * 1024, // 1MB
      maxTextLength: 50000, // 50K字符
      maxArrayLength: 1000,
      maxObjectDepth: 10,
      allowedActions: new Set(Object.values(MessageActions)),
      blockedPatterns: [
        /<script/i,
        /javascript:/i,
        /vbscript:/i,
        /on\w+=/i,
        /eval\(/i,
        /Function\(/i
      ]
    };
    
    // 速率限制配置
    this.rateLimits = new Map();
    this.rateLimitWindow = 60000; // 1分钟窗口
  }
  
  /**
   * 完整消息验证
   */
  async validateMessage(message, sender = null, options = {}) {
    const startTime = Date.now();
    let validationResult = {
      valid: true,
      errors: [],
      warnings: [],
      sanitizedMessage: null,
      metadata: {
        validationTime: 0,
        securityChecks: [],
        appliedRules: []
      }
    };
    
    try {
      this.stats.totalValidations++;
      
      // 1. 基础结构验证
      const structureResult = this.validateStructure(message);
      if (!structureResult.valid) {
        validationResult.valid = false;
        validationResult.errors.push(...structureResult.errors);
      }
      validationResult.metadata.appliedRules.push('structure');
      
      // 2. 安全检查
      const securityResult = await this.performSecurityChecks(message, sender);
      if (!securityResult.valid) {
        validationResult.valid = false;
        validationResult.errors.push(...securityResult.errors);
        this.stats.securityViolations++;
      }
      validationResult.warnings.push(...securityResult.warnings);
      validationResult.metadata.securityChecks = securityResult.checks;
      validationResult.metadata.appliedRules.push('security');
      
      // 3. 动作特定验证
      if (message.action) {
        const actionResult = this.validateActionSpecific(message);
        if (!actionResult.valid) {
          validationResult.valid = false;
          validationResult.errors.push(...actionResult.errors);
        }
        validationResult.warnings.push(...actionResult.warnings);
        validationResult.metadata.appliedRules.push('action-specific');
      }
      
      // 4. 速率限制检查
      if (sender && !options.skipRateLimit) {
        const rateLimitResult = this.checkRateLimit(message, sender);
        if (!rateLimitResult.valid) {
          validationResult.valid = false;
          validationResult.errors.push(...rateLimitResult.errors);
        }
        validationResult.metadata.appliedRules.push('rate-limit');
      }
      
      // 5. 消息清理和标准化
      if (validationResult.valid || options.sanitizeInvalid) {
        validationResult.sanitizedMessage = this.sanitizeMessage(message);
      }
      
      // 更新统计信息
      const processingTime = Date.now() - startTime;
      validationResult.metadata.validationTime = processingTime;
      this.updateStats(validationResult.valid, processingTime);
      
      return validationResult;
      
    } catch (error) {
      validationResult.valid = false;
      validationResult.errors.push(`验证过程出错: ${error.message}`);
      this.stats.failedValidations++;
      return validationResult;
    }
  }
  
  /**
   * 验证消息结构
   */
  validateStructure(message) {
    const errors = [];
    
    // 基础类型检查
    if (!message || typeof message !== 'object') {
      errors.push('消息必须是对象类型');
      return { valid: false, errors };
    }
    
    if (Array.isArray(message)) {
      errors.push('消息不能是数组类型');
      return { valid: false, errors };
    }
    
    // 必需字段检查
    if (!message.action || typeof message.action !== 'string') {
      errors.push('缺少必需的action字段');
    }
    
    // 消息大小检查
    const messageSize = JSON.stringify(message).length;
    if (messageSize > this.securityRules.maxMessageSize) {
      errors.push(`消息大小超过限制 (${messageSize}/${this.securityRules.maxMessageSize} 字节)`);
    }
    
    // 递归深度检查
    const depth = this.getObjectDepth(message);
    if (depth > this.securityRules.maxObjectDepth) {
      errors.push(`消息嵌套深度超过限制 (${depth}/${this.securityRules.maxObjectDepth})`);
    }
    
    return { valid: errors.length === 0, errors };
  }
  
  /**
   * 执行安全检查
   */
  async performSecurityChecks(message, sender) {
    const errors = [];
    const warnings = [];
    const checks = [];
    
    try {
      // 1. 动作白名单检查
      if (message.action && !this.securityRules.allowedActions.has(message.action)) {
        errors.push(`不允许的操作: ${message.action}`);
        checks.push({ type: 'action_whitelist', result: 'failed' });
      } else {
        checks.push({ type: 'action_whitelist', result: 'passed' });
      }
      
      // 2. 恶意内容检查
      const maliciousContentResult = this.checkMaliciousContent(message);
      if (maliciousContentResult.found) {
        errors.push('检测到潜在恶意内容');
        checks.push({ 
          type: 'malicious_content', 
          result: 'failed',
          details: maliciousContentResult.patterns
        });
      } else {
        checks.push({ type: 'malicious_content', result: 'passed' });
      }
      
      // 3. 发送者验证
      const senderResult = this.validateSender(sender);
      if (!senderResult.valid) {
        warnings.push(...senderResult.warnings);
        checks.push({ 
          type: 'sender_validation', 
          result: 'warning',
          details: senderResult.warnings
        });
      } else {
        checks.push({ type: 'sender_validation', result: 'passed' });
      }
      
      // 4. 权限检查
      const permissionResult = await this.checkPermissions(message, sender);
      if (!permissionResult.valid) {
        errors.push(...permissionResult.errors);
        checks.push({ 
          type: 'permission_check', 
          result: 'failed',
          details: permissionResult.errors
        });
      } else {
        checks.push({ type: 'permission_check', result: 'passed' });
      }
      
    } catch (error) {
      errors.push(`安全检查失败: ${error.message}`);
      checks.push({ type: 'security_check', result: 'error', error: error.message });
    }
    
    return {
      valid: errors.length === 0,
      errors,
      warnings,
      checks
    };
  }
  
  /**
   * 检查恶意内容
   */
  checkMaliciousContent(obj) {
    const foundPatterns = [];
    const content = JSON.stringify(obj);
    
    for (const pattern of this.securityRules.blockedPatterns) {
      if (pattern.test(content)) {
        foundPatterns.push(pattern.toString());
      }
    }
    
    return {
      found: foundPatterns.length > 0,
      patterns: foundPatterns
    };
  }
  
  /**
   * 验证发送者
   */
  validateSender(sender) {
    const warnings = [];
    
    if (!sender) {
      warnings.push('发送者信息缺失');
      return { valid: false, warnings };
    }
    
    // 检查发送者来源
    if (sender.tab && sender.tab.url) {
      const url = new URL(sender.tab.url);
      
      // 检查协议
      if (!['http:', 'https:', 'chrome:', 'chrome-extension:'].includes(url.protocol)) {
        warnings.push(`可疑的页面协议: ${url.protocol}`);
      }
      
      // 检查扩展ID（如果是扩展内部通信）
      if (sender.id && sender.id !== chrome.runtime.id) {
        warnings.push(`外部扩展通信: ${sender.id}`);
      }
    }
    
    return { valid: warnings.length === 0, warnings };
  }
  
  /**
   * 检查权限
   */
  async checkPermissions(message, sender) {
    const errors = [];
    
    try {
      // 根据操作检查所需权限
      switch (message.action) {
        case MessageActions.TRANSLATE_TEXT:
          // 检查是否有访问OpenAI API的配置
          break;
          
        case MessageActions.GET_STORAGE_USAGE:
        case MessageActions.CLEAR_CACHE:
          // 检查存储权限
          if (!chrome.storage) {
            errors.push('缺少存储权限');
          }
          break;
          
        case MessageActions.OPEN_SIDEBAR:
          // 检查标签页权限
          if (sender?.tab?.id && !chrome.tabs) {
            errors.push('缺少标签页权限');
          }
          break;
      }
      
    } catch (error) {
      errors.push(`权限检查失败: ${error.message}`);
    }
    
    return { valid: errors.length === 0, errors };
  }
  
  /**
   * 动作特定验证
   */
  validateActionSpecific(message) {
    const errors = [];
    const warnings = [];
    
    try {
      switch (message.action) {
        case MessageActions.TRANSLATE_TEXT:
          const translateResult = this.validateTranslateMessage(message);
          errors.push(...translateResult.errors);
          warnings.push(...translateResult.warnings);
          break;
          
        case MessageActions.SET_CONFIG:
        case MessageActions.SAVE_SETTINGS:
          const configResult = this.validateConfigMessage(message);
          errors.push(...configResult.errors);
          warnings.push(...configResult.warnings);
          break;
          
        case MessageActions.BATCH_REQUEST:
          const batchResult = this.validateBatchMessage(message);
          errors.push(...batchResult.errors);
          warnings.push(...batchResult.warnings);
          break;
          
        case MessageActions.TEST_API_CONNECTION:
          const apiResult = this.validateApiTestMessage(message);
          errors.push(...apiResult.errors);
          warnings.push(...apiResult.warnings);
          break;
      }
      
    } catch (error) {
      errors.push(`动作验证失败: ${error.message}`);
    }
    
    return { valid: errors.length === 0, errors, warnings };
  }
  
  /**
   * 验证翻译消息
   */
  validateTranslateMessage(message) {
    const errors = [];
    const warnings = [];
    
    if (!message.text) {
      errors.push('翻译文本不能为空');
    } else if (typeof message.text !== 'string') {
      errors.push('翻译文本必须是字符串');
    } else if (message.text.length > this.securityRules.maxTextLength) {
      errors.push(`翻译文本长度超过限制 (${message.text.length}/${this.securityRules.maxTextLength})`);
    }
    
    // 验证语言代码
    if (message.targetLang && !/^[a-z]{2}(-[A-Z]{2})?$/.test(message.targetLang)) {
      warnings.push(`目标语言格式可能不正确: ${message.targetLang}`);
    }
    
    if (message.sourceLang && message.sourceLang !== 'auto' && 
        !/^[a-z]{2}(-[A-Z]{2})?$/.test(message.sourceLang)) {
      warnings.push(`源语言格式可能不正确: ${message.sourceLang}`);
    }
    
    return { errors, warnings };
  }
  
  /**
   * 验证配置消息
   */
  validateConfigMessage(message) {
    const errors = [];
    const warnings = [];
    
    const configData = message.config || message.settings;
    if (!configData || typeof configData !== 'object') {
      errors.push('配置数据必须是对象');
      return { errors, warnings };
    }
    
    // 验证API密钥格式
    if (configData.apiKey && typeof configData.apiKey === 'string') {
      if (!configData.apiKey.startsWith('sk-')) {
        warnings.push('API密钥格式可能不正确');
      }
      if (configData.apiKey.length < 20) {
        warnings.push('API密钥长度可能过短');
      }
    }
    
    // 验证数值配置
    const numericFields = ['maxTextLength', 'cacheExpiry', 'timeout'];
    for (const field of numericFields) {
      if (configData[field] !== undefined && 
          (typeof configData[field] !== 'number' || configData[field] < 0)) {
        errors.push(`${field} 必须是非负数`);
      }
    }
    
    return { errors, warnings };
  }
  
  /**
   * 验证批处理消息
   */
  validateBatchMessage(message) {
    const errors = [];
    const warnings = [];
    
    if (!Array.isArray(message.requests)) {
      errors.push('批处理请求必须是数组');
      return { errors, warnings };
    }
    
    if (message.requests.length === 0) {
      errors.push('批处理请求数组不能为空');
    } else if (message.requests.length > this.securityRules.maxArrayLength) {
      errors.push(`批处理请求数量超过限制 (${message.requests.length}/${this.securityRules.maxArrayLength})`);
    }
    
    // 验证每个子请求
    for (let i = 0; i < Math.min(message.requests.length, 100); i++) {
      const subRequest = message.requests[i];
      if (!subRequest || typeof subRequest !== 'object') {
        errors.push(`批处理请求[${i}]格式错误`);
      } else if (!subRequest.action) {
        errors.push(`批处理请求[${i}]缺少action字段`);
      }
    }
    
    return { errors, warnings };
  }
  
  /**
   * 验证API测试消息
   */
  validateApiTestMessage(message) {
    const errors = [];
    const warnings = [];
    
    if (message.apiKey && typeof message.apiKey === 'string') {
      if (!message.apiKey.startsWith('sk-')) {
        warnings.push('API密钥格式可能不正确');
      }
    }
    
    if (message.timeout && (typeof message.timeout !== 'number' || message.timeout <= 0)) {
      errors.push('超时设置必须是正数');
    }
    
    return { errors, warnings };
  }
  
  /**
   * 检查速率限制
   */
  checkRateLimit(message, sender) {
    const errors = [];
    const senderId = this.getSenderId(sender);
    const key = `${senderId}_${message.action}`;
    const now = Date.now();
    
    if (!this.rateLimits.has(key)) {
      this.rateLimits.set(key, []);
    }
    
    const requests = this.rateLimits.get(key);
    
    // 清理过期的请求记录
    const validRequests = requests.filter(timestamp => 
      now - timestamp < this.rateLimitWindow
    );
    
    // 获取该动作的速率限制配置
    const routeConfig = RouteConfig[message.action];
    const rateLimit = routeConfig?.rateLimit || 100;
    
    if (validRequests.length >= rateLimit) {
      errors.push(`速率限制超出: ${message.action} (${validRequests.length}/${rateLimit}/分钟)`);
    } else {
      validRequests.push(now);
      this.rateLimits.set(key, validRequests);
    }
    
    return { valid: errors.length === 0, errors };
  }
  
  /**
   * 获取发送者ID
   */
  getSenderId(sender) {
    if (sender?.tab?.id) {
      return `tab_${sender.tab.id}`;
    } else if (sender?.id) {
      return `ext_${sender.id}`;
    } else {
      return 'unknown';
    }
  }
  
  /**
   * 清理和标准化消息
   */
  sanitizeMessage(message) {
    const sanitized = JSON.parse(JSON.stringify(message)); // 深拷贝
    
    // 添加默认字段
    if (!sanitized.messageId) {
      sanitized.messageId = MessageFactory.generateMessageId();
    }
    
    if (!sanitized.timestamp) {
      sanitized.timestamp = Date.now();
    }
    
    if (!sanitized.source) {
      sanitized.source = MessageSources.EXTERNAL;
    }
    
    // 清理字符串字段
    this.sanitizeStrings(sanitized);
    
    return sanitized;
  }
  
  /**
   * 清理字符串内容
   */
  sanitizeStrings(obj) {
    if (typeof obj === 'string') {
      return obj.replace(/[<>]/g, ''); // 简单清理HTML标签
    }
    
    if (typeof obj === 'object' && obj !== null) {
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          obj[key] = this.sanitizeStrings(obj[key]);
        }
      }
    }
    
    return obj;
  }
  
  /**
   * 获取对象深度
   */
  getObjectDepth(obj, currentDepth = 1) {
    if (typeof obj !== 'object' || obj === null || currentDepth > this.securityRules.maxObjectDepth) {
      return currentDepth;
    }
    
    let maxDepth = currentDepth;
    
    for (const value of Object.values(obj)) {
      if (typeof value === 'object' && value !== null) {
        const depth = this.getObjectDepth(value, currentDepth + 1);
        maxDepth = Math.max(maxDepth, depth);
      }
    }
    
    return maxDepth;
  }
  
  /**
   * 更新统计信息
   */
  updateStats(passed, processingTime) {
    if (passed) {
      this.stats.passedValidations++;
    } else {
      this.stats.failedValidations++;
    }
    
    // 更新平均验证时间
    const totalValidations = this.stats.totalValidations;
    this.stats.averageValidationTime = (
      (this.stats.averageValidationTime * (totalValidations - 1) + processingTime) / 
      totalValidations
    );
  }
  
  /**
   * 获取统计信息
   */
  getStats() {
    return {
      ...this.stats,
      successRate: this.stats.totalValidations > 0 
        ? (this.stats.passedValidations / this.stats.totalValidations * 100).toFixed(2) + '%'
        : '0%',
      rateLimitEntries: this.rateLimits.size
    };
  }
  
  /**
   * 重置统计信息
   */
  resetStats() {
    this.stats = {
      totalValidations: 0,
      passedValidations: 0,
      failedValidations: 0,
      securityViolations: 0,
      averageValidationTime: 0
    };
  }
  
  /**
   * 清理速率限制记录
   */
  cleanupRateLimits() {
    const now = Date.now();
    for (const [key, requests] of this.rateLimits) {
      const validRequests = requests.filter(timestamp => 
        now - timestamp < this.rateLimitWindow
      );
      
      if (validRequests.length === 0) {
        this.rateLimits.delete(key);
      } else {
        this.rateLimits.set(key, validRequests);
      }
    }
  }
}

// 导出类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = EnhancedMessageValidator;
} else if (typeof globalThis !== 'undefined') {
  globalThis.EnhancedMessageValidator = EnhancedMessageValidator;
}