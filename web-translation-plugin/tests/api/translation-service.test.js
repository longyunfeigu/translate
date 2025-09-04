// Translation Service Unit Tests
// 测试翻译服务的各项功能

// Mock OpenAI Client
const mockOpenAIClient = {
  chatCompletion: jest.fn(),
  validateApiKey: jest.fn(),
  getStats: jest.fn(() => ({ totalRequests: 0 }))
};

// Mock Storage Service
const mockStorageService = {
  getCache: jest.fn(),
  setCache: jest.fn(),
  getAll: jest.fn(),
  deleteMultiple: jest.fn()
};

// Mock Config Manager
const mockConfigManager = {
  getConfig: jest.fn(() => ({
    maxTextLength: 2000,
    defaultTargetLang: 'zh-CN',
    translationStyle: 'standard',
    apiModel: 'gpt-3.5-turbo',
    showOriginal: false,
    cacheTranslations: true,
    cacheExpiry: 24 * 60 * 60 * 1000,
    messageBatchSize: 10,
    autoDetectLang: true
  }))
};

// 导入被测试的类
const TranslationService = require('../../src/api/translation-service');

describe('Translation Service Tests', () => {
  let translationService;
  
  beforeEach(() => {
    jest.clearAllMocks();
    translationService = new TranslationService(
      mockOpenAIClient,
      mockStorageService,
      mockConfigManager
    );
  });

  describe('构造函数和初始化', () => {
    test('应该正确初始化翻译服务', () => {
      expect(translationService.openaiClient).toBe(mockOpenAIClient);
      expect(translationService.storageService).toBe(mockStorageService);
      expect(translationService.configManager).toBe(mockConfigManager);
      
      expect(translationService.stats.totalTranslations).toBe(0);
      expect(translationService.stats.cachedTranslations).toBe(0);
      expect(translationService.stats.failedTranslations).toBe(0);
    });

    test('应该包含支持的语言映射', () => {
      const languages = translationService.getSupportedLanguages();
      
      expect(languages['zh-CN']).toBe('中文（简体）');
      expect(languages['en']).toBe('English');
      expect(languages['ja']).toBe('日本語');
      expect(languages['ko']).toBe('한국어');
    });

    test('应该包含翻译风格配置', () => {
      expect(translationService.translationStyles).toHaveProperty('standard');
      expect(translationService.translationStyles).toHaveProperty('formal');
      expect(translationService.translationStyles).toHaveProperty('casual');
      expect(translationService.translationStyles).toHaveProperty('technical');
    });
  });

  describe('文本翻译功能', () => {
    beforeEach(() => {
      mockOpenAIClient.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: '你好，世界！'
            },
            finish_reason: 'stop'
          }
        ],
        usage: {
          total_tokens: 20
        }
      });
      
      mockStorageService.getCache.mockResolvedValue(null); // 无缓存
    });

    test('应该成功翻译有效文本', async () => {
      const result = await translationService.translate('Hello, world!');
      
      expect(result.originalText).toBe('Hello, world!');
      expect(result.translatedText).toBe('你好，世界！');
      expect(result.sourceLang).toBe('en');
      expect(result.targetLang).toBe('zh-CN');
      expect(result.fromCache).toBe(false);
      expect(result.tokensUsed).toBe(20);
      expect(result.processingTime).toBeGreaterThan(0);
    });

    test('应该验证输入文本', async () => {
      const invalidInputs = [
        null,
        undefined,
        '',
        '   ',
        123,
        {}
      ];

      for (const input of invalidInputs) {
        await expect(translationService.translate(input))
          .rejects.toThrow('翻译文本不能为空');
      }
    });

    test('应该检查文本长度限制', async () => {
      const longText = 'a'.repeat(3000); // 超过maxTextLength(2000)
      
      await expect(translationService.translate(longText))
        .rejects.toThrow('文本长度超过限制');
    });

    test('应该在源语言和目标语言相同时直接返回', async () => {
      const result = await translationService.translate('你好', {
        sourceLang: 'zh-CN',
        targetLang: 'zh-CN'
      });
      
      expect(result.originalText).toBe('你好');
      expect(result.translatedText).toBe('你好');
      expect(result.tokensUsed).toBe(0);
      expect(mockOpenAIClient.chatCompletion).not.toHaveBeenCalled();
    });

    test('应该应用自定义翻译选项', async () => {
      const customOptions = {
        targetLang: 'ja',
        style: 'formal',
        model: 'gpt-4'
      };

      await translationService.translate('Hello', customOptions);
      
      expect(mockOpenAIClient.chatCompletion).toHaveBeenCalledWith(
        expect.any(Array),
        expect.objectContaining({
          model: 'gpt-4',
          temperature: 0.2 // formal风格的温度
        })
      );
    });

    test('应该处理API调用失败', async () => {
      mockOpenAIClient.chatCompletion.mockRejectedValue(new Error('API调用失败'));
      
      await expect(translationService.translate('Hello'))
        .rejects.toThrow('翻译API调用失败');
      
      expect(translationService.stats.failedTranslations).toBe(1);
    });
  });

  describe('语言检测功能', () => {
    test('应该正确检测中文', async () => {
      const lang = await translationService.detectLanguage('你好世界');
      expect(lang).toBe('zh-CN');
    });

    test('应该正确检测英文', async () => {
      const lang = await translationService.detectLanguage('Hello world');
      expect(lang).toBe('en');
    });

    test('应该正确检测日文', async () => {
      const lang = await translationService.detectLanguage('こんにちは');
      expect(lang).toBe('ja');
    });

    test('应该正确检测韩文', async () => {
      const lang = await translationService.detectLanguage('안녕하세요');
      expect(lang).toBe('ko');
    });

    test('应该正确检测俄文', async () => {
      const lang = await translationService.detectLanguage('Привет мир');
      expect(lang).toBe('ru');
    });

    test('应该默认返回英文对于无法识别的文本', async () => {
      const lang = await translationService.detectLanguage('12345!@#$%');
      expect(lang).toBe('en');
    });
  });

  describe('缓存功能', () => {
    test('应该使用缓存的翻译结果', async () => {
      const cachedResult = {
        originalText: 'Hello',
        translatedText: '你好',
        sourceLang: 'en',
        targetLang: 'zh-CN',
        tokensUsed: 15,
        confidence: 0.9,
        timestamp: Date.now()
      };

      mockStorageService.getCache.mockResolvedValue(cachedResult);
      
      const result = await translationService.translate('Hello');
      
      expect(result.fromCache).toBe(true);
      expect(result.translatedText).toBe('你好');
      expect(mockOpenAIClient.chatCompletion).not.toHaveBeenCalled();
      expect(translationService.stats.cachedTranslations).toBe(1);
    });

    test('应该缓存新的翻译结果', async () => {
      mockStorageService.getCache.mockResolvedValue(null); // 无缓存
      
      await translationService.translate('Hello');
      
      expect(mockStorageService.setCache).toHaveBeenCalledWith(
        expect.any(String), // cache key
        expect.objectContaining({
          originalText: 'Hello',
          translatedText: '你好，世界！',
          sourceLang: 'en',
          targetLang: 'zh-CN'
        }),
        expect.any(Number) // expiry
      );
    });

    test('应该生成正确的缓存键', () => {
      const key1 = translationService.generateCacheKey('Hello', {
        sourceLang: 'en',
        targetLang: 'zh-CN',
        style: 'standard'
      });
      
      const key2 = translationService.generateCacheKey('Hello', {
        sourceLang: 'en',
        targetLang: 'ja',
        style: 'standard'
      });
      
      expect(key1).toMatch(/^trans_[a-f0-9]+$/);
      expect(key2).toMatch(/^trans_[a-f0-9]+$/);
      expect(key1).not.toBe(key2); // 不同选项应该生成不同的键
    });

    test('应该正确验证缓存有效性', () => {
      const validCache = {
        translatedText: '你好',
        timestamp: Date.now() - 1000 // 1秒前
      };
      
      const invalidCache1 = {
        // 缺少translatedText
        timestamp: Date.now()
      };
      
      const invalidCache2 = {
        translatedText: '你好',
        timestamp: Date.now() - (8 * 24 * 60 * 60 * 1000) // 8天前
      };
      
      expect(translationService.isCacheValid(validCache)).toBe(true);
      expect(translationService.isCacheValid(invalidCache1)).toBe(false);
      expect(translationService.isCacheValid(invalidCache2)).toBe(false);
    });
  });

  describe('批量翻译功能', () => {
    beforeEach(() => {
      // Mock每次调用返回不同结果
      mockOpenAIClient.chatCompletion
        .mockResolvedValueOnce({
          choices: [{ message: { content: '你好' } }],
          usage: { total_tokens: 10 }
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: '世界' } }],
          usage: { total_tokens: 10 }
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: '再见' } }],
          usage: { total_tokens: 10 }
        });
      
      mockStorageService.getCache.mockResolvedValue(null);
    });

    test('应该成功进行批量翻译', async () => {
      const texts = ['Hello', 'World', 'Goodbye'];
      
      const results = await translationService.translateBatch(texts);
      
      expect(results).toHaveLength(3);
      expect(results[0].translatedText).toBe('你好');
      expect(results[1].translatedText).toBe('世界');
      expect(results[2].translatedText).toBe('再见');
      expect(mockOpenAIClient.chatCompletion).toHaveBeenCalledTimes(3);
    });

    test('应该验证批量翻译输入', async () => {
      const invalidInputs = [
        null,
        undefined,
        'not an array',
        [],
        123
      ];

      for (const input of invalidInputs) {
        await expect(translationService.translateBatch(input))
          .rejects.toThrow('批量翻译文本数组不能为空');
      }
    });

    test('应该处理批量翻译中的错误', async () => {
      mockOpenAIClient.chatCompletion
        .mockResolvedValueOnce({
          choices: [{ message: { content: '你好' } }],
          usage: { total_tokens: 10 }
        })
        .mockRejectedValueOnce(new Error('API失败'))
        .mockResolvedValueOnce({
          choices: [{ message: { content: '再见' } }],
          usage: { total_tokens: 10 }
        });

      const texts = ['Hello', 'Error', 'Goodbye'];
      const results = await translationService.translateBatch(texts);
      
      expect(results).toHaveLength(3);
      expect(results[0].translatedText).toBe('你好');
      expect(results[1]).toHaveProperty('error');
      expect(results[2].translatedText).toBe('再见');
    });

    test('应该支持自定义批量大小', async () => {
      const texts = ['1', '2', '3', '4', '5'];
      
      // Mock延迟函数
      translationService.sleep = jest.fn().mockResolvedValue();
      
      await translationService.translateBatch(texts, { batchSize: 2 });
      
      // 应该分3批处理：2,2,1
      expect(translationService.sleep).toHaveBeenCalledTimes(2); // 2次批次间延迟
    });
  });

  describe('翻译历史管理', () => {
    test('应该获取翻译历史', async () => {
      const mockCacheData = {
        'cache_trans_abc123': {
          originalText: 'Hello',
          translatedText: '你好',
          timestamp: Date.now() - 1000,
          sourceLang: 'en',
          targetLang: 'zh-CN'
        },
        'cache_trans_def456': {
          originalText: 'World',
          translatedText: '世界',
          timestamp: Date.now() - 2000,
          sourceLang: 'en',
          targetLang: 'zh-CN'
        },
        'config': { apiKey: 'sk-test' } // 非翻译缓存
      };

      mockStorageService.getAll.mockResolvedValue(mockCacheData);
      
      const history = await translationService.getTranslationHistory(10);
      
      expect(history).toHaveLength(2);
      expect(history[0].originalText).toBe('Hello'); // 应该按时间戳降序
      expect(history[1].originalText).toBe('World');
    });

    test('应该限制历史记录数量', async () => {
      const mockData = {};
      for (let i = 0; i < 100; i++) {
        mockData[`cache_trans_${i}`] = {
          originalText: `Text ${i}`,
          translatedText: `翻译 ${i}`,
          timestamp: Date.now() - i * 1000
        };
      }

      mockStorageService.getAll.mockResolvedValue(mockData);
      
      const history = await translationService.getTranslationHistory(20);
      
      expect(history).toHaveLength(20);
    });

    test('应该清空翻译历史', async () => {
      const mockData = {
        'cache_trans_abc123': { text: 'test1' },
        'cache_trans_def456': { text: 'test2' },
        'config': { apiKey: 'sk-test' }
      };

      mockStorageService.getAll.mockResolvedValue(mockData);
      
      const result = await translationService.clearTranslationHistory();
      
      expect(result.cleared).toBe(2);
      expect(mockStorageService.deleteMultiple).toHaveBeenCalledWith([
        'cache_trans_abc123',
        'cache_trans_def456'
      ]);
    });
  });

  describe('统计信息管理', () => {
    test('应该正确更新统计信息', () => {
      const text = 'Hello world';
      const result = { tokensUsed: 25 };
      const processingTime = 1500;
      
      translationService.updateStats(text, result, processingTime);
      
      const stats = translationService.getStats();
      expect(stats.totalTranslations).toBe(1);
      expect(stats.totalCharacters).toBe(11);
      expect(stats.tokensUsed).toBe(25);
      expect(stats.averageTime).toBe(1500);
    });

    test('应该正确计算平均处理时间', () => {
      // 第一次翻译
      translationService.updateStats('Hello', { tokensUsed: 10 }, 1000);
      expect(translationService.stats.averageTime).toBe(1000);
      
      // 第二次翻译
      translationService.updateStats('World', { tokensUsed: 15 }, 2000);
      expect(translationService.stats.averageTime).toBe(1500); // (1000 + 2000) / 2
    });

    test('应该支持重置统计信息', () => {
      translationService.stats.totalTranslations = 5;
      translationService.stats.totalCharacters = 100;
      translationService.stats.tokensUsed = 200;
      
      translationService.resetStats();
      
      expect(translationService.stats.totalTranslations).toBe(0);
      expect(translationService.stats.totalCharacters).toBe(0);
      expect(translationService.stats.tokensUsed).toBe(0);
    });
  });

  describe('配置验证', () => {
    test('应该验证完整的配置', async () => {
      mockOpenAIClient.validateApiKey.mockResolvedValue({
        valid: true,
        models: ['gpt-3.5-turbo', 'gpt-4']
      });

      mockConfigManager.getConfig.mockResolvedValue({
        apiKey: 'sk-valid123',
        apiModel: 'gpt-3.5-turbo',
        defaultTargetLang: 'zh-CN'
      });

      const result = await translationService.validateConfiguration();
      
      expect(result.valid).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    test('应该检测缺失的API密钥', async () => {
      mockConfigManager.getConfig.mockResolvedValue({
        apiKey: null,
        apiModel: 'gpt-3.5-turbo',
        defaultTargetLang: 'zh-CN'
      });

      const result = await translationService.validateConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.issues).toContainEqual(
        expect.objectContaining({
          type: 'error',
          message: '未设置OpenAI API密钥'
        })
      );
    });

    test('应该检测无效的API密钥', async () => {
      mockOpenAIClient.validateApiKey.mockResolvedValue({
        valid: false,
        error: 'Invalid API key'
      });

      mockConfigManager.getConfig.mockResolvedValue({
        apiKey: 'sk-invalid123',
        apiModel: 'gpt-3.5-turbo',
        defaultTargetLang: 'zh-CN'
      });

      const result = await translationService.validateConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.issues).toContainEqual(
        expect.objectContaining({
          type: 'error',
          message: 'API密钥验证失败: Invalid API key'
        })
      );
    });

    test('应该检测不支持的模型', async () => {
      mockOpenAIClient.validateApiKey.mockResolvedValue({ valid: true });

      mockConfigManager.getConfig.mockResolvedValue({
        apiKey: 'sk-valid123',
        apiModel: 'unsupported-model',
        defaultTargetLang: 'zh-CN'
      });

      const result = await translationService.validateConfiguration();
      
      expect(result.issues).toContainEqual(
        expect.objectContaining({
          type: 'warning',
          message: '模型 unsupported-model 可能不支持'
        })
      );
    });

    test('应该检测不支持的目标语言', async () => {
      mockOpenAIClient.validateApiKey.mockResolvedValue({ valid: true });

      mockConfigManager.getConfig.mockResolvedValue({
        apiKey: 'sk-valid123',
        apiModel: 'gpt-3.5-turbo',
        defaultTargetLang: 'unsupported-lang'
      });

      const result = await translationService.validateConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.issues).toContainEqual(
        expect.objectContaining({
          type: 'error',
          message: '不支持的目标语言: unsupported-lang'
        })
      );
    });
  });

  describe('响应处理', () => {
    test('应该正确提取翻译结果', () => {
      const response = {
        choices: [
          {
            message: {
              content: '你好，世界！'
            }
          }
        ]
      };

      const result = translationService.extractTranslationFromResponse(response);
      expect(result).toBe('你好，世界！');
    });

    test('应该清理响应中的多余内容', () => {
      const responses = [
        { choices: [{ message: { content: '翻译：你好' } }] },
        { choices: [{ message: { content: 'Translation: Hello' } }] },
        { choices: [{ message: { content: '翻译: 你好' } }] }
      ];

      responses.forEach(response => {
        const result = translationService.extractTranslationFromResponse(response);
        expect(result).not.toMatch(/^(翻译|Translation)[：:]?\s*/);
      });
    });

    test('应该处理无效的API响应', () => {
      const invalidResponses = [
        {},
        { choices: [] },
        { choices: [{}] },
        { choices: [{ message: {} }] }
      ];

      invalidResponses.forEach(response => {
        expect(() => {
          translationService.extractTranslationFromResponse(response);
        }).toThrow();
      });
    });

    test('应该计算翻译置信度', () => {
      const response = {
        choices: [
          {
            message: { content: '你好，世界！' },
            finish_reason: 'stop'
          }
        ]
      };

      const confidence = translationService.calculateConfidence(
        response,
        'Hello, world!',
        '你好，世界！'
      );

      expect(confidence).toBeGreaterThan(0.8);
      expect(confidence).toBeLessThanOrEqual(1.0);
    });

    test('应该根据不同因素调整置信度', () => {
      // 正常完成
      const normalResponse = {
        choices: [{ finish_reason: 'stop' }]
      };
      const normalConfidence = translationService.calculateConfidence(
        normalResponse,
        'Hello',
        '你好'
      );

      // 长度截断
      const truncatedResponse = {
        choices: [{ finish_reason: 'length' }]
      };
      const truncatedConfidence = translationService.calculateConfidence(
        truncatedResponse,
        'Hello',
        '你好'
      );

      expect(normalConfidence).toBeGreaterThan(truncatedConfidence);
    });
  });

  describe('辅助工具方法', () => {
    test('simpleHash应该生成一致的哈希值', () => {
      const text = 'test string';
      
      const hash1 = translationService.simpleHash(text);
      const hash2 = translationService.simpleHash(text);
      
      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[a-f0-9]+$/); // 十六进制字符串
    });

    test('simpleHash应该为不同输入生成不同哈希值', () => {
      const hash1 = translationService.simpleHash('string1');
      const hash2 = translationService.simpleHash('string2');
      
      expect(hash1).not.toBe(hash2);
    });

    test('sleep应该正确延迟执行', async () => {
      const startTime = Date.now();
      await translationService.sleep(100);
      const endTime = Date.now();
      
      expect(endTime - startTime).toBeGreaterThanOrEqual(90);
    });
  });

  describe('系统提示构建', () => {
    test('应该构建正确的系统提示', () => {
      const systemPrompt = translationService.buildSystemPrompt(
        'English',
        '中文（简体）',
        '请提供准确、自然的翻译'
      );

      expect(systemPrompt).toContain('English');
      expect(systemPrompt).toContain('中文（简体）');
      expect(systemPrompt).toContain('请提供准确、自然的翻译');
      expect(systemPrompt).toContain('翻译专家');
    });

    test('应该构建简洁的用户消息', () => {
      const userMessage = translationService.buildUserMessage(
        'Hello, world!',
        'English',
        '中文（简体）'
      );

      expect(userMessage).toBe('Hello, world!');
    });
  });
});