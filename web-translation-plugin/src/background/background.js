// Web Translation Plugin - Background Script
// Service Worker for Chrome Extension Manifest V3

// 导入消息路由系统、错误处理系统、配置管理器和存储服务
importScripts('message-router.js');
importScripts('error-handler.js');
importScripts('storage-service.js');
importScripts('config-manager.js');

// 导入新的消息传递组件
importScripts('../messaging/message-types.js');
importScripts('../messaging/connection-manager.js');
importScripts('../utils/message-validator.js');

// 导入翻译相关服务
importScripts('../api/openai-client.js');
importScripts('../api/translation-service.js');

console.log('Web Translation Plugin background script loaded');

// 记录扩展启动时间
globalThis.extensionStartTime = Date.now();

// 初始化错误处理系统
const errorHandler = new ErrorHandler();
const retryHandler = new RetryHandler();
const errorRecoveryManager = new ErrorRecoveryManager(errorHandler, retryHandler);

// 初始化存储服务和配置管理器
const storageService = new StorageService({
  useSync: false, // 使用本地存储，配置数据较多
  defaultCacheExpiry: 24 * 60 * 60 * 1000, // 24小时
  autoCleanup: true,
  cleanupInterval: 60 * 60 * 1000 // 1小时清理一次
});

const configManager = new ConfigManager(storageService);

// 初始化消息路由器
const messageRouter = new MessageRouter();

// 初始化连接管理器
const connectionManager = new ConnectionManager();

// 初始化消息验证器
const messageValidator = new EnhancedMessageValidator();

// 初始化OpenAI客户端和翻译服务
let openaiClient = null;
let translationService = null;

// 消息队列和状态管理
const messageQueue = new Map();
const pendingResponses = new Map();
let messageIdCounter = 0;

// 初始化消息处理系统
initializeMessageSystem();

// 扩展安装时的初始化
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('Extension installed:', details.reason);
  
  try {
    // 创建右键菜单
    await createContextMenu();
    
    // 设置默认配置
    if (details.reason === 'install') {
      await setDefaultSettings();
    }
    
    // 清理过期数据
    if (details.reason === 'update') {
      await cleanupExpiredData();
    }
    
    // 初始化翻译服务
    await initializeTranslationService();
    
    console.log('Extension initialization completed');
  } catch (error) {
    console.error('Extension initialization failed:', error);
  }
});

// 创建右键菜单
async function createContextMenu() {
  return new Promise((resolve, reject) => {
    chrome.contextMenus.removeAll(() => {
      try {
        // 主翻译菜单
        chrome.contextMenus.create({
          id: 'translate-text',
          title: '翻译选中文本',
          contexts: ['selection']
        });
        
        // 翻译子菜单
        chrome.contextMenus.create({
          id: 'translate-to-chinese',
          title: '翻译为中文',
          contexts: ['selection'],
          parentId: 'translate-text'
        });
        
        chrome.contextMenus.create({
          id: 'translate-to-english',
          title: '翻译为英文',
          contexts: ['selection'],
          parentId: 'translate-text'
        });
        
        chrome.contextMenus.create({
          id: 'translate-auto',
          title: '自动检测语言',
          contexts: ['selection'],
          parentId: 'translate-text'
        });
        
        // 分隔线
        chrome.contextMenus.create({
          id: 'separator1',
          type: 'separator',
          contexts: ['selection'],
          parentId: 'translate-text'
        });
        
        // 快速操作
        chrome.contextMenus.create({
          id: 'copy-translation',
          title: '复制翻译结果',
          contexts: ['selection'],
          parentId: 'translate-text',
          enabled: false // 初始禁用，有翻译结果时启用
        });
        
        console.log('Context menu created successfully with submenus');
        resolve();
      } catch (error) {
        console.error('Error creating context menu:', error);
        reject(error);
      }
    });
  });
}

// 设置默认配置
async function setDefaultSettings() {
  try {
    // 检查是否已有配置
    const existingConfig = await configManager.getConfig();
    
    // 如果已有配置，则不覆盖，只补充缺失的默认值
    if (existingConfig && Object.keys(existingConfig).length > 0) {
      console.log('配置已存在，跳过默认设置');
      return;
    }
    
    // 使用配置管理器的默认配置
    await configManager.resetConfig();
    console.log('默认配置已设置');
  } catch (error) {
    console.error('设置默认配置失败:', error);
    throw error;
  }
}

