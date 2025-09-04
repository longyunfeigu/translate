// Web Translation Plugin - Options Script
// 处理设置页面的交互逻辑

// 导入配置管理器和存储服务（通过service worker）
let configManager = null;

document.addEventListener('DOMContentLoaded', async () => {
  console.log('Options page loaded');
  
  // 初始化配置管理器
  await initializeConfigManager();
  
  // 获取DOM元素
  const elements = {
    apiKey: document.getElementById('api-key'),
    toggleApiKey: document.getElementById('toggle-api-key'),
    apiModel: document.getElementById('api-model'),
    defaultTargetLang: document.getElementById('default-target-lang'),
    translationStyle: document.getElementById('translation-style'),
    autoDetectLang: document.getElementById('auto-detect-lang'),
    showOriginal: document.getElementById('show-original'),
    displayMode: document.getElementById('display-mode'),
    enableShortcuts: document.getElementById('enable-shortcuts'),
    enableContextMenu: document.getElementById('enable-context-menu'),
    maxTextLength: document.getElementById('max-text-length'),
    requestTimeout: document.getElementById('request-timeout'),
    cacheTranslations: document.getElementById('cache-translations'),
    saveBtn: document.getElementById('save-btn'),
    resetBtn: document.getElementById('reset-btn'),
    testBtn: document.getElementById('test-btn'),
    statusMessage: document.getElementById('status-message')
  };
  
  // 加载当前设置
  await loadSettings();
  
  // 绑定事件监听器
  bindEventListeners();
  
  // 初始化配置管理器
  async function initializeConfigManager() {
    try {
      // 通过消息传递获取配置管理器实例
      const response = await chrome.runtime.sendMessage({
        action: 'getConfigManager'
      });
      
      if (response && response.success) {
        configManager = response.configManager;
        console.log('ConfigManager initialized');
      } else {
        throw new Error('Failed to initialize ConfigManager');
      }
    } catch (error) {
      console.error('Failed to initialize ConfigManager:', error);
      showStatus('配置管理器初始化失败', 'error');
    }
  }
  
  // 加载设置
  async function loadSettings() {
    try {
      const response = await chrome.runtime.sendMessage({ 
        action: 'getConfig',
        key: null // 获取所有配置
      });
      
      if (response && response.success) {
        const settings = response.config;
        
        // 填充表单
        elements.apiKey.value = settings.apiKey || '';
        elements.apiModel.value = settings.apiModel || 'gpt-3.5-turbo';
        elements.defaultTargetLang.value = settings.defaultTargetLang || 'zh-CN';
        elements.translationStyle.value = settings.translationStyle || 'standard';
        elements.autoDetectLang.checked = settings.autoDetectLang !== false;
        elements.showOriginal.checked = settings.showOriginal === true;
        elements.displayMode.value = settings.displayMode || 'popup';
        elements.enableShortcuts.checked = settings.enableShortcuts !== false;
        elements.enableContextMenu.checked = settings.enableContextMenu !== false;
        elements.maxTextLength.value = settings.maxTextLength || 2000;
        elements.requestTimeout.value = settings.requestTimeout || 30;
        elements.cacheTranslations.checked = settings.cacheTranslations !== false;
        
        console.log('Settings loaded:', settings);
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
      showStatus('加载设置失败', 'error');
    }
  }
  
  // 绑定事件监听器
  function bindEventListeners() {
    // API Key显示/隐藏切换
    elements.toggleApiKey.addEventListener('click', () => {
      const isPassword = elements.apiKey.type === 'password';
      elements.apiKey.type = isPassword ? 'text' : 'password';
      elements.toggleApiKey.textContent = isPassword ? '🙈' : '👁️';
    });
    
    // 保存设置
    elements.saveBtn.addEventListener('click', saveSettings);
    
    // 恢复默认设置
    elements.resetBtn.addEventListener('click', resetSettings);
    
    // 测试API连接
    elements.testBtn.addEventListener('click', testApiConnection);
    
    // 实时验证
    elements.apiKey.addEventListener('input', validateForm);
    elements.maxTextLength.addEventListener('input', validateForm);
    elements.requestTimeout.addEventListener('input', validateForm);
    
    // 表单变化检测
    const formElements = [
      elements.apiKey, elements.apiModel, elements.defaultTargetLang,
      elements.translationStyle, elements.autoDetectLang, elements.showOriginal,
      elements.displayMode, elements.enableShortcuts, elements.enableContextMenu,
      elements.maxTextLength, elements.requestTimeout, elements.cacheTranslations
    ];
    
    formElements.forEach(element => {
      element.addEventListener('change', () => {
        elements.saveBtn.textContent = '保存设置 *';
        elements.saveBtn.style.background = '#e67e22';
      });
    });
  }
  
  // 保存设置
  async function saveSettings() {
    try {
      // 验证表单
      if (!validateForm()) {
        return;
      }
      
      // 收集设置数据
      const settings = {
        apiKey: elements.apiKey.value.trim(),
        apiModel: elements.apiModel.value,
        defaultTargetLang: elements.defaultTargetLang.value,
        translationStyle: elements.translationStyle.value,
        autoDetectLang: elements.autoDetectLang.checked,
        showOriginal: elements.showOriginal.checked,
        displayMode: elements.displayMode.value,
        enableShortcuts: elements.enableShortcuts.checked,
        enableContextMenu: elements.enableContextMenu.checked,
        maxTextLength: parseInt(elements.maxTextLength.value) || 2000,
        requestTimeout: parseInt(elements.requestTimeout.value) || 30,
        cacheTranslations: elements.cacheTranslations.checked
      };
      
      // 显示保存状态
      elements.saveBtn.disabled = true;
      elements.saveBtn.textContent = '保存中...';
      
      // 发送保存请求
      const response = await chrome.runtime.sendMessage({
        action: 'setConfig',
        config: settings
      });
      
      if (response && response.success) {
        showStatus('设置已保存', 'success');
        elements.saveBtn.textContent = '保存设置';
        elements.saveBtn.style.background = '#28a745';
      } else {
        const errorMsg = response?.error || '保存失败';
        throw new Error(errorMsg);
      }
      
    } catch (error) {
      console.error('Failed to save settings:', error);
      showStatus(`保存设置失败: ${error.message}`, 'error');
    } finally {
      elements.saveBtn.disabled = false;
    }
  }
  
  // 恢复默认设置
  async function resetSettings() {
    if (!confirm('确定要恢复默认设置吗？这将清除所有自定义配置。')) {
      return;
    }
    
    try {
      // 调用配置管理器的重置功能
      const response = await chrome.runtime.sendMessage({
        action: 'resetConfig'
      });
      
      if (response && response.success) {
        // 重新加载设置到表单
        await loadSettings();
        
        showStatus('已恢复默认设置', 'success');
        elements.saveBtn.textContent = '保存设置';
        elements.saveBtn.style.background = '#28a745';
      } else {
        throw new Error(response?.error || '重置失败');
      }
      
    } catch (error) {
      console.error('Failed to reset settings:', error);
      showStatus(`恢复默认设置失败: ${error.message}`, 'error');
    }
  }
  
  // 测试API连接
  async function testApiConnection() {
    const apiKey = elements.apiKey.value.trim();
    
    if (!apiKey) {
      showStatus('请先输入API Key', 'error');
      return;
    }
    
    // 验证API Key格式
    if (!apiKey.startsWith('sk-')) {
      showStatus('API Key格式错误，应以"sk-"开头', 'error');
      return;
    }
    
    if (apiKey.length < 10) {
      showStatus('API Key长度不能少于10个字符', 'error');
      return;
    }
    
    try {
      elements.testBtn.disabled = true;
      elements.testBtn.textContent = '测试中...';
      
      // 发送测试请求
      const response = await chrome.runtime.sendMessage({
        action: 'testApiConnection',
        apiKey: apiKey,
        apiModel: elements.apiModel.value
      });
      
      if (response && response.success) {
        showStatus('API连接测试成功', 'success');
      } else {
        const errorMsg = response?.error || 'API连接测试失败';
        showStatus(errorMsg, 'error');
      }
      
    } catch (error) {
      console.error('API test failed:', error);
      showStatus('API连接测试失败', 'error');
    } finally {
      elements.testBtn.disabled = false;
      elements.testBtn.textContent = '测试连接';
    }
  }
  
  // 验证表单
  function validateForm() {
    let isValid = true;
    let errors = [];
    
    // 验证API Key格式
    const apiKey = elements.apiKey.value.trim();
    if (apiKey && !apiKey.startsWith('sk-')) {
      errors.push('API Key格式错误，应以"sk-"开头');
      isValid = false;
    }
    
    if (apiKey && apiKey.length < 10) {
      errors.push('API Key长度不能少于10个字符');
      isValid = false;
    }
    
    // 验证最大文本长度
    const maxLength = parseInt(elements.maxTextLength.value);
    if (isNaN(maxLength) || maxLength < 100 || maxLength > 4000) {
      errors.push('最大文本长度必须在100-4000之间');
      isValid = false;
    }
    
    // 验证请求超时
    const timeout = parseInt(elements.requestTimeout.value);
    if (isNaN(timeout) || timeout < 5 || timeout > 60) {
      errors.push('请求超时必须在5-60秒之间');
      isValid = false;
    }
    
    // 显示第一个错误
    if (!isValid && errors.length > 0) {
      showStatus(errors[0], 'error');
    }
    
    return isValid;
  }
  
  // 显示状态消息
  function showStatus(message, type = 'info') {
    elements.statusMessage.textContent = message;
    elements.statusMessage.className = `status-message ${type}`;
    
    // 自动清除消息
    setTimeout(() => {
      elements.statusMessage.textContent = '';
      elements.statusMessage.className = 'status-message';
    }, 5000);
  }
});

// 处理页面卸载
window.addEventListener('beforeunload', (event) => {
  // 检查是否有未保存的更改
  const saveBtn = document.getElementById('save-btn');
  if (saveBtn && saveBtn.textContent.includes('*')) {
    event.preventDefault();
    event.returnValue = '您有未保存的更改，确定要离开吗？';
  }
});