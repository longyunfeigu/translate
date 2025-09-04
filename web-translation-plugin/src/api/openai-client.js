// Web Translation Plugin - OpenAI API Client
// OpenAI API封装类，处理API调用、错误管理和响应处理

/**
 * OpenAI API客户端类
 * 封装OpenAI API调用逻辑，提供可靠的API请求能力
 */
class OpenAIClient {
  constructor(config = {}) {
    this.config = {
      // API基础URL
      baseURL: 'https://api.openai.com/v1',
      // 默认模型
      defaultModel: 'gpt-3.5-turbo',
      // 请求超时（毫秒）
      timeout: 30000,
      // 最大重试次数
      maxRetries: 3,
      // 重试延迟（毫秒）
      retryDelay: 1000,
      // 最大重试延迟（毫秒）
      maxRetryDelay: 8000,
      // API密钥
      apiKey: null,
      // 调试模式
      debug: false,
      ...config
    };

    // API端点
    this.endpoints = {
      chat: '/chat/completions',
      models: '/models'
    };

    // 请求统计
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      retries: 0,
      totalTokensUsed: 0,
      lastRequestTime: null
    };

    // 请求队列和频率控制
    this.requestQueue = [];
    this.isProcessingQueue = false;
    this.rateLimitDelay = 0;
    