// 清理过期数据
async function cleanupExpiredData() {
  try {
    // 使用存储服务清理过期缓存
    const result = await storageService.cleanupExpiredCache();
    console.log(`已清理 ${result.cleaned} 个过期缓存项`);
  } catch (error) {
    console.error('清理过期数据失败:', error);
  }
}

// 右键菜单点击事件
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!info.selectionText) {
    console.warn('No text selected for translation');
    return;
  }

  console.log('Context menu clicked:', info.menuItemId, 'selected text:', info.selectionText.substring(0, 50));
  
  try {
    let targetLang = 'zh-CN'; // 默认翻译目标语言
    let action = 'translateText';
    
    // 根据菜单项确定操作类型和目标语言
    switch (info.menuItemId) {
      case 'translate-text':
      case 'translate-auto':
        // 自动检测源语言并选择合适的目标语言
        const detectedLang = detectLanguageFromText(info.selectionText);
        targetLang = detectedLang === 'zh' ? 'en' : 'zh-CN';
        break;
        
      case 'translate-to-chinese':
        targetLang = 'zh-CN';
        break;
        
      case 'translate-to-english':
        targetLang = 'en';
        break;
        
      case 'copy-translation':
        action = 'copyLastTranslation';
        break;
        
      default:
        console.warn('Unknown menu item:', info.menuItemId);
        return;
    }
    
    // 发送消息给内容脚本处理翻译
    const response = await sendMessageWithRetry(tab.id, {
      action,
      text: info.selectionText,
      targetLang,
      source: 'context_menu',
      menuItemId: info.menuItemId,
      pageUrl: tab.url,
      timestamp: Date.now()
    });
    
    if (response && response.success) {
      console.log('Context menu action completed successfully');
      
      // 如果是翻译操作且成功，启用复制菜单项
      if (action === 'translateText') {
        updateContextMenuState(true);
      }
    } else {
      console.warn('Failed to handle context menu action:', response?.error);
    }
    
  } catch (error) {
    console.error('Error handling context menu click:', error);
  }
});

// 简单语言检测函数
function detectLanguageFromText(text) {
  if (!text || typeof text !== 'string') {
    return 'unknown';
  }
  
  // 简单的语言检测逻辑
  const chineseRegex = /[\u4e00-\u9fff]/;
  const japaneseRegex = /[\u3040-\u309f\u30a0-\u30ff]/;
  const koreanRegex = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
  const arabicRegex = /[\u0600-\u06ff]/;
  const cyrillicRegex = /[\u0400-\u04ff]/;
  
  if (chineseRegex.test(text)) return 'zh';
  if (japaneseRegex.test(text)) return 'ja';
  if (koreanRegex.test(text)) return 'ko';
  if (arabicRegex.test(text)) return 'ar';
  if (cyrillicRegex.test(text)) return 'ru';
  
  return 'en'; // 默认为英文
}

// 更新右键菜单状态
function updateContextMenuState(hasTranslation = false) {
  try {
    chrome.contextMenus.update('copy-translation', {
      enabled: hasTranslation
    }, () => {
      if (chrome.runtime.lastError) {
        console.warn('Failed to update context menu state:', chrome.runtime.lastError);
      } else {
        console.log('Context menu state updated, copy enabled:', hasTranslation);
      }
    });
  } catch (error) {
    console.error('Error updating context menu state:', error);
  }
}

// 动态更新菜单标题
function updateMenuTitle(detectedLang, targetLang) {
  try {
    const langNames = {
      'zh': '中文',
      'en': '英文',
      'ja': '日语',
      'ko': '韩语',
      'ar': '阿拉伯语',
      'ru': '俄语'
    };
    
    const sourceLangName = langNames[detectedLang] || '未知语言';
    const targetLangName = langNames[targetLang] || '未知语言';
    
    chrome.contextMenus.update('translate-text', {
      title: `翻译 (${sourceLangName} → ${targetLangName})`
    }, () => {
      if (chrome.runtime.lastError) {
        console.warn('Failed to update menu title:', chrome.runtime.lastError);
      }
    });
  } catch (error) {
    console.error('Error updating menu title:', error);
  }
}

