// Web Translation Plugin - Translation Service
// 翻译服务封装，提供高级翻译功能和缓存管理

/**
 * 翻译服务类
 * 封装翻译逻辑，提供缓存、语言检测、翻译历史等功能
 */
class TranslationService {
  constructor(openaiClient, storageService, configManager) {
    this.openaiClient = openaiClient;
    this.storageService = storageService;
    this.configManager = configManager;
    
    // 支持的语言映射
    this.languageMap = {
      'zh-CN': '中文（简体）',
      'zh-TW': '中文（繁体）',
      'en': 'English',
      'ja': '日本語',
      'ko': '한국어',
      'fr': 'Français',
      'de': 'Deutsch',
      'es': 'Español',
      'ru': 'Русский'
    };

    // 语言检测模式
    this.autoDetectPatterns = {
      'zh-CN': /[\u4e00-\u9fff]/,
      'en': /^[a-zA-Z\s\.,;:!?'"()-]+$/,
      'ja': /[\u3040-\u309f\u30a0-\u30ff]/,
      'ko': /[\uac00-\ud7af]/,
      'ru': /[\u0400-\u04ff]/,
      'fr': /[àâäçéèêëïîôûùüÿ]/i,
      'de': /[äöüß]/i,
      'es': /[ñáéíóúü]/i
    };

    // 翻译风格配置
    this.translationStyles = {
      'standard': {
        instruction: '请提供准确、自然的翻译',
        temperature: 0.3
      },
      'formal': {
        instruction: '请提供正式、专业的翻译',
        temperature: 0.2
      },
      'casual': {
        instruction: '请提供轻松、口语化的翻译',
        temperature: 0.4
      },
      'technical': {
        instruction: '请提供专业、准确的技术翻译，保留专业术语',
        temperature: 0.1
      }
    };

    // 统计信息
    this.stats = {
      totalTranslations: 0,
      cachedTranslations: 0,
      failedTranslations: 0,
      totalCharacters: 0,
      tokensUsed: 0,
      averageTime: 0
    };
  }

  /**
   * 翻译文本
   */
  async translate(text, options = {}) {
    const startTime = Date.now();
    
    try {
      // 参数验证
      if (!text || typeof text !== 'string' || text.trim().length === 0) {
        throw new Error('翻译文本不能为空');
      }

      text = text.trim();

      // 获取配置
      const config = await this.configManager.getConfig();
      
      // 检查文本长度限制
      if (text.length > config.maxTextLength) {
        throw new Error(`文本长度超过限制 (${text.length}/${config.maxTextLength} 字符)`);
      }

      // 合并选项
      const translationOptions = {
        targetLang: options.targetLang || config.defaultTargetLang,
        sourceLang: options.sourceLang || (config.autoDetectLang ? 'auto' : 'auto'),
        style: options.style || config.translationStyle,
        model: options.model || config.apiModel,
        showOriginal: options.showOriginal ?? config.showOriginal,
        useCache: options.useCache ?? config.cacheTranslations,
        ...options
      };

      // 语言检测
      if (translationOptions.sourceLang === 'auto') {
        translationOptions.sourceLang = await this.detectLanguage(text);
      }

      // 检查是否需要翻译（源语言和目标语言相同）
      if (translationOptions.sourceLang === translationOptions.targetLang) {
        return {
          originalText: text,
          translatedText: text,
          sourceLang: translationOptions.sourceLang,
          targetLang: translationOptions.targetLang,
          fromCache: false,
          tokensUsed: 0,
          processingTime: Date.now() - startTime
        };
      }

      // 检查缓存
      if (translationOptions.useCache) {
        const cachedResult = await this.getCachedTranslation(text, translationOptions);
        if (cachedResult) {
          this.stats.cachedTranslations++;
          return {
            ...cachedResult,
            fromCache: true,
            processingTime: Date.now() - startTime
          };
        }
      }

      // 执行翻译
      const translationResult = await this.performTranslation(text, translationOptions);
      
      // 缓存结果
      if (translationOptions.useCache) {
        await this.cacheTranslation(text, translationOptions, translationResult);
      }

      // 更新统计信息
      this.updateStats(text, translationResult, Date.now() - startTime);

      return {
        originalText: text,
        translatedText: translationResult.translatedText,
        sourceLang: translationOptions.sourceLang,
        targetLang: translationOptions.targetLang,
        fromCache: false,
        tokensUsed: translationResult.tokensUsed,
        processingTime: Date.now() - startTime,
        confidence: translationResult.confidence
      };

    } catch (error) {
      this.stats.failedTranslations++;
      console.error('翻译失败:', error);
      throw error;
    }
  }

  /**
   * 执行实际翻译
   */
  async performTranslation(text, options) {
    const styleConfig = this.translationStyles[options.style] || this.translationStyles.standard;
    const sourceLangName = this.languageMap[options.sourceLang] || options.sourceLang;
    const targetLangName = this.languageMap[options.targetLang] || options.targetLang;

    // 构建系统提示
    const systemPrompt = this.buildSystemPrompt(sourceLangName, targetLangName, styleConfig.instruction);

    // 构建用户消息
    const userMessage = this.buildUserMessage(text, sourceLangName, targetLangName);

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ];

    try {
      const response = await this.openaiClient.chatCompletion(messages, {
        model: options.model,
        temperature: styleConfig.temperature,
        maxTokens: Math.min(2000, Math.max(500, text.length * 2)),
        topP: 0.9,
        frequencyPenalty: 0.1,
        presencePenalty: 0.1
      });

      const translatedText = this.extractTranslationFromResponse(response);
      const confidence = this.calculateConfidence(response, text, translatedText);

      return {
        translatedText,
        tokensUsed: response.usage?.total_tokens || 0,
        confidence
      };

    } catch (error) {
      throw new Error(`翻译API调用失败: ${error.message}`);
    }
  }

