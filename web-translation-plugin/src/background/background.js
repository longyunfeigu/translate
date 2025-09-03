// Web Translation Plugin - Background Script
// Service Worker for Chrome Extension Manifest V3

// 导入消息路由系统和错误处理系统
importScripts('message-router.js');
importScripts('error-handler.js');

console.log('Web Translation Plugin background script loaded');

// 记录扩展启动时间
globalThis.extensionStartTime = Date.now();

// 初始化错误处理系统
const errorHandler = new ErrorHandler();
const retryHandler = new RetryHandler();
const errorRecoveryManager = new ErrorRecoveryManager(errorHandler, retryHandler);

// 初始化消息路由器
const messageRouter = new MessageRouter();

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
    
    console.log('Extension initialization completed');
  } catch (error) {
    console.error('Extension initialization failed:', error);
  }
});

// 创建右键菜单
async function createContextMenu() {
  return new Promise((resolve, reject) => {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: 'translate-text',
        title: '翻译选中文本',
        contexts: ['selection']
      }, () => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          console.log('Context menu created successfully');
          resolve();
        }
      });
    });
  });
}

// 设置默认配置
async function setDefaultSettings() {
  const defaultSettings = {
    apiKey: '',
    apiModel: 'gpt-3.5-turbo',
    defaultTargetLang: 'zh-CN',
    translationStyle: 'standard',
    autoDetectLang: true,
    showOriginal: false,
    displayMode: 'popup',
    enableShortcuts: true,
    enableContextMenu: true,
    maxTextLength: 2000,
    requestTimeout: 30,
    cacheTranslations: true,
    // 新增配置项
    maxRetries: 3,
    retryDelay: 1000,
    enableDebugLog: false,
    cacheExpiry: 24 * 60 * 60 * 1000, // 24小时
    messageBatchSize: 10
  };
  
  return new Promise((resolve) => {
    chrome.storage.local.set(defaultSettings, () => {
      console.log('Default settings saved');
      resolve();
    });
  });
}

// 清理过期数据
async function cleanupExpiredData() {
  try {
    const data = await chrome.storage.local.get(null);
    const now = Date.now();
    const keysToRemove = [];
    
    // 清理过期的翻译缓存
    Object.keys(data).forEach(key => {
      if (key.startsWith('cache_')) {
        const cacheData = data[key];
        if (cacheData && cacheData.expiry && now > cacheData.expiry) {
          keysToRemove.push(key);
        }
      }
    });
    
    if (keysToRemove.length > 0) {
      await chrome.storage.local.remove(keysToRemove);
      console.log(`Cleaned up ${keysToRemove.length} expired cache entries`);
    }
  } catch (error) {
    console.error('Error cleaning up expired data:', error);
  }
}

// 右键菜单点击事件
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'translate-text' && info.selectionText) {
    console.log('Context menu clicked, selected text:', info.selectionText);
    
    try {
      // 发送消息给内容脚本处理翻译
      const response = await sendMessageWithRetry(tab.id, {
        action: 'translateText',
        text: info.selectionText,
        timestamp: Date.now()
      });
      
      if (!response.success) {
        console.warn('Failed to handle context menu translation:', response.error);
      }
    } catch (error) {
      console.error('Error handling context menu click:', error);
    }
  }
});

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
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (settings) => {
      resolve({ settings });
    });
  });
}

async function handleSaveSettings(request) {
  return new Promise((resolve, reject) => {
    if (!request.settings || typeof request.settings !== 'object') {
      reject(new Error('Invalid settings data'));
      return;
    }
    
    chrome.storage.local.set(request.settings, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        console.log('Settings saved:', request.settings);
        resolve({ saved: true });
      }
    });
  });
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
  const cacheKey = request.cacheKey;
  if (!cacheKey) {
    throw new Error('Cache key is required');
  }
  
  return new Promise((resolve) => {
    chrome.storage.local.get(`cache_${cacheKey}`, (result) => {
      const cacheData = result[`cache_${cacheKey}`];
      
      if (cacheData && cacheData.expiry && Date.now() < cacheData.expiry) {
        resolve({ cached: true, data: cacheData.data });
      } else {
        resolve({ cached: false });
      }
    });
  });
}

async function handleClearCache(request) {
  const data = await chrome.storage.local.get(null);
  const keysToRemove = Object.keys(data).filter(key => key.startsWith('cache_'));
  
  if (keysToRemove.length > 0) {
    await chrome.storage.local.remove(keysToRemove);
  }
  
  return { cleared: keysToRemove.length };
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

// 翻译文本 (占位函数，将在后续任务中实现)
async function translateText(text, targetLang) {
  console.log('Translate request:', { text, targetLang });
  
  // TODO: 在任务005中实现OpenAI API集成
  return {
    translatedText: `[翻译功能待实现] ${text}`,
    sourceLanguage: 'auto',
    targetLanguage: targetLang,
    cached: false
  };
}

// 测试API连接 (占位函数)
async function testApiConnection() {
  console.log('Testing API connection');
  
  // TODO: 在任务005中实现API连接测试
  return {
    connected: false,
    message: 'API connection test not yet implemented'
  };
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
  } catch (error) {
    console.error('Error during periodic cleanup:', error);
  }
}, 3600000); // 每小时执行一次