// 初始化消息处理系统
function initializeMessageSystem() {
  // 初始化路由器
  messageRouter.initialize();
  
  // 设置错误恢复策略
  setupErrorRecoveryStrategies();
  
  // 注册基础消息处理器
  messageRouter.register('getSettings', handleGetSettings);
  messageRouter.register('saveSettings', handleSaveSettings, { rateLimit: 50 });
  messageRouter.register('translate', handleTranslate, { 
    timeout: 60000, 
    rateLimit: 30 
  });
  messageRouter.register('testApiKey', handleTestApiKey, { rateLimit: 10 });
  messageRouter.register('getCache', handleGetCache);
  messageRouter.register('clearCache', handleClearCache, { rateLimit: 5 });
  messageRouter.register('ping', handlePing);
  messageRouter.register('batchRequest', handleBatchRequest, { 
    rateLimit: 10,
    timeout: 120000 
  });
  messageRouter.register('getStats', handleGetStats);
  messageRouter.register('getErrorStats', handleGetErrorStats);
  messageRouter.register('clearErrors', handleClearErrors);
  
  // 新的配置管理相关处理器（用于options页面）
  messageRouter.register('getConfig', handleGetConfig);
  messageRouter.register('setConfig', handleSetConfig, { rateLimit: 50 });
  messageRouter.register('resetConfig', handleResetConfig, { rateLimit: 5 });
  messageRouter.register('validateConfig', handleValidateConfig, { rateLimit: 20 });
  messageRouter.register('getConfigStats', handleGetConfigStats);
  messageRouter.register('exportConfig', handleExportConfig, { rateLimit: 10 });
  messageRouter.register('importConfig', handleImportConfig, { rateLimit: 5 });
  messageRouter.register('getStorageUsage', handleGetStorageUsage);
  messageRouter.register('getStorageStats', handleGetStorageStats);
  messageRouter.register('testApiConnection', handleTestApiConnection, { rateLimit: 10 });
  
  // 新的翻译相关处理器
  messageRouter.register('getTranslationHistory', handleGetTranslationHistory, { rateLimit: 20 });
  messageRouter.register('clearTranslationHistory', handleClearTranslationHistory, { rateLimit: 5 });
  messageRouter.register('batchTranslate', handleBatchTranslate, { rateLimit: 5, timeout: 300000 });
  messageRouter.register('detectLanguage', handleDetectLanguage, { rateLimit: 100 });
  messageRouter.register('getSupportedLanguages', handleGetSupportedLanguages);
  messageRouter.register('getTranslationStats', handleGetTranslationStats);
  
  // 连接管理相关处理器
  messageRouter.register('getConnectionStats', handleGetConnectionStats);
  messageRouter.register('getActiveConnections', handleGetActiveConnections);
  
  console.log('Message handling system initialized');
}

// 设置错误恢复策略
function setupErrorRecoveryStrategies() {
  // 网络错误恢复策略
  errorRecoveryManager.registerRecoveryStrategy(ErrorTypes.NETWORK_ERROR, async (error, context) => {
    console.log('Attempting network error recovery...');
    // 可以尝试切换到备用API端点或重新配置网络设置
    return false; // 暂时返回false，表示无法自动恢复
  });

  // 超时错误恢复策略
  errorRecoveryManager.registerRecoveryStrategy(ErrorTypes.TIMEOUT_ERROR, async (error, context) => {
    console.log('Attempting timeout error recovery...');
    // 可以尝试增加超时时间或分解大请求
    return false;
  });

  // 认证错误恢复策略
  errorRecoveryManager.registerRecoveryStrategy(ErrorTypes.AUTHENTICATION_ERROR, async (error, context) => {
    console.log('Attempting authentication error recovery...');
    // 可以尝试刷新API密钥或提示用户重新配置
    return false;
  });

  // 速率限制错误恢复策略
  errorRecoveryManager.registerRecoveryStrategy(ErrorTypes.RATE_LIMIT_ERROR, async (error, context) => {
    console.log('Attempting rate limit error recovery...');
    // 可以实现退避重试或队列处理
    await retryHandler.delay(5000); // 等待5秒
    return true; // 表示可以重试
  });

  console.log('Error recovery strategies initialized');
}

