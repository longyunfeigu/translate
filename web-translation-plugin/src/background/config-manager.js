// Web Translation Plugin - Configuration Manager
// 统一配置操作接口和验证逻辑

/**
 * 配置管理器类
 * 提供统一的配置操作接口，包括验证、默认值管理等
 */
class ConfigManager {
  constructor(storageService) {
    this.storageService = storageService;
    this.configSchema = this.getConfigSchema();
    this.defaultConfig = this.getDefaultConfig();
    
    // 配置变更监听器
    this.changeListeners = new Set();
  }

  /**
   * 获取配置模式定义
   */
  getConfigSchema() {
    return {
      apiKey: {
        type: 'string',
        required: false,
        validate: (value) => !value || (typeof value === 'string' && value.length > 10),
        errorMessage: 'API密钥长度必须大于10个字符'
      },
      apiModel: {
        type: 'string',
        required: true,
        default: 'gpt-3.5-turbo',
        enum: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo-preview'],
        validate: (value) => ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo-preview'].includes(value),
        errorMessage: '不支持的API模型'
      },
      defaultTargetLang: {
        type: 'string',
        required: true,
        default: 'zh-CN',
        enum: ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'ru'],
        validate: (value) => ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'ru'].includes(value),
        errorMessage: '不支持的目标语言'
      },
      translationStyle: {
        type: 'string',
        required: true,
        default: 'standard',
        enum: ['standard', 'formal', 'casual', 'technical'],
        validate: (value) => ['standard', 'formal', 'casual', 'technical'].includes(value),
        errorMessage: '不支持的翻译风格'
      },
      autoDetectLang: {
        type: 'boolean',
        required: true,
        default: true
      },
      showOriginal: {
        type: 'boolean',
        required: true,
        default: false
      },
      displayMode: {
        type: 'string',
        required: true,
        default: 'popup',
        enum: ['popup', 'sidebar'],
        validate: (value) => ['popup', 'sidebar'].includes(value),
        errorMessage: '不支持的显示模式'
      },
      enableShortcuts: {
        type: 'boolean',
        required: true,
        default: true
      },
      enableContextMenu: {
        type: 'boolean',
        required: true,
        default: true
      },
      maxTextLength: {
        type: 'number',
        required: true,
        default: 2000,
        min: 100,
        max: 4000,
        validate: (value) => typeof value === 'number' && value >= 100 && value <= 4000,
        errorMessage: '最大文本长度必须在100-4000之间'
      },
      requestTimeout: {
        type: 'number',
        required: true,
        default: 30,
        min: 5,
        max: 60,
        validate: (value) => typeof value === 'number' && value >= 5 && value <= 60,
        errorMessage: '请求超时必须在5-60秒之间'
      },
      cacheTranslations: {
        type: 'boolean',
        required: true,
        default: true
      },
      maxRetries: {
        type: 'number',
        required: true,
        default: 3,
        min: 1,
        max: 5,
        validate: (value) => typeof value === 'number' && value >= 1 && value <= 5,
        errorMessage: '最大重试次数必须在1-5之间'
      },
      retryDelay: {
        type: 'number',
        required: true,
        default: 1000,
        min: 500,
        max: 5000,
        validate: (value) => typeof value === 'number' && value >= 500 && value <= 5000,
        errorMessage: '重试延迟必须在500-5000毫秒之间'
      },
      enableDebugLog: {
        type: 'boolean',
        required: true,
        default: false
      },
      cacheExpiry: {
        type: 'number',
        required: true,
        default: 24 * 60 * 60 * 1000, // 24小时
        min: 60 * 60 * 1000, // 1小时
        max: 7 * 24 * 60 * 60 * 1000, // 7天
        validate: (value) => {
          const oneHour = 60 * 60 * 1000;
          const sevenDays = 7 * 24 * 60 * 60 * 1000;
          return typeof value === 'number' && value >= oneHour && value <= sevenDays;
        },
        errorMessage: '缓存过期时间必须在1小时-7天之间'
      },
      messageBatchSize: {
        type: 'number',
        required: true,
        default: 10,
        min: 1,
        max: 50,
        validate: (value) => typeof value === 'number' && value >= 1 && value <= 50,
        errorMessage: '消息批处理大小必须在1-50之间'
      }
    };
  }

  /**
   * 获取默认配置
   */
  getDefaultConfig() {
    const config = {};
    for (const [key, schema] of Object.entries(this.configSchema)) {
      if (schema.default !== undefined) {
        config[key] = schema.default;
      } else if (schema.required) {
        // 如果必需但没有默认值，根据类型设置合理默认值
        switch (schema.type) {
          case 'string':
            config[key] = '';
            break;
          case 'boolean':
            config[key] = false;
            break;
          case 'number':
            config[key] = schema.min || 0;
            break;
          default:
            config[key] = null;
        }
      }
    }
    return config;
  }

  /**
   * 获取配置值
   */
  async getConfig(key = null) {
    try {
      const allConfig = await this.storageService.get('config') || {};
      
      // 合并默认配置
      const mergedConfig = { ...this.defaultConfig, ...allConfig };
      
      if (key) {
        return mergedConfig[key];
      }
      
      return mergedConfig;
    } catch (error) {
      console.error('获取配置失败:', error);
      
      // 返回默认配置
      if (key) {
        return this.defaultConfig[key];
      }
      return this.defaultConfig;
    }
  }

  /**
   * 设置配置值
   */
  async setConfig(config, validate = true) {
    try {
      // 验证配置
      if (validate) {
        const validation = this.validateConfig(config);
        if (!validation.valid) {
          throw new Error(`配置验证失败: ${validation.errors.join(', ')}`);
        }
      }

      // 获取现有配置
      const currentConfig = await this.getConfig();
      
      // 合并配置
      const newConfig = { ...currentConfig, ...config };
      
      // 保存配置
      await this.storageService.set('config', newConfig);
      
      // 触发变更监听器
      this.notifyConfigChange(newConfig, currentConfig);
      
      console.log('配置已保存:', config);
      return { success: true };
      
    } catch (error) {
      console.error('保存配置失败:', error);
      throw error;
    }
  }

  /**
   * 重置配置为默认值
   */
  async resetConfig() {
    try {
      await this.storageService.set('config', this.defaultConfig);
      
      // 触发变更监听器
      const currentConfig = await this.getConfig();
      this.notifyConfigChange(this.defaultConfig, currentConfig);
      
      console.log('配置已重置为默认值');
      return { success: true };
    } catch (error) {
      console.error('重置配置失败:', error);
      throw error;
    }
  }

  /**
   * 验证配置
   */
  validateConfig(config) {
    const errors = [];
    const validatedConfig = {};

    for (const [key, value] of Object.entries(config)) {
      const schema = this.configSchema[key];
      
      if (!schema) {
        errors.push(`未知的配置项: ${key}`);
        continue;
      }

      // 类型检查
      if (value !== null && value !== undefined) {
        const actualType = typeof value;
        if (actualType !== schema.type) {
          errors.push(`${key}: 期望类型 ${schema.type}, 实际类型 ${actualType}`);
          continue;
        }

        // 自定义验证
        if (schema.validate && !schema.validate(value)) {
          errors.push(`${key}: ${schema.errorMessage || '验证失败'}`);
          continue;
        }

        // 枚举检查
        if (schema.enum && !schema.enum.includes(value)) {
          errors.push(`${key}: 值必须是 ${schema.enum.join(', ')} 中的一个`);
          continue;
        }

        // 数值范围检查
        if (schema.type === 'number') {
          if (schema.min !== undefined && value < schema.min) {
            errors.push(`${key}: 值不能小于 ${schema.min}`);
            continue;
          }
          if (schema.max !== undefined && value > schema.max) {
            errors.push(`${key}: 值不能大于 ${schema.max}`);
            continue;
          }
        }

        validatedConfig[key] = value;
      } else if (schema.required) {
        errors.push(`${key}: 必填字段不能为空`);
      }
    }

    // 检查必需字段
    for (const [key, schema] of Object.entries(this.configSchema)) {
      if (schema.required && !(key in config)) {
        // 如果有默认值，使用默认值
        if (schema.default !== undefined) {
          validatedConfig[key] = schema.default;
        } else {
          errors.push(`缺少必需的配置项: ${key}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      config: validatedConfig
    };
  }

  /**
   * 获取配置模式信息
   */
  getSchema() {
    return this.configSchema;
  }

  /**
   * 添加配置变更监听器
   */
  addChangeListener(listener) {
    if (typeof listener === 'function') {
      this.changeListeners.add(listener);
      return () => this.changeListeners.delete(listener);
    }
    throw new Error('监听器必须是一个函数');
  }

  /**
   * 移除配置变更监听器
   */
  removeChangeListener(listener) {
    this.changeListeners.delete(listener);
  }

  /**
   * 通知配置变更
   */
  notifyConfigChange(newConfig, oldConfig) {
    const changes = this.getConfigChanges(newConfig, oldConfig);
    
    if (changes.length > 0) {
      this.changeListeners.forEach(listener => {
        try {
          listener(changes, newConfig, oldConfig);
        } catch (error) {
          console.error('配置变更监听器执行错误:', error);
        }
      });
    }
  }

  /**
   * 获取配置变更详情
   */
  getConfigChanges(newConfig, oldConfig) {
    const changes = [];
    
    // 检查所有可能的键
    const allKeys = new Set([...Object.keys(newConfig || {}), ...Object.keys(oldConfig || {})]);
    
    for (const key of allKeys) {
      const oldValue = oldConfig?.[key];
      const newValue = newConfig?.[key];
      
      if (oldValue !== newValue) {
        changes.push({
          key,
          oldValue,
          newValue,
          type: oldValue === undefined ? 'added' : 
                newValue === undefined ? 'removed' : 'modified'
        });
      }
    }
    
    return changes;
  }

  /**
   * 验证API密钥格式
   */
  validateApiKey(apiKey) {
    if (!apiKey || typeof apiKey !== 'string') {
      return { valid: false, error: 'API密钥不能为空' };
    }
    
    if (apiKey.length < 10) {
      return { valid: false, error: 'API密钥长度不能少于10个字符' };
    }
    
    // OpenAI API密钥通常以'sk-'开头
    if (!apiKey.startsWith('sk-')) {
      return { valid: false, error: 'OpenAI API密钥应以"sk-"开头' };
    }
    
    return { valid: true };
  }

  /**
   * 获取配置统计信息
   */
  async getConfigStats() {
    try {
      const config = await this.getConfig();
      const schema = this.configSchema;
      
      return {
        totalFields: Object.keys(schema).length,
        configuredFields: Object.keys(config).filter(key => {
          const value = config[key];
          return value !== null && value !== undefined && value !== '';
        }).length,
        hasApiKey: !!(config.apiKey && config.apiKey.length > 0),
        cacheEnabled: config.cacheTranslations === true,
        shortcutsEnabled: config.enableShortcuts === true,
        contextMenuEnabled: config.enableContextMenu === true,
        debugEnabled: config.enableDebugLog === true
      };
    } catch (error) {
      console.error('获取配置统计失败:', error);
      return {
        totalFields: 0,
        configuredFields: 0,
        hasApiKey: false,
        cacheEnabled: false,
        shortcutsEnabled: false,
        contextMenuEnabled: false,
        debugEnabled: false
      };
    }
  }

  /**
   * 导出配置（去除敏感信息）
   */
  async exportConfig(includeSensitive = false) {
    try {
      const config = await this.getConfig();
      const exported = { ...config };
      
      if (!includeSensitive) {
        // 移除敏感信息
        delete exported.apiKey;
      } else {
        // 脱敏处理
        if (exported.apiKey) {
          const key = exported.apiKey;
          exported.apiKey = key.substring(0, 8) + '*'.repeat(key.length - 12) + key.substring(key.length - 4);
        }
      }
      
      return {
        version: '1.0',
        timestamp: Date.now(),
        config: exported
      };
    } catch (error) {
      console.error('导出配置失败:', error);
      throw error;
    }
  }

  /**
   * 导入配置
   */
  async importConfig(exportedData, validate = true) {
    try {
      if (!exportedData || typeof exportedData !== 'object') {
        throw new Error('无效的配置数据');
      }
      
      if (!exportedData.config) {
        throw new Error('配置数据中缺少config字段');
      }
      
      const config = exportedData.config;
      
      // 验证配置
      if (validate) {
        const validation = this.validateConfig(config);
        if (!validation.valid) {
          throw new Error(`配置验证失败: ${validation.errors.join(', ')}`);
        }
      }
      
      // 保存配置
      await this.setConfig(config, false); // 已经验证过，不需要再次验证
      
      console.log('配置导入成功');
      return { success: true };
      
    } catch (error) {
      console.error('导入配置失败:', error);
      throw error;
    }
  }
}

// 导出配置管理器类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ConfigManager;
} else if (typeof globalThis !== 'undefined') {
  globalThis.ConfigManager = ConfigManager;
}