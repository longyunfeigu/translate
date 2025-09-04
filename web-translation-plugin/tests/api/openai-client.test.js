// OpenAI API Client Unit Tests
// 测试OpenAI API客户端的各项功能

/**
 * Mock fetch函数
 */
global.fetch = jest.fn();

/**
 * Mock chrome API
 */
global.chrome = {
  runtime: {
    lastError: null
  }
};

// 导入被测试的类
const { OpenAIClient, APIError, TimeoutError, NetworkError } = require('../../src/api/openai-client');

describe('OpenAI API Client Tests', () => {
  let client;
  
  beforeEach(() => {
    jest.clearAllMocks();
    client = new OpenAIClient({
      debug: false,
      timeout: 5000,
      maxRetries: 2,
      retryDelay: 100
    });
  });
  
  afterEach(() => {
    if (client) {
      client.destroy();
    }
  });

  describe('构造函数和初始化', () => {
    test('应该正确初始化默认配置', () => {
      const defaultClient = new OpenAIClient();
      
      expect(defaultClient.config.baseURL).toBe('https://api.openai.com/v1');
      expect(defaultClient.config.defaultModel).toBe('gpt-3.5-turbo');
      expect(defaultClient.config.timeout).toBe(30000);
      expect(defaultClient.config.maxRetries).toBe(3);
      expect(defaultClient.config.retryDelay).toBe(1000);
      expect(defaultClient.config.apiKey).toBeNull();
      expect(defaultClient.config.debug).toBe(false);
    });

    test('应该正确应用自定义配置', () => {
      const customConfig = {
        baseURL: 'https://custom-api.openai.com/v1',
        defaultModel: 'gpt-4',
        timeout: 10000,
        maxRetries: 5,
        retryDelay: 2000,
        apiKey: 'sk-test123',
        debug: true
      };
      
      const customClient = new OpenAIClient(customConfig);
      
      expect(customClient.config.baseURL).toBe(customConfig.baseURL);
      expect(customClient.config.defaultModel).toBe(customConfig.defaultModel);
      expect(customClient.config.timeout).toBe(customConfig.timeout);
      expect(customClient.config.maxRetries).toBe(customConfig.maxRetries);
      expect(customClient.config.retryDelay).toBe(customConfig.retryDelay);
      expect(customClient.config.apiKey).toBe(customConfig.apiKey);
      expect(customClient.config.debug).toBe(customConfig.debug);
    });

    test('应该初始化统计信息', () => {
      expect(client.stats.totalRequests).toBe(0);
      expect(client.stats.successfulRequests).toBe(0);
      expect(client.stats.failedRequests).toBe(0);
      expect(client.stats.retries).toBe(0);
      expect(client.stats.totalTokensUsed).toBe(0);
      expect(client.stats.lastRequestTime).toBeNull();
    });
  });

  describe('API密钥管理', () => {
    test('setApiKey应该设置有效的API密钥', () => {
      const validKey = 'sk-1234567890abcdef';
      client.setApiKey(validKey);
      expect(client.getApiKey()).toBe(validKey);
    });

    test('setApiKey应该拒绝无效的API密钥格式', () => {
      const invalidKeys = [
        null,
        undefined,
        '',
        'invalid-key',
        123,
        'pk-1234567890abcdef'
      ];

      invalidKeys.forEach(key => {
        expect(() => {
          client.setApiKey(key);
        }).toThrow('无效的OpenAI API密钥格式');
      });
    });

    test('validateApiKey应该验证有效的API密钥', async () => {
      const validKey = 'sk-valid123';
      
      // Mock成功响应
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { id: 'gpt-3.5-turbo' },
            { id: 'gpt-4' }
          ]
        })
      });

      const result = await client.validateApiKey(validKey);
      
      expect(result.valid).toBe(true);
      expect(result.models).toContain('gpt-3.5-turbo');
      expect(result.models).toContain('gpt-4');
    });

    test('validateApiKey应该处理无效的API密钥', async () => {
      const invalidKey = 'sk-invalid123';
      
      // Mock 401响应
      fetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({
          error: {
            message: 'Invalid API key',
            type: 'invalid_request_error',
            code: 'invalid_api_key'
          }
        })
      });

      const result = await client.validateApiKey(invalidKey);
      
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.status).toBe(401);
    });

    test('validateApiKey应该在未设置API密钥时抛出错误', async () => {
      await expect(client.validateApiKey()).rejects.toThrow('未设置API密钥');
    });
  });

  describe('聊天完成请求', () => {
    beforeEach(() => {
      client.setApiKey('sk-test123');
    });

    test('chatCompletion应该成功处理有效的消息', async () => {
      const messages = [
        { role: 'user', content: 'Hello, world!' }
      ];
      
      const mockResponse = {
        choices: [
          {
            message: {
              content: '你好，世界！'
            },
            finish_reason: 'stop'
          }
        ],
        usage: {
          total_tokens: 20,
          prompt_tokens: 10,
          completion_tokens: 10
        }
      };

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse
      });

      const result = await client.chatCompletion(messages);
      
      expect(result).toEqual(mockResponse);
      expect(client.stats.successfulRequests).toBe(1);
      expect(client.stats.totalTokensUsed).toBe(20);
    });

    test('chatCompletion应该验证消息格式', async () => {
      const invalidMessages = [
        [],
        [{ role: 'user' }], // 缺少content
        [{ content: 'Hello' }], // 缺少role
        [{ role: 'invalid', content: 'Hello' }] // 无效角色
      ];

      for (const messages of invalidMessages) {
        await expect(client.chatCompletion(messages)).rejects.toThrow();
      }
    });

    test('chatCompletion应该处理API错误响应', async () => {
      const messages = [
        { role: 'user', content: 'Hello' }
      ];

      fetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          error: {
            message: 'Invalid request',
            type: 'invalid_request_error'
          }
        })
      });

      await expect(client.chatCompletion(messages)).rejects.toThrow('翻译API调用失败');
      expect(client.stats.failedRequests).toBe(1);
    });

    test('chatCompletion应该应用自定义选项', async () => {
      const messages = [
        { role: 'user', content: 'Hello' }
      ];
      
      const options = {
        model: 'gpt-4',
        temperature: 0.5,
        maxTokens: 1000
      };

      fetch.mockImplementationOnce((url, requestOptions) => {
        const body = JSON.parse(requestOptions.body);
        expect(body.model).toBe('gpt-4');
        expect(body.temperature).toBe(0.5);
        expect(body.max_tokens).toBe(1000);
        
        return Promise.resolve({
          ok: true,
          json: async () => ({
            choices: [{ message: { content: 'Response' } }],
            usage: { total_tokens: 15 }
          })
        });
      });

      await client.chatCompletion(messages, options);
    });
  });

  describe('HTTP请求处理', () => {
    beforeEach(() => {
      client.setApiKey('sk-test123');
    });

    test('makeRequest应该正确处理GET请求', async () => {
      const expectedResponse = { data: 'test' };
      
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => expectedResponse
      });

      const result = await client.makeRequest('GET', '/test', null, { skipQueue: true });
      
      expect(result).toEqual(expectedResponse);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/test',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'Authorization': 'Bearer sk-test123',
            'User-Agent': 'WebTranslationPlugin/1.0'
          })
        })
      );
    });

    test('makeRequest应该正确处理POST请求', async () => {
      const requestBody = { test: 'data' };
      const expectedResponse = { success: true };
      
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => expectedResponse
      });

      const result = await client.makeRequest('POST', '/test', requestBody, { skipQueue: true });
      
      expect(result).toEqual(expectedResponse);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/test',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(requestBody),
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Authorization': 'Bearer sk-test123'
          })
        })
      );
    });

    test('makeRequest应该在未设置API密钥时抛出错误', async () => {
      const clientWithoutKey = new OpenAIClient();
      
      await expect(
        clientWithoutKey.makeRequest('GET', '/test', null, { skipQueue: true })
      ).rejects.toThrow('未设置API密钥');
    });
  });

  describe('错误处理和重试机制', () => {
    beforeEach(() => {
      client.setApiKey('sk-test123');
    });

    test('应该处理网络错误并重试', async () => {
      // 前两次失败，第三次成功
      fetch
        .mockRejectedValueOnce(new TypeError('Network error'))
        .mockRejectedValueOnce(new TypeError('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true })
        });

      const result = await client.makeRequest('GET', '/test', null, { skipQueue: true });
      
      expect(result).toEqual({ success: true });
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(client.stats.retries).toBe(2);
    });

    test('应该处理超时错误', async () => {
      const shortTimeoutClient = new OpenAIClient({ timeout: 100 });
      shortTimeoutClient.setApiKey('sk-test123');

      // Mock一个永远不resolve的Promise来模拟超时
      fetch.mockImplementationOnce(() => new Promise(() => {}));

      await expect(
        shortTimeoutClient.makeRequest('GET', '/test', null, { skipQueue: true })
      ).rejects.toThrow(TimeoutError);
    });

    test('应该处理429频率限制错误并重试', async () => {
      // Mock 429响应，然后成功响应
      fetch
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          headers: new Map([['Retry-After', '1']]),
          json: async () => ({
            error: { message: 'Rate limit exceeded', type: 'rate_limit_error' }
          })
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true })
        });

      const result = await client.makeRequest('GET', '/test', null, { skipQueue: true });
      
      expect(result).toEqual({ success: true });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(client.stats.retries).toBe(1);
    });

    test('应该处理500服务器错误并重试', async () => {
      // Mock 500响应，然后成功响应
      fetch
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: async () => ({
            error: { message: 'Internal server error' }
          })
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true })
        });

      const result = await client.makeRequest('GET', '/test', null, { skipQueue: true });
      
      expect(result).toEqual({ success: true });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    test('应该正确处理401认证错误（不重试）', async () => {
      fetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({
          error: { message: 'Invalid API key', code: 'invalid_api_key' }
        })
      });

      await expect(
        client.makeRequest('GET', '/test', null, { skipQueue: true })
      ).rejects.toThrow(APIError);
      
      expect(fetch).toHaveBeenCalledTimes(1); // 不应该重试
    });
  });

  describe('请求队列管理', () => {
    beforeEach(() => {
      client.setApiKey('sk-test123');
    });

    test('应该将请求添加到队列并按顺序处理', async () => {
      const responses = [
        { result: 'first' },
        { result: 'second' },
        { result: 'third' }
      ];

      // Mock按顺序返回响应
      fetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => responses[0]
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => responses[1]
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => responses[2]
        });

      // 同时发起多个请求
      const promises = [
        client.makeRequest('GET', '/test1'),
        client.makeRequest('GET', '/test2'),
        client.makeRequest('GET', '/test3')
      ];

      const results = await Promise.all(promises);
      
      expect(results).toEqual(responses);
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    test('应该正确处理队列中的错误', async () => {
      fetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true })
        })
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true })
        });

      const promises = [
        client.makeRequest('GET', '/test1'),
        client.makeRequest('GET', '/test2'),
        client.makeRequest('GET', '/test3')
      ];

      const results = await Promise.allSettled(promises);
      
      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('rejected');
      expect(results[2].status).toBe('fulfilled');
    });
  });

  describe('统计信息和监控', () => {
    beforeEach(() => {
      client.setApiKey('sk-test123');
    });

    test('应该正确更新请求统计信息', async () => {
      fetch.mockResolvedValue({
        ok: true,
        json: async () => ({ usage: { total_tokens: 100 } })
      });

      await client.makeRequest('GET', '/test', null, { skipQueue: true });
      
      const stats = client.getStats();
      expect(stats.totalRequests).toBe(1);
      expect(stats.successfulRequests).toBe(1);
      expect(stats.failedRequests).toBe(0);
      expect(stats.successRate).toBe(100);
    });

    test('应该正确计算成功率', async () => {
      // 一次成功，一次失败
      fetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true })
        })
        .mockRejectedValueOnce(new Error('Network error'));

      await client.makeRequest('GET', '/test1', null, { skipQueue: true });
      
      try {
        await client.makeRequest('GET', '/test2', null, { skipQueue: true, maxRetries: 0 });
      } catch (e) {
        // 忽略错误
      }
      
      const stats = client.getStats();
      expect(stats.totalRequests).toBe(2);
      expect(stats.successfulRequests).toBe(1);
      expect(stats.failedRequests).toBe(1);
      expect(stats.successRate).toBe(50);
    });

    test('应该支持重置统计信息', () => {
      client.stats.totalRequests = 10;
      client.stats.successfulRequests = 8;
      client.stats.failedRequests = 2;
      
      client.resetStats();
      
      expect(client.stats.totalRequests).toBe(0);
      expect(client.stats.successfulRequests).toBe(0);
      expect(client.stats.failedRequests).toBe(0);
    });
  });

  describe('错误回调和事件处理', () => {
    beforeEach(() => {
      client.setApiKey('sk-test123');
    });

    test('应该触发错误回调', async () => {
      const errorCallback = jest.fn();
      client.onError(errorCallback);

      fetch.mockRejectedValueOnce(new Error('Test error'));

      try {
        await client.makeRequest('GET', '/test', null, { skipQueue: true, maxRetries: 0 });
      } catch (e) {
        // 忽略错误
      }

      expect(errorCallback).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          totalRequests: expect.any(Number),
          failedRequests: expect.any(Number)
        })
      );
    });

    test('应该支持移除错误回调', async () => {
      const errorCallback = jest.fn();
      const removeCallback = client.onError(errorCallback);
      
      removeCallback();

      fetch.mockRejectedValueOnce(new Error('Test error'));

      try {
        await client.makeRequest('GET', '/test', null, { skipQueue: true, maxRetries: 0 });
      } catch (e) {
        // 忽略错误
      }

      expect(errorCallback).not.toHaveBeenCalled();
    });
  });

  describe('资源清理', () => {
    test('destroy应该清理所有资源', () => {
      // 添加一些请求到队列
      client.requestQueue.push(
        { resolve: jest.fn(), reject: jest.fn() },
        { resolve: jest.fn(), reject: jest.fn() }
      );
      
      // 添加错误回调
      const errorCallback = jest.fn();
      client.onError(errorCallback);
      
      // 设置处理状态
      client.isProcessingQueue = true;
      client.rateLimitDelay = 1000;

      client.destroy();
      
      expect(client.requestQueue).toHaveLength(0);
      expect(client.errorCallbacks.size).toBe(0);
      expect(client.isProcessingQueue).toBe(false);
      expect(client.rateLimitDelay).toBe(0);
    });

    test('destroy应该拒绝队列中的所有请求', () => {
      const mockReject = jest.fn();
      client.requestQueue.push({ reject: mockReject });
      
      client.destroy();
      
      expect(mockReject).toHaveBeenCalledWith(new Error('客户端已销毁'));
    });
  });

  describe('辅助工具方法', () => {
    test('sleep应该正确延迟执行', async () => {
      const startTime = Date.now();
      await client.sleep(100);
      const endTime = Date.now();
      
      expect(endTime - startTime).toBeGreaterThanOrEqual(90); // 允许一些时间误差
    });

    test('parseErrorMessage应该返回用户友好的错误消息', () => {
      const testCases = [
        { error: new APIError('', 400), expected: '请求参数错误' },
        { error: new APIError('', 401), expected: 'API密钥无效或已过期' },
        { error: new APIError('', 429), expected: 'API调用频率过高，请稍后重试' },
        { error: new APIError('', 500), expected: 'OpenAI服务暂时不可用，请稍后重试' },
        { error: new TimeoutError('Timeout'), expected: '请求超时，请检查网络连接' },
        { error: new NetworkError('Network'), expected: '网络连接错误，请检查网络状态' },
        { error: new Error('Generic error'), expected: 'Generic error' }
      ];

      testCases.forEach(({ error, expected }) => {
        expect(client.parseErrorMessage(error)).toBe(expected);
      });
    });

    test('calculateRetryDelay应该计算正确的重试延迟', () => {
      const delay1 = client.calculateRetryDelay(0);
      const delay2 = client.calculateRetryDelay(1);
      const delay3 = client.calculateRetryDelay(2);
      
      expect(delay2).toBeGreaterThan(delay1);
      expect(delay3).toBeGreaterThan(delay2);
      
      // 应该在合理范围内
      expect(delay1).toBeGreaterThanOrEqual(100); // 基础延迟 + 抖动
      expect(delay1).toBeLessThan(2000);
    });

    test('calculateRetryDelay应该尊重Retry-After头', () => {
      const headers = new Map([['Retry-After', '5']]);
      const delay = client.calculateRetryDelay(0, headers);
      
      expect(delay).toBe(5000); // 5秒转换为毫秒
    });
  });
});