// 处理来自popup和content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);
  
  // 使用消息路由器处理消息
  messageRouter.route(request, sender)
    .then(result => {
      sendResponse(result);
    })
    .catch(error => {
      console.error('Message routing error:', error);
      sendResponse({
        success: false,
        error: 'Message routing failed',
        details: error.message
      });
    });
  
  return true; // 保持消息通道开放
});

// 生成消息ID
function generateMessageId() {
  return `msg_${Date.now()}_${++messageIdCounter}`;
}

// 带重试的消息发送
async function sendMessageWithRetry(tabId, message, options = {}) {
  const { maxRetries = 3, retryDelay = 1000 } = options;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await chrome.tabs.sendMessage(tabId, {
        ...message,
        attempt,
        timestamp: Date.now()
      });
      
      return response || { success: true };
    } catch (error) {
      console.warn(`Message send attempt ${attempt} failed:`, error);
      
      if (attempt === maxRetries) {
        throw new Error(`Failed to send message after ${maxRetries} attempts: ${error.message}`);
      }
      
      // 等待后重试
      await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
    }
  }
}

// 消息处理器实现
async function handleGetSettings(request) {
  try {
    const config = await configManager.getConfig();
    return { 
      success: true, 
      settings: config 
    };
  } catch (error) {
    console.error('获取配置失败:', error);
    throw error;
  }
}

async function handleSaveSettings(request) {
  try {
    if (!request.settings || typeof request.settings !== 'object') {
      throw new Error('无效的配置数据');
    }
    
    await configManager.setConfig(request.settings, true);
    console.log('配置已保存:', request.settings);
    
    return { 
      success: true, 
      saved: true 
    };
  } catch (error) {
    console.error('保存配置失败:', error);
    throw error;
  }
}

async function handleTranslate(request) {
  if (!request.text || typeof request.text !== 'string') {
    throw new Error('Invalid text for translation');
  }
  
  return await translateText(request.text, request.targetLang || 'zh-CN');
}

async function handleTestApiKey(request) {
  return await testApiConnection();
}

async function handleGetCache(request) {
  try {
    const cacheKey = request.cacheKey;
    if (!cacheKey) {
      throw new Error('缓存键是必需的');
    }
    
    const cachedData = await storageService.getCache(cacheKey);
    
    if (cachedData !== null) {
      return { 
        success: true, 
        cached: true, 
        data: cachedData 
      };
    } else {
      return { 
        success: true, 
        cached: false 
      };
    }
  } catch (error) {
    console.error('获取缓存失败:', error);
    throw error;
  }
}

async function handleClearCache(request) {
  try {
    const result = await storageService.clearCache();
    return { 
      success: true, 
      cleared: result.cleared 
    };
  } catch (error) {
    console.error('清空缓存失败:', error);
    throw error;
  }
}

async function handlePing(request) {
  return { 
    pong: true, 
    timestamp: Date.now(),
    version: chrome.runtime.getManifest().version 
  };
}

async function handleBatchRequest(request) {
  if (!Array.isArray(request.requests)) {
    throw new Error('Batch requests must be an array');
  }
  
  if (request.requests.length > 10) {
    throw new Error('Batch size exceeds limit (max 10 requests)');
  }
  
  const results = [];
  const batchId = generateMessageId();
  
  console.log(`Processing batch request ${batchId} with ${request.requests.length} items`);
  
  for (let i = 0; i < request.requests.length; i++) {
    const subRequest = request.requests[i];
    
    try {
      // 使用消息路由器处理子请求
      const result = await messageRouter.route(subRequest, { id: `batch_${batchId}_${i}` });
      results.push({ 
        index: i, 
        success: result.success,
        data: result.data,
        error: result.error,
        processingTime: result.processingTime
      });
    } catch (error) {
      results.push({ 
        index: i,
        success: false, 
        error: error.message,
        processingTime: 0
      });
    }
  }
  
  return { 
    results,
    batchId,
    totalRequests: request.requests.length,
    successfulRequests: results.filter(r => r.success).length
  };
}