  /**
   * 构建系统提示
   */
  buildSystemPrompt(sourceLang, targetLang, styleInstruction) {
    return `你是一个专业的翻译专家，精通${sourceLang}和${targetLang}。

翻译要求：
1. ${styleInstruction}
2. 保持原文的语气和风格
3. 确保翻译的准确性和流畅性
4. 保留专业术语的准确性
5. 如果遇到无法翻译的内容，保持原文
6. 只返回翻译结果，不要添加任何解释或说明

请将以下${sourceLang}文本翻译为${targetLang}：`;
  }

  /**
   * 构建用户消息
   */
  buildUserMessage(text, sourceLang, targetLang) {
    return text;
  }

  /**
   * 从API响应中提取翻译结果
   */
  extractTranslationFromResponse(response) {
    if (!response.choices || response.choices.length === 0) {
      throw new Error('API响应格式错误：缺少choices');
    }

    const choice = response.choices[0];
    if (!choice.message || !choice.message.content) {
      throw new Error('API响应格式错误：缺少message内容');
    }

    let translatedText = choice.message.content.trim();

    // 清理可能的多余内容
    translatedText = translatedText.replace(/^翻译[：:]?\s*/, '');
    translatedText = translatedText.replace(/^Translation[：:]?\s*/, '');

    return translatedText;
  }

  /**
   * 计算翻译置信度
   */
  calculateConfidence(response, originalText, translatedText) {
    let confidence = 0.8; // 基础置信度

    // 基于选择的finish_reason评分
    const choice = response.choices?.[0];
    if (choice?.finish_reason === 'stop') {
      confidence += 0.1;
    } else if (choice?.finish_reason === 'length') {
      confidence -= 0.2; // 可能被截断
    }

    // 基于文本长度比例评分
    const lengthRatio = translatedText.length / originalText.length;
    if (lengthRatio >= 0.3 && lengthRatio <= 3.0) {
      confidence += 0.1;
    } else {
      confidence -= 0.1;
    }

    // 检查是否包含错误标识
    const errorIndicators = ['错误', 'error', '无法翻译', 'cannot translate'];
    if (errorIndicators.some(indicator => 
      translatedText.toLowerCase().includes(indicator.toLowerCase())
    )) {
      confidence -= 0.3;
    }

    return Math.max(0.1, Math.min(1.0, confidence));
  }

  /**
   * 自动检测语言
   */
  async detectLanguage(text) {
    // 使用简单的正则表达式进行基础检测
    for (const [lang, pattern] of Object.entries(this.autoDetectPatterns)) {
      if (pattern.test(text)) {
        return lang;
      }
    }

    // 如果正则检测失败，默认返回英文
    return 'en';
  }

  /**
   * 获取缓存的翻译
   */
  async getCachedTranslation(text, options) {
    try {
      const cacheKey = this.generateCacheKey(text, options);
      const cached = await this.storageService.getCache(cacheKey);
      
      if (cached && this.isCacheValid(cached)) {
        return cached;
      }
      
      return null;
    } catch (error) {
      console.warn('获取翻译缓存失败:', error);
      return null;
    }
  }

  /**
   * 缓存翻译结果
   */
  async cacheTranslation(text, options, result) {
    try {
      const cacheKey = this.generateCacheKey(text, options);
      const config = await this.configManager.getConfig();
      const expiry = Date.now() + config.cacheExpiry;
      
      const cacheData = {
        originalText: text,
        translatedText: result.translatedText,
        sourceLang: options.sourceLang,
        targetLang: options.targetLang,
        tokensUsed: result.tokensUsed,
        confidence: result.confidence,
        timestamp: Date.now()
      };

      await this.storageService.setCache(cacheKey, cacheData, expiry);
    } catch (error) {
      console.warn('缓存翻译结果失败:', error);
    }
  }