    // 错误回调
    this.errorCallbacks = new Set();
  }

  /**
   * 设置API密钥
   */
  setApiKey(apiKey) {
    if (!apiKey || typeof apiKey !== 'string' || !apiKey.startsWith('sk-')) {
      throw new Error('无效的OpenAI API密钥格式');
    }
    this.config.apiKey = apiKey;
  }

  /**
   * 获取API密钥
   */
  getApiKey() {
    return this.config.apiKey;
  }

  /**
   * 验证API密钥是否有效
   */
  async validateApiKey(apiKey = null) {
    const keyToValidate = apiKey || this.config.apiKey;
    
    if (!keyToValidate) {
      throw new Error('未设置API密钥');
    }

    try {
      // 通过获取模型列表来验证API密钥
      const response = await this.makeRequest('GET', this.endpoints.models, null, {
        timeout: 10000, // 验证时使用较短超时
        skipQueue: true // 跳过队列直接验证
      });

      return {
        valid: true,
        models: response.data?.map(model => model.id) || []
      };
    } catch (error) {
      const errorMessage = this.parseErrorMessage(error);
      return {
        valid: false,
        error: errorMessage,
        status: error.status
      };
    }
  }

  /**
   * 发送聊天完成请求
   */
  async chatCompletion(messages, options = {}) {
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new Error('消息列表不能为空');
    }

    // 验证消息格式
    messages.forEach((msg, index) => {
      if (!msg.role || !msg.content) {
        throw new Error(`消息格式错误 (索引 ${index}): 需要role和content字段`);
      }
      if (!['system', 'user', 'assistant'].includes(msg.role)) {
        throw new Error(`无效的消息角色 (索引 ${index}): ${msg.role}`);
      }
    });

    const payload = {
      model: options.model || this.config.defaultModel,
      messages: messages,
      max_tokens: options.maxTokens || 1000,
      temperature: options.temperature || 0.3,
      top_p: options.topP || 1.0,
      frequency_penalty: options.frequencyPenalty || 0,
      presence_penalty: options.presencePenalty || 0,
      stream: false, // 目前不支持流式响应
      ...options.additionalParams
    };

    // 移除undefined的字段
    Object.keys(payload).forEach(key => {
      if (payload[key] === undefined) {
        delete payload[key];
      }
    });

    try {
      const response = await this.makeRequest('POST', this.endpoints.chat, payload, options);
      
      // 记录token使用量
      if (response.usage) {
        this.stats.totalTokensUsed += response.usage.total_tokens;
      }

      return response;
    } catch (error) {
      this.logError('聊天完成请求失败', error);
      throw error;
    }
  }

  /**
   * 执行HTTP请求
   */
  async makeRequest(method, endpoint, body = null, options = {}) {
    if (!this.config.apiKey) {
      throw new Error('未设置API密钥');
    }

    const requestOptions = {
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`,
        'User-Agent': 'WebTranslationPlugin/1.0'
      },
      ...options.fetchOptions
    };

    if (body && method.toUpperCase() !== 'GET') {
      requestOptions.body = JSON.stringify(body);
    }

    const url = `${this.config.baseURL}${endpoint}`;
    const timeout = options.timeout || this.config.timeout;
    const maxRetries = options.maxRetries ?? this.config.maxRetries;
    
    // 如果不跳过队列，添加到请求队列
    if (!options.skipQueue) {
      return this.queueRequest(url, requestOptions, timeout, maxRetries);
    }

    return this.executeRequest(url, requestOptions, timeout, maxRetries);
  }

  /**
   * 将请求添加到队列
   */
  async queueRequest(url, requestOptions, timeout, maxRetries) {
    return new Promise((resolve, reject) => {
      this.requestQueue.push({
        url,
        requestOptions,
        timeout,
        maxRetries,
        resolve,
        reject
      });

      this.processQueue();
    });
  }

  /**
   * 处理请求队列
   */
  async processQueue() {
    if (this.isProcessingQueue || this.requestQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.requestQueue.length > 0) {
      const request = this.requestQueue.shift();

      try {
        // 应用频率限制延迟
        if (this.rateLimitDelay > 0) {
          await this.sleep(this.rateLimitDelay);
          this.rateLimitDelay = 0;
        }

        const response = await this.executeRequest(
          request.url,
          request.requestOptions,
          request.timeout,
          request.maxRetries
        );

        request.resolve(response);
      } catch (error) {
        request.reject(error);
      }

      // 请求间隔，避免过度频繁调用
      await this.sleep(100);
    }

    this.isProcessingQueue = false;
  }

  /**
   * 执行单个HTTP请求（带重试）
   */
  async executeRequest(url, requestOptions, timeout, maxRetries) {
    let lastError;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        this.stats.totalRequests++;
        this.stats.lastRequestTime = Date.now();

        if (this.config.debug) {
          console.log(`OpenAI API请求 (尝试 ${attempt + 1}/${maxRetries + 1}):`, {
            url,
            method: requestOptions.method,
            body: requestOptions.body ? JSON.parse(requestOptions.body) : null
          });
        }

        const response = await this.fetchWithTimeout(url, requestOptions, timeout);
        
        if (!response.ok) {
          const errorData = await this.parseErrorResponse(response);
          throw new APIError(errorData.message, response.status, errorData.code, errorData.type);
        }

        const data = await response.json();
        this.stats.successfulRequests++;

        if (this.config.debug) {
          console.log('OpenAI API响应:', data);
        }

        return data;

      } catch (error) {
        lastError = error;
        this.stats.failedRequests++;

        // 记录重试
        if (attempt < maxRetries) {
          this.stats.retries++;
        }

        // 处理特定错误类型
        if (error instanceof APIError) {
          // 频率限制错误
          if (error.status === 429) {
            const retryDelay = this.calculateRetryDelay(attempt, error.headers);
            this.rateLimitDelay = Math.max(this.rateLimitDelay, retryDelay);
            
            if (attempt < maxRetries) {
              console.warn(`API频率限制，等待 ${retryDelay}ms 后重试...`);
              await this.sleep(retryDelay);
              continue;
            }
          }

          // 服务器错误（5xx）可以重试
          if (error.status >= 500 && attempt < maxRetries) {
            const retryDelay = this.calculateRetryDelay(attempt);
            console.warn(`服务器错误 ${error.status}，等待 ${retryDelay}ms 后重试...`);
            await this.sleep(retryDelay);
            continue;
          }

          // 客户端错误（4xx）除401和429外不应重试
          if (error.status >= 400 && error.status < 500 && error.status !== 429) {
            break;
          }
        }

        // 网络错误或超时可以重试
        if ((error.name === 'NetworkError' || error.name === 'TimeoutError') && attempt < maxRetries) {
          const retryDelay = this.calculateRetryDelay(attempt);
          console.warn(`网络错误，等待 ${retryDelay}ms 后重试...`);
          await this.sleep(retryDelay);
          continue;
        }

        // 其他错误不重试
        break;
      }
    }

    // 通知错误回调
    this.notifyError(lastError);
    throw lastError;
  }

  /**
   * 带超时的fetch请求
   */
  async fetchWithTimeout(url, options, timeout) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      return response;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new TimeoutError(`请求超时 (${timeout}ms)`);
      }
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        throw new NetworkError('网络连接错误');
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 解析错误响应
   */
  async parseErrorResponse(response) {
    try {
      const data = await response.json();
      return {
        message: data.error?.message || `HTTP错误 ${response.status}`,
        code: data.error?.code || null,
        type: data.error?.type || null,
        headers: response.headers
      };
    } catch {
      return {
        message: `HTTP错误 ${response.status}: ${response.statusText}`,
        code: null,
        type: null,
        headers: response.headers
      };
    }
  }

  /**
   * 计算重试延迟（指数退避）
   */
  calculateRetryDelay(attempt, headers = null) {
    // 如果响应头中有重试延迟信息，优先使用
    if (headers) {
      const retryAfter = headers.get('Retry-After');
      if (retryAfter) {
        const delay = parseInt(retryAfter) * 1000; // 转换为毫秒
        return Math.min(delay, this.config.maxRetryDelay);
      }
    }

    // 指数退避：基础延迟 * 2^尝试次数 + 随机抖动
    const baseDelay = this.config.retryDelay;
    const exponentialDelay = baseDelay * Math.pow(2, attempt);
    const jitter = Math.random() * 1000; // 添加0-1秒的随机抖动
    
    return Math.min(exponentialDelay + jitter, this.config.maxRetryDelay);
  }

  /**
   * 解析错误消息
   */
  parseErrorMessage(error) {
    if (error instanceof APIError) {
      switch (error.status) {
        case 400:
          return '请求参数错误';
        case 401:
          return 'API密钥无效或已过期';
        case 403:
          return '访问被拒绝，请检查API密钥权限';
        case 429:
          return 'API调用频率过高，请稍后重试';
        case 500:
        case 502:
        case 503:
        case 504:
          return 'OpenAI服务暂时不可用，请稍后重试';
        default:
          return error.message || '未知API错误';
      }
    }
    
    if (error instanceof TimeoutError) {
      return '请求超时，请检查网络连接';
    }
    
    if (error instanceof NetworkError) {
      return '网络连接错误，请检查网络状态';
    }
    
    return error.message || '未知错误';
  }

  /**
   * 获取请求统计信息
   */
  getStats() {
    return {
      ...this.stats,
      successRate: this.stats.totalRequests > 0 
        ? Math.round((this.stats.successfulRequests / this.stats.totalRequests) * 100)
        : 0,
      queueLength: this.requestQueue.length,
      isProcessing: this.isProcessingQueue
    };
  }

  /**
   * 重置统计信息
   */
  resetStats() {
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      retries: 0,
      totalTokensUsed: 0,
      lastRequestTime: null
    };
  }

  /**
   * 添加错误回调
   */
  onError(callback) {
    if (typeof callback === 'function') {
      this.errorCallbacks.add(callback);
      return () => this.errorCallbacks.delete(callback);
    }
    throw new Error('错误回调必须是一个函数');
  }

  /**
   * 通知错误回调
   */
  notifyError(error) {
    this.errorCallbacks.forEach(callback => {
      try {
        callback(error, this.getStats());
      } catch (err) {
        console.error('错误回调执行失败:', err);
      }
    });
  }

  /**
   * 记录错误日志
   */
  logError(context, error) {
    const errorInfo = {
      context,
      error: {
        message: error.message,
        name: error.name,
        status: error.status,
        stack: error.stack
      },
      timestamp: new Date().toISOString(),
      stats: this.getStats()
    };

    if (this.config.debug) {
      console.error('OpenAI API错误:', errorInfo);
    }
  }

  /**
   * 休眠指定毫秒数
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 清理资源
   */
  destroy() {
    // 清空请求队列
    this.requestQueue.forEach(request => {
      request.reject(new Error('客户端已销毁'));
    });
    this.requestQueue = [];
    
    // 清空回调
    this.errorCallbacks.clear();
    
    // 重置状态
    this.isProcessingQueue = false;
    this.rateLimitDelay = 0;
  }
}

/**
 * API错误类
 */
class APIError extends Error {
  constructor(message, status, code = null, type = null) {
    super(message);
    this.name = 'APIError';
    this.status = status;
    this.code = code;
    this.type = type;
  }
}

/**
 * 超时错误类
 */
class TimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TimeoutError';
  }
}

/**
 * 网络错误类
 */
class NetworkError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NetworkError';
  }
}

// 导出类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { OpenAIClient, APIError, TimeoutError, NetworkError };
} else if (typeof globalThis !== 'undefined') {
  globalThis.OpenAIClient = OpenAIClient;
  globalThis.APIError = APIError;
  globalThis.TimeoutError = TimeoutError;
  globalThis.NetworkError = NetworkError;
}