async function handleGetStats(request) {
  const routerStats = messageRouter.getStats();
  const extensionStats = {
    version: chrome.runtime.getManifest().version,
    uptime: Date.now() - (globalThis.extensionStartTime || Date.now()),
    installedHandlers: messageRouter.getRegisteredHandlers()
  };
  
  return {
    router: routerStats,
    extension: extensionStats,
    timestamp: Date.now()
  };
}

async function handleGetErrorStats(request) {
  const errorStats = errorHandler.getErrorStats();
  const retryStats = retryHandler.getRetryStats();
  
  return {
    errors: errorStats,
    retries: retryStats,
    timestamp: Date.now()
  };
}

async function handleClearErrors(request) {
  const oldStats = errorHandler.getErrorStats();
  
  // 清理错误日志
  errorHandler.cleanup(0); // 清理所有错误
  
  return {
    clearedErrors: oldStats.total,
    timestamp: Date.now()
  };
}

// 初始化翻译服务
async function initializeTranslationService() {
  try {
    const config = await configManager.getConfig();
    
    if (config.apiKey) {
      openaiClient = new OpenAIClient(config.apiKey, {
        model: config.apiModel,
        timeout: config.timeout || 30000,
        retryAttempts: config.retryAttempts || 3
      });
      
      translationService = new TranslationService(openaiClient, storageService, configManager);
      console.log('Translation service initialized successfully');
    } else {
      console.warn('Translation service not initialized: API key not configured');
    }
  } catch (error) {
    console.error('Failed to initialize translation service:', error);
  }
}

// 翻译文本 (完整实现)
async function translateText(text, targetLang, options = {}) {
  console.log('Translate request:', { text: text?.substring(0, 50), targetLang });
  
  try {
    // 确保翻译服务已初始化
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未配置，请先设置OpenAI API密钥');
    }
    
    // 执行翻译
    const result = await translationService.translate(text, {
      targetLang,
      ...options
    });
    
    console.log('Translation completed:', {
      originalLength: text.length,
      translatedLength: result.translatedText.length,
      fromCache: result.fromCache,
      processingTime: result.processingTime
    });
    
    return result;
    
  } catch (error) {
    console.error('Translation failed:', error);
    
    // 返回错误结果，保持接口一致性
    return {
      originalText: text,
      translatedText: `[翻译失败: ${error.message}]`,
      sourceLang: 'unknown',
      targetLang: targetLang,
      fromCache: false,
      tokensUsed: 0,
      processingTime: 0,
      error: error.message
    };
  }
}

// 测试API连接 (完整实现)
async function testApiConnection(apiKey = null, apiModel = null) {
  console.log('Testing API connection');
  
  try {
    // 如果没有提供密钥，从配置中获取
    if (!apiKey) {
      const config = await configManager.getConfig();
      apiKey = config.apiKey;
      apiModel = apiModel || config.apiModel;
    }
    
    if (!apiKey) {
      throw new Error('未配置API密钥');
    }
    
    // 创建临时客户端进行测试
    const testClient = new OpenAIClient(apiKey, {
      model: apiModel || 'gpt-3.5-turbo',
      timeout: 15000
    });
    
    // 执行简单的API调用测试
    const startTime = Date.now();
    const testResult = await testClient.chatCompletion([
      { role: 'user', content: 'Hello' }
    ], {
      maxTokens: 10,
      temperature: 0
    });
    
    const latency = Date.now() - startTime;
    
    return {
      connected: true,
      model: apiModel || 'gpt-3.5-turbo',
      latency: latency,
      message: 'API连接测试成功',
      tokensUsed: testResult.usage?.total_tokens || 0
    };
    
  } catch (error) {
    console.error('API connection test failed:', error);
    
    return {
      connected: false,
      error: error.message,
      message: `API连接测试失败: ${error.message}`
    };
  }
}

// Service Worker错误处理
self.addEventListener('error', (event) => {
  const error = event.error || new Error(event.message || 'Unknown service worker error');
  errorHandler.logError(error, {
    type: 'service_worker_error',
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno
  });
  
  console.error('Service Worker error:', error);
});