  /**
   * 生成缓存键
   */
  generateCacheKey(text, options) {
    const key = `${options.sourceLang}_${options.targetLang}_${options.style}_${text}`;
    // 使用简单的哈希函数生成短键
    return this.simpleHash(key);
  }

  /**
   * 简单哈希函数
   */
  simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // 转换为32位整数
    }
    return `trans_${Math.abs(hash).toString(16)}`;
  }

  /**
   * 检查缓存是否有效
   */
  isCacheValid(cached) {
    return cached && 
           cached.translatedText && 
           cached.timestamp && 
           (Date.now() - cached.timestamp) < (7 * 24 * 60 * 60 * 1000); // 7天内有效
  }

  /**
   * 批量翻译
   */
  async translateBatch(texts, options = {}) {
    if (!Array.isArray(texts) || texts.length === 0) {
      throw new Error('批量翻译文本数组不能为空');
    }

    const config = await this.configManager.getConfig();
    const batchSize = options.batchSize || config.messageBatchSize || 10;
    const results = [];
    
    // 分批处理
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const batchPromises = batch.map((text, index) => 
        this.translate(text, {
          ...options,
          batchIndex: i + index
        }).catch(error => ({
          error: error.message,
          originalText: text,
          batchIndex: i + index
        }))
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // 批次间延迟，避免API频率限制
      if (i + batchSize < texts.length) {
        await this.sleep(1000);
      }
    }

    return results;
  }

  /**
   * 获取翻译历史
   */
  async getTranslationHistory(limit = 50) {
    try {
      const allData = await this.storageService.getAll();
      const translations = [];

      Object.entries(allData).forEach(([key, value]) => {
        if (key.startsWith('cache_trans_') && this.isCacheValid(value)) {
          translations.push({
            ...value,
            cacheKey: key
          });
        }
      });

      // 按时间戳降序排序
      translations.sort((a, b) => b.timestamp - a.timestamp);
      
      return translations.slice(0, limit);
    } catch (error) {
      console.error('获取翻译历史失败:', error);
      return [];
    }
  }

  /**
   * 清空翻译历史
   */
  async clearTranslationHistory() {
    try {
      const allData = await this.storageService.getAll();
      const translationKeys = Object.keys(allData).filter(key => 
        key.startsWith('cache_trans_')
      );

      if (translationKeys.length > 0) {
        await this.storageService.deleteMultiple(translationKeys);
      }

      return { cleared: translationKeys.length };
    } catch (error) {
      console.error('清空翻译历史失败:', error);
      throw error;
    }
  }

  /**
   * 获取支持的语言列表
   */
  getSupportedLanguages() {
    return { ...this.languageMap };
  }

  /**
   * 获取翻译统计信息
   */
  getStats() {
    return { ...this.stats };
  }

  /**
   * 重置统计信息
   */
  resetStats() {
    this.stats = {
      totalTranslations: 0,
      cachedTranslations: 0,
      failedTranslations: 0,
      totalCharacters: 0,
      tokensUsed: 0,
      averageTime: 0
    };
  }

  /**
   * 更新统计信息
   */
  updateStats(text, result, processingTime) {
    this.stats.totalTranslations++;
    this.stats.totalCharacters += text.length;
    this.stats.tokensUsed += result.tokensUsed || 0;
    
    // 计算平均处理时间
    if (this.stats.totalTranslations === 1) {
      this.stats.averageTime = processingTime;
    } else {
      this.stats.averageTime = (
        (this.stats.averageTime * (this.stats.totalTranslations - 1) + processingTime) / 
        this.stats.totalTranslations
      );
    }
  }

  /**
   * 验证翻译配置
   */
  async validateConfiguration() {
    const config = await this.configManager.getConfig();
    const issues = [];

    // 检查API密钥
    if (!config.apiKey) {
      issues.push({ type: 'error', message: '未设置OpenAI API密钥' });
    } else {
      try {
        const validation = await this.openaiClient.validateApiKey(config.apiKey);
        if (!validation.valid) {
          issues.push({ type: 'error', message: `API密钥验证失败: ${validation.error}` });
        }
      } catch (error) {
        issues.push({ type: 'warning', message: `无法验证API密钥: ${error.message}` });
      }
    }

    // 检查模型支持
    if (!['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo-preview'].includes(config.apiModel)) {
      issues.push({ type: 'warning', message: `模型 ${config.apiModel} 可能不支持` });
    }

    // 检查语言配置
    if (!this.languageMap[config.defaultTargetLang]) {
      issues.push({ type: 'error', message: `不支持的目标语言: ${config.defaultTargetLang}` });
    }

    return {
      valid: issues.filter(issue => issue.type === 'error').length === 0,
      issues
    };
  }

  /**
   * 休眠指定毫秒数
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 导出类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = TranslationService;
} else if (typeof globalThis !== 'undefined') {
  globalThis.TranslationService = TranslationService;
}