// Web Translation Plugin - Menu Handler
// 右键菜单事件处理模块，负责处理菜单项点击和上下文管理

/**
 * 菜单处理器类
 * 管理右键菜单事件、翻译请求和用户交互
 */
class MenuHandler {
  constructor(textSelector) {
    this.textSelector = textSelector;
    this.isEnabled = true;
    this.translationQueue = [];
    this.activeTranslations = new Map();
    
    // 配置选项
    this.config = {
      maxQueueSize: 10,
      translationTimeout: 30000,
      retryAttempts: 3,
      debounceDelay: 500
    };
    
    this.init();
  }

  /**
   * 初始化菜单处理器
   */
  init() {
    this.bindEvents();
    this.setupMessageHandling();
    console.log('MenuHandler initialized');
  }

  /**
   * 绑定事件监听器
   */
  bindEvents() {
    // 监听右键菜单事件
    document.addEventListener('contextmenu', this.handleContextMenu.bind(this), { passive: false });
    
    // 监听键盘快捷键
    document.addEventListener('keydown', this.handleKeyboardShortcut.bind(this));
    
    // 监听文本选择变化
    if (this.textSelector) {
      this.textSelector.addSelectionListener(this.onSelectionChanged.bind(this));
    }
  }

  /**
   * 设置消息处理
   */
  setupMessageHandling() {
    // 监听来自background script的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // 保持消息通道开放
    });
  }

  /**
   * 处理消息
   */
  handleMessage(request, sender, sendResponse) {
    console.log('MenuHandler received message:', request);
    
    switch (request.action) {
      case 'translateText':
        this.handleTranslateRequest(request, sendResponse);
        break;
        
      case 'getSelectedText':
        this.handleGetSelectedText(request, sendResponse);
        break;
        
      case 'updateConfig':
        this.handleUpdateConfig(request, sendResponse);
        break;
        
      case 'ping':
        sendResponse({ pong: true, timestamp: Date.now() });
        break;
        
      default:
        sendResponse({ success: false, error: 'Unknown action' });
        break;
    }
  }

  /**
   * 处理右键菜单事件
   */
  handleContextMenu(event) {
    if (!this.isEnabled) return;
    
    const selection = this.textSelector?.getCurrentSelection();
    
    if (selection && selection.text) {
      // 存储当前选择信息，供background script使用
      this.currentContextSelection = {
        text: selection.text,
        boundingRect: selection.boundingRect,
        pageUrl: window.location.href,
        timestamp: Date.now()
      };
      
      console.log('Context menu with selected text:', selection.text);
    } else {
      this.currentContextSelection = null;
    }
  }

  /**
   * 处理键盘快捷键
   */
  handleKeyboardShortcut(event) {
    if (!this.isEnabled) return;
    
    // Ctrl+Shift+T - 翻译选中文本
    if (event.ctrlKey && event.shiftKey && event.key === 'T') {
      event.preventDefault();
      
      const selection = this.textSelector?.getCurrentSelection();
      if (selection && selection.text) {
        this.initiateTranslation(selection.text, 'keyboard');
      } else {
        this.showNotification('请先选择要翻译的文本', 'warning');
      }
    }
  }

  /**
   * 处理选择变化
   */
  onSelectionChanged(selection) {
    // 可以在这里添加选择变化的处理逻辑
    console.log('Selection changed:', selection.text.substring(0, 50));
  }

  /**
   * 处理翻译请求
   */
  async handleTranslateRequest(request, sendResponse) {
    try {
      const { text, targetLang = 'zh-CN', source = 'context_menu' } = request;
      
      if (!text || typeof text !== 'string') {
        throw new Error('Invalid text for translation');
      }
      
      const result = await this.initiateTranslation(text, source, targetLang);
      sendResponse({ success: true, result });
      
    } catch (error) {
      console.error('Translation request failed:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  /**
   * 处理获取选中文本请求
   */
  handleGetSelectedText(request, sendResponse) {
    try {
      const selection = this.textSelector?.getCurrentSelection();
      
      if (selection) {
        sendResponse({
          success: true,
          text: selection.text,
          boundingRect: selection.boundingRect,
          context: this.textSelector.getTextContext(selection.range)
        });
      } else {
        sendResponse({
          success: true,
          text: '',
          boundingRect: null,
          context: null
        });
      }
    } catch (error) {
      console.error('Failed to get selected text:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  /**
   * 处理配置更新
   */
  handleUpdateConfig(request, sendResponse) {
    try {
      if (request.config) {
        this.config = { ...this.config, ...request.config };
        console.log('MenuHandler config updated:', this.config);
      }
      
      if (typeof request.enabled === 'boolean') {
        this.setEnabled(request.enabled);
      }
      
      sendResponse({ success: true });
    } catch (error) {
      console.error('Failed to update config:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  /**
   * 发起翻译请求
   */
  async initiateTranslation(text, source = 'manual', targetLang = 'zh-CN') {
    try {
      // 清理文本
      const cleanedText = this.textSelector?.cleanSelectedText(text) || text.trim();
      
      if (!cleanedText || cleanedText.length === 0) {
        throw new Error('Text is empty after cleaning');
      }
      
      if (cleanedText.length > 5000) {
        throw new Error('Text is too long (max 5000 characters)');
      }
      
      // 检查翻译队列
      if (this.translationQueue.length >= this.config.maxQueueSize) {
        throw new Error('Translation queue is full, please try again later');
      }
      
      const translationId = this.generateTranslationId();
      
      // 添加到队列
      const translationRequest = {
        id: translationId,
        text: cleanedText,
        targetLang,
        source,
        timestamp: Date.now(),
        status: 'queued'
      };
      
      this.translationQueue.push(translationRequest);
      this.activeTranslations.set(translationId, translationRequest);
      
      console.log(`Initiating translation (${translationId}):`, cleanedText.substring(0, 50));
      
      // 显示翻译开始通知
      this.showTranslationNotification(cleanedText, 'started');
      
      // 发送翻译请求到background script
      const response = await this.sendTranslationToBackground({
        action: 'translate',
        text: cleanedText,
        targetLang,
        translationId,
        source,
        pageUrl: window.location.href,
        timestamp: Date.now()
      });
      
      if (response.success) {
        translationRequest.status = 'completed';
        translationRequest.result = response.data;
        
        this.showTranslationNotification(cleanedText, 'completed', response.data);
        console.log(`Translation completed (${translationId}):`, response.data);
        
        return response.data;
      } else {
        throw new Error(response.error || 'Translation failed');
      }
      
    } catch (error) {
      console.error('Translation initiation failed:', error);
      this.showTranslationNotification(text, 'failed', error.message);
      throw error;
    }
  }

  /**
   * 发送翻译请求到后台脚本
   */
  async sendTranslationToBackground(request) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Translation request timeout'));
      }, this.config.translationTimeout);
      
      chrome.runtime.sendMessage(request, (response) => {
        clearTimeout(timeout);
        
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        
        resolve(response || { success: false, error: 'No response received' });
      });
    });
  }

  /**
   * 显示翻译通知
   */
  showTranslationNotification(text, status, result = null) {
    let message = '';
    let bgColor = '#4a90e2';
    
    switch (status) {
      case 'started':
        message = `正在翻译: "${text.substring(0, 30)}${text.length > 30 ? '...' : ''}"`;
        bgColor = '#4a90e2';
        break;
      case 'completed':
        if (result && result.translatedText) {
          message = `翻译完成: "${result.translatedText.substring(0, 50)}${result.translatedText.length > 50 ? '...' : ''}"`;
          bgColor = '#5cb85c';
        } else {
          message = '翻译完成';
          bgColor = '#5cb85c';
        }
        break;
      case 'failed':
        message = `翻译失败: ${result || 'Unknown error'}`;
        bgColor = '#d9534f';
        break;
      default:
        message = text;
        break;
    }
    
    this.showNotification(message, status, bgColor);
  }

  /**
   * 显示通知
   */
  showNotification(message, type = 'info', bgColor = '#4a90e2') {
    try {
      // 移除已存在的通知
      const existingNotification = document.querySelector('.wtp-notification');
      if (existingNotification) {
        existingNotification.remove();
      }
      
      // 创建通知元素
      const notification = document.createElement('div');
      notification.className = 'wtp-notification';
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${bgColor};
        color: white;
        padding: 12px 16px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        line-height: 1.4;
        z-index: 2147483647;
        max-width: 350px;
        word-wrap: break-word;
        opacity: 0;
        transition: opacity 0.3s ease;
        pointer-events: auto;
        cursor: pointer;
      `;
      
      notification.textContent = message;
      
      // 添加到页面
      document.body.appendChild(notification);
      
      // 淡入动画
      requestAnimationFrame(() => {
        notification.style.opacity = '1';
      });
      
      // 点击关闭
      notification.addEventListener('click', () => {
        this.removeNotification(notification);
      });
      
      // 自动移除
      const duration = type === 'failed' ? 5000 : 3000;
      setTimeout(() => {
        this.removeNotification(notification);
      }, duration);
      
    } catch (error) {
      console.error('Failed to show notification:', error);
    }
  }

  /**
   * 移除通知
   */
  removeNotification(notification) {
    if (notification && notification.parentNode) {
      notification.style.opacity = '0';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 300);
    }
  }

  /**
   * 生成翻译ID
   */
  generateTranslationId() {
    return `tr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 清理过期的翻译请求
   */
  cleanupExpiredTranslations() {
    const now = Date.now();
    const expiredTime = 5 * 60 * 1000; // 5分钟
    
    // 清理队列
    this.translationQueue = this.translationQueue.filter(req => 
      now - req.timestamp < expiredTime
    );
    
    // 清理活动翻译
    for (const [id, translation] of this.activeTranslations) {
      if (now - translation.timestamp > expiredTime) {
        this.activeTranslations.delete(id);
      }
    }
  }

  /**
   * 获取翻译统计信息
   */
  getTranslationStats() {
    const completed = Array.from(this.activeTranslations.values())
      .filter(t => t.status === 'completed').length;
      
    const failed = Array.from(this.activeTranslations.values())
      .filter(t => t.status === 'failed').length;
    
    return {
      total: this.activeTranslations.size,
      queued: this.translationQueue.length,
      completed,
      failed,
      active: this.activeTranslations.size - completed - failed
    };
  }

  /**
   * 启用/禁用菜单处理器
   */
  setEnabled(enabled) {
    this.isEnabled = Boolean(enabled);
    console.log('MenuHandler enabled:', this.isEnabled);
  }

  /**
   * 销毁菜单处理器
   */
  destroy() {
    // 移除事件监听器
    document.removeEventListener('contextmenu', this.handleContextMenu.bind(this));
    document.removeEventListener('keydown', this.handleKeyboardShortcut.bind(this));
    
    // 清理翻译队列
    this.translationQueue = [];
    this.activeTranslations.clear();
    
    // 移除通知
    const notifications = document.querySelectorAll('.wtp-notification');
    notifications.forEach(notification => notification.remove());
    
    console.log('MenuHandler destroyed');
  }
}

// 导出菜单处理器类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = MenuHandler;
} else if (typeof window !== 'undefined') {
  window.MenuHandler = MenuHandler;
}