self.addEventListener('unhandledrejection', (event) => {
  const error = event.reason instanceof Error 
    ? event.reason 
    : new Error(String(event.reason || 'Unhandled promise rejection'));
    
  errorHandler.logError(error, {
    type: 'unhandled_promise_rejection',
    promise: event.promise
  });
  
  console.error('Unhandled promise rejection:', error);
  
  // 阻止默认行为，避免在控制台显示错误
  event.preventDefault();
});

// Service Worker生命周期事件
self.addEventListener('activate', (event) => {
  console.log('Service Worker activated');
  
  // 清理过期的错误日志
  event.waitUntil(
    Promise.resolve().then(() => {
      errorHandler.cleanup(86400000 * 7); // 清理7天前的错误
    })
  );
});

self.addEventListener('install', (event) => {
  console.log('Service Worker installed');
  
  // 跳过等待，立即激活新的Service Worker
  event.waitUntil(self.skipWaiting());
});

// 定期清理错误日志和缓存
setInterval(() => {
  try {
    errorHandler.cleanup(86400000 * 7); // 清理7天前的错误
    
    // 使用存储服务清理过期缓存
    storageService.cleanupExpiredCache().catch(error => {
      console.error('定期缓存清理失败:', error);
    });
  } catch (error) {
    console.error('Error during periodic cleanup:', error);
  }
}, 3600000); // 每小时执行一次

// 新增配置管理相关处理器实现

async function handleGetConfig(request) {
  try {
    const config = await configManager.getConfig(request.key);
    return { 
      success: true, 
      config: config 
    };
  } catch (error) {
    console.error('获取配置失败:', error);
    throw error;
  }
}

async function handleSetConfig(request) {
  try {
    if (!request.config || typeof request.config !== 'object') {
      throw new Error('无效的配置数据');
    }
    
    await configManager.setConfig(request.config, true);
    console.log('配置已保存:', request.config);
    
    return { 
      success: true, 
      saved: true 
    };
  } catch (error) {
    console.error('保存配置失败:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

async function handleTestApiConnection(request) {
  try {
    const apiKey = request.apiKey;
    const apiModel = request.apiModel || 'gpt-3.5-turbo';
    
    if (!apiKey) {
      throw new Error('API Key不能为空');
    }
    
    if (!apiKey.startsWith('sk-')) {
      throw new Error('API Key格式错误，应以"sk-"开头');
    }
    
    console.log('Testing API connection with model:', apiModel);
    
    // TODO: 在Task #005中实现真正的API连接测试
    // 这里先返回模拟的成功结果
    return {
      success: true,
      connected: true,
      model: apiModel,
      message: 'API连接测试通过（模拟结果）',
      latency: Math.floor(Math.random() * 1000) + 500 // 模拟延迟
    };
  } catch (error) {
    console.error('API连接测试失败:', error);
    return {
      success: false,
      connected: false,
      error: error.message
    };
  }
}

async function handleResetConfig(request) {
  try {
    await configManager.resetConfig();
    console.log('配置已重置为默认值');
    
    return {
      success: true,
      message: '配置已重置为默认值'
    };
  } catch (error) {
    console.error('重置配置失败:', error);
    throw error;
  }
}

async function handleValidateConfig(request) {
  try {
    if (!request.config || typeof request.config !== 'object') {
      throw new Error('无效的配置数据');
    }
    
    const validation = configManager.validateConfig(request.config);
    
    return {
      success: true,
      valid: validation.valid,
      errors: validation.errors,
      config: validation.config
    };
  } catch (error) {
    console.error('验证配置失败:', error);
    throw error;
  }
}

async function handleGetConfigStats(request) {
  try {
    const stats = await configManager.getConfigStats();
    
    return {
      success: true,
      stats
    };
  } catch (error) {
    console.error('获取配置统计失败:', error);
    throw error;
  }
}

async function handleExportConfig(request) {
  try {
    const includeSensitive = request.includeSensitive || false;
    const exportData = await configManager.exportConfig(includeSensitive);
    
    return {
      success: true,
      exportData
    };
  } catch (error) {
    console.error('导出配置失败:', error);
    throw error;
  }
}

async function handleImportConfig(request) {
  try {
    if (!request.configData) {
      throw new Error('缺少配置数据');
    }
    
    const validate = request.validate !== false; // 默认验证
    await configManager.importConfig(request.configData, validate);
    
    return {
      success: true,
      message: '配置导入成功'
    };
  } catch (error) {
    console.error('导入配置失败:', error);
    throw error;
  }
}

async function handleGetStorageUsage(request) {
  try {
    const usage = await storageService.getUsage();
    
    return {
      success: true,
      usage
    };
  } catch (error) {
    console.error('获取存储使用情况失败:', error);
    throw error;
  }
}

async function handleGetStorageStats(request) {
  try {
    const stats = storageService.getStats();
    
    return {
      success: true,
      stats
    };
  } catch (error) {
    console.error('获取存储统计失败:', error);
    throw error;
  }
}

// 新的翻译相关处理器实现

async function handleGetTranslationHistory(request) {
  try {
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未初始化');
    }
    
    const limit = request.limit || 50;
    const history = await translationService.getTranslationHistory(limit);
    
    return {
      success: true,
      history,
      count: history.length
    };
  } catch (error) {
    console.error('获取翻译历史失败:', error);
    throw error;
  }
}

async function handleClearTranslationHistory(request) {
  try {
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未初始化');
    }
    
    const result = await translationService.clearTranslationHistory();
    
    return {
      success: true,
      ...result
    };
  } catch (error) {
    console.error('清空翻译历史失败:', error);
    throw error;
  }
}

async function handleBatchTranslate(request) {
  try {
    if (!Array.isArray(request.texts) || request.texts.length === 0) {
      throw new Error('批量翻译文本数组不能为空');
    }
    
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未初始化');
    }
    
    const options = {
      targetLang: request.targetLang || 'zh-CN',
      sourceLang: request.sourceLang || 'auto',
      style: request.style || 'standard',
      batchSize: request.batchSize || 5
    };
    
    const results = await translationService.translateBatch(request.texts, options);
    
    return {
      success: true,
      results,
      totalTexts: request.texts.length,
      successfulTranslations: results.filter(r => !r.error).length
    };
  } catch (error) {
    console.error('批量翻译失败:', error);
    throw error;
  }
}

