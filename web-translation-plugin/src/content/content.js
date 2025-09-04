// Web Translation Plugin - Content Script
// 注入到网页中的脚本，处理文本选择和用户交互

// 内容脚本核心类
class WebTranslationContentScript {
  constructor() {
    this.textSelector = null;
    this.menuHandler = null;
    this.isInitialized = false;
    this.config = {
      enabled: true,
      autoDetectLanguage: true,
      showNotifications: true
    };
    
    this.init();
  }

  /**
   * 初始化内容脚本
   */
  async init() {
    try {
      console.log('Web Translation Plugin content script initializing...');
      
      // 等待DOM准备就绪
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => this.initializeComponents());
      } else {
        this.initializeComponents();
      }
      
      // 设置消息监听
      this.setupMessageHandling();
      
      // 设置错误处理
      this.setupErrorHandling();
      
      this.isInitialized = true;
      console.log('Web Translation Plugin content script initialized');
      
    } catch (error) {
      console.error('Failed to initialize content script:', error);
    }
  }

  /**
   * 初始化组件
   */
  async initializeComponents() {
    try {
      // 检查脚本是否已经加载了其他模块
      if (typeof TextSelector === 'undefined' || typeof MenuHandler === 'undefined') {
        console.warn('TextSelector or MenuHandler not available, using fallback implementation');
        this.initializeFallback();
        return;
      }
      
      // 初始化文本选择器
      this.textSelector = new TextSelector();
      
      // 初始化菜单处理器
      this.menuHandler = new MenuHandler(this.textSelector);
      
      // 验证初始化
      await this.verifyInitialization();
      
      console.log('Content script components initialized successfully');
      
    } catch (error) {
      console.error('Failed to initialize components:', error);
      this.initializeFallback();
    }
  }

  /**
   * 备用初始化（当模块未正确加载时）
   */
  initializeFallback() {
    console.log('Using fallback initialization');
    
    // 简单的文本选择监听
    document.addEventListener('mouseup', this.handleFallbackSelection.bind(this));
    
    // 键盘快捷键
    document.addEventListener('keydown', this.handleFallbackKeyboard.bind(this));
    
    console.log('Fallback initialization completed');
  }

  /**
   * 备用文本选择处理
   */
  handleFallbackSelection() {
    const selectedText = window.getSelection().toString().trim();
    if (selectedText.length > 0) {
      console.log('Text selected (fallback):', selectedText.substring(0, 50));
    }
  }

  /**
   * 备用键盘处理
   */
  handleFallbackKeyboard(event) {
    if (event.ctrlKey && event.shiftKey && event.key === 'T') {
      event.preventDefault();
      
      const selectedText = window.getSelection().toString().trim();
      if (selectedText) {
        console.log('Keyboard shortcut triggered (fallback):', selectedText);
        this.handleTranslateText(selectedText);
      }
    }
  }

  /**
   * 设置消息处理
   */
  setupMessageHandling() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Content script received message:', request);
      
      try {
        switch (request.action) {
          case 'translateText':
            this.handleTranslateText(request.text, request.targetLang);
            sendResponse({ success: true });
            break;
            
          case 'getSelectedText':
            const result = this.getCurrentSelection();
            sendResponse({ success: true, ...result });
            break;
            
          case 'updateConfig':
            this.updateConfig(request.config);
            sendResponse({ success: true });
            break;
            
          case 'getStatus':
            sendResponse({ 
              success: true, 
              status: this.getStatus() 
            });
            break;
            
          case 'ping':
            sendResponse({ 
              success: true, 
              pong: true, 
              timestamp: Date.now() 
            });
            break;
            
          default:
            sendResponse({ 
              success: false, 
              error: 'Unknown action: ' + request.action 
            });
            break;
        }
      } catch (error) {
        console.error('Error handling message:', error);
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      }
      
      return true; // 保持消息通道开放
    });
  }

  /**
   * 设置错误处理
   */
  setupErrorHandling() {
    // 全局错误处理
    window.addEventListener('error', (event) => {
      if (event.error && event.error.stack && 
          event.error.stack.includes('Web Translation Plugin')) {
        console.error('Content script error:', event.error);
      }
    });
    
    // Promise错误处理
    window.addEventListener('unhandledrejection', (event) => {
      if (event.reason && event.reason.stack && 
          event.reason.stack.includes('Web Translation Plugin')) {
        console.error('Content script promise rejection:', event.reason);
      }
    });
  }

  /**
   * 处理翻译文本请求
   */
  async handleTranslateText(text, targetLang = 'zh-CN') {
    try {
      console.log('Handling translate request for text:', text?.substring(0, 50));
      
      if (!text || typeof text !== 'string') {
        throw new Error('Invalid text for translation');
      }
      
      // 如果有MenuHandler，使用它处理翻译
      if (this.menuHandler && typeof this.menuHandler.initiateTranslation === 'function') {
        await this.menuHandler.initiateTranslation(text, 'content_script', targetLang);
      } else {
        // 备用处理：显示简单通知
        this.showSimpleNotification(text);
      }
      
    } catch (error) {
      console.error('Failed to handle translate text:', error);
      this.showErrorNotification('翻译请求处理失败: ' + error.message);
    }
  }

  /**
   * 获取当前选中文本
   */
  getCurrentSelection() {
    try {
      if (this.textSelector && typeof this.textSelector.getCurrentSelection === 'function') {
        const selection = this.textSelector.getCurrentSelection();
        return {
          text: selection?.text || '',
          boundingRect: selection?.boundingRect || null,
          language: selection ? this.textSelector.detectLanguage(selection.text) : 'unknown'
        };
      } else {
        // 备用实现
        const selectedText = window.getSelection().toString().trim();
        return {
          text: selectedText,
          boundingRect: null,
          language: selectedText ? this.detectLanguageSimple(selectedText) : 'unknown'
        };
      }
    } catch (error) {
      console.error('Failed to get current selection:', error);
      return { text: '', boundingRect: null, language: 'unknown' };
    }
  }

  /**
   * 简单语言检测
   */
  detectLanguageSimple(text) {
    const chineseRegex = /[\u4e00-\u9fff]/;
    return chineseRegex.test(text) ? 'zh' : 'en';
  }

  /**
   * 更新配置
   */
  updateConfig(newConfig) {
    try {
      this.config = { ...this.config, ...newConfig };
      
      // 更新子组件配置
      if (this.textSelector && typeof this.textSelector.setEnabled === 'function') {
        this.textSelector.setEnabled(this.config.enabled);
      }
      
      if (this.menuHandler && typeof this.menuHandler.setEnabled === 'function') {
        this.menuHandler.setEnabled(this.config.enabled);
      }
      
      console.log('Config updated:', this.config);
    } catch (error) {
      console.error('Failed to update config:', error);
    }
  }

  /**
   * 获取状态信息
   */
  getStatus() {
    return {
      initialized: this.isInitialized,
      textSelectorAvailable: !!this.textSelector,
      menuHandlerAvailable: !!this.menuHandler,
      config: this.config,
      url: window.location.href,
      timestamp: Date.now()
    };
  }

  /**
   * 验证初始化
   */
  async verifyInitialization() {
    const checks = [];
    
    // 检查文本选择器
    if (this.textSelector) {
      checks.push('TextSelector initialized');
    } else {
      checks.push('TextSelector failed');
    }
    
    // 检查菜单处理器
    if (this.menuHandler) {
      checks.push('MenuHandler initialized');
    } else {
      checks.push('MenuHandler failed');
    }
    
    console.log('Initialization verification:', checks);
    
    // 发送初始化状态给background script
    try {
      chrome.runtime.sendMessage({
        action: 'contentScriptInitialized',
        status: this.getStatus(),
        checks
      });
    } catch (error) {
      console.warn('Failed to send initialization status:', error);
    }
  }

  /**
   * 显示简单通知
   */
  showSimpleNotification(text) {
    try {
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4a90e2;
        color: white;
        padding: 12px 16px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        z-index: 2147483647;
        max-width: 300px;
        word-wrap: break-word;
        opacity: 0;
        transition: opacity 0.3s ease;
      `;
      
      notification.textContent = `准备翻译: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`;
      document.body.appendChild(notification);
      
      // 淡入
      requestAnimationFrame(() => {
        notification.style.opacity = '1';
      });
      
      // 自动移除
      setTimeout(() => {
        if (notification.parentNode) {
          notification.style.opacity = '0';
          setTimeout(() => {
            if (notification.parentNode) {
              notification.parentNode.removeChild(notification);
            }
          }, 300);
        }
      }, 3000);
      
    } catch (error) {
      console.error('Failed to show notification:', error);
    }
  }

  /**
   * 显示错误通知
   */
  showErrorNotification(message) {
    try {
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #d9534f;
        color: white;
        padding: 12px 16px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        z-index: 2147483647;
        max-width: 300px;
        word-wrap: break-word;
      `;
      
      notification.textContent = message;
      document.body.appendChild(notification);
      
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 5000);
      
    } catch (error) {
      console.error('Failed to show error notification:', error);
    }
  }

  /**
   * 销毁内容脚本
   */
  destroy() {
    try {
      if (this.textSelector && typeof this.textSelector.destroy === 'function') {
        this.textSelector.destroy();
      }
      
      if (this.menuHandler && typeof this.menuHandler.destroy === 'function') {
        this.menuHandler.destroy();
      }
      
      // 清理通知
      const notifications = document.querySelectorAll('[style*="z-index: 2147483647"]');
      notifications.forEach(notification => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      });
      
      console.log('Content script destroyed');
    } catch (error) {
      console.error('Error during content script destruction:', error);
    }
  }
}

// 初始化内容脚本
let contentScript = null;

// 确保只初始化一次
if (!window.webTranslationContentScript) {
  contentScript = new WebTranslationContentScript();
  window.webTranslationContentScript = contentScript;
  console.log('Web Translation Plugin content script loaded and initialized');
} else {
  console.log('Web Translation Plugin content script already loaded');
}