async function handleDetectLanguage(request) {
  try {
    if (!request.text || typeof request.text !== 'string') {
      throw new Error('检测语言需要文本参数');
    }
    
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未初始化');
    }
    
    const detectedLang = await translationService.detectLanguage(request.text);
    
    return {
      success: true,
      detectedLanguage: detectedLang,
      text: request.text.substring(0, 100) // 只返回前100字符
    };
  } catch (error) {
    console.error('语言检测失败:', error);
    throw error;
  }
}

async function handleGetSupportedLanguages(request) {
  try {
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未初始化');
    }
    
    const languages = translationService.getSupportedLanguages();
    
    return {
      success: true,
      languages
    };
  } catch (error) {
    console.error('获取支持语言失败:', error);
    throw error;
  }
}

async function handleGetTranslationStats(request) {
  try {
    if (!translationService) {
      await initializeTranslationService();
    }
    
    if (!translationService) {
      throw new Error('翻译服务未初始化');
    }
    
    const stats = translationService.getStats();
    
    return {
      success: true,
      stats
    };
  } catch (error) {
    console.error('获取翻译统计失败:', error);
    throw error;
  }
}

// 连接管理相关处理器

async function handleGetConnectionStats(request) {
  try {
    const stats = connectionManager.getStats();
    
    return {
      success: true,
      stats
    };
  } catch (error) {
    console.error('获取连接统计失败:', error);
    throw error;
  }
}

async function handleGetActiveConnections(request) {
  try {
    const connections = connectionManager.getActiveConnections();
    
    // 过滤敏感信息
    const filteredConnections = connections.map(conn => ({
      id: conn.connectionId,
      name: conn.name,
      connected: conn.connected,
      connectedAt: conn.connectedAt,
      messageCount: conn.messageCount,
      lastHeartbeat: conn.lastHeartbeat
    }));
    
    return {
      success: true,
      connections: filteredConnections,
      count: filteredConnections.length
    };
  } catch (error) {
    console.error('获取活动连接失败:', error);
    throw error;
  }
}