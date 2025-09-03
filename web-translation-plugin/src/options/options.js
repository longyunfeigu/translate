// Web Translation Plugin - Options Script
// 处理设置页面的交互逻辑

document.addEventListener('DOMContentLoaded', async () => {
  console.log('Options page loaded');
  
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
  
  // 加载设置
  async function loadSettings() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getSettings' });
      
      if (response && response.success) {
        const settings = response.settings;
        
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
        action: 'saveSettings',
        settings: settings
      });
      
      if (response && response.success) {
        showStatus('设置已保存', 'success');
        elements.saveBtn.textContent = '保存设置';
        elements.saveBtn.style.background = '#28a745';
      } else {
        throw new Error('保存失败');
      }
      
    } catch (error) {
      console.error('Failed to save settings:', error);
      showStatus('保存设置失败', 'error');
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
      // 重置表单到默认值
      elements.apiKey.value = '';
      elements.apiModel.value = 'gpt-3.5-turbo';
      elements.defaultTargetLang.value = 'zh-CN';
      elements.translationStyle.value = 'standard';
      elements.autoDetectLang.checked = true;
      elements.showOriginal.checked = false;
      elements.displayMode.value = 'popup';
      elements.enableShortcuts.checked = true;
      elements.enableContextMenu.checked = true;
      elements.maxTextLength.value = 2000;
      elements.requestTimeout.value = 30;
      elements.cacheTranslations.checked = true;
      
      showStatus('已恢复默认设置，点击保存应用更改', 'info');
      elements.saveBtn.textContent = '保存设置 *';
      elements.saveBtn.style.background = '#e67e22';
      
    } catch (error) {
      console.error('Failed to reset settings:', error);
      showStatus('恢复默认设置失败', 'error');
    }
  }
  
  // 测试API连接
  async function testApiConnection() {
    const apiKey = elements.apiKey.value.trim();
    
    if (!apiKey) {
      showStatus('请先输入API Key', 'error');
      return;
    }
    
    try {
      elements.testBtn.disabled = true;
      elements.testBtn.textContent = '测试中...';
      
      // 发送测试请求
      const response = await chrome.runtime.sendMessage({
        action: 'testApiKey'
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
    
    // 验证最大文本长度
    const maxLength = parseInt(elements.maxTextLength.value);
    if (maxLength < 100 || maxLength > 4000) {
      showStatus('最大文本长度必须在100-4000之间', 'error');
      isValid = false;
    }
    
    // 验证请求超时
    const timeout = parseInt(elements.requestTimeout.value);
    if (timeout < 5 || timeout > 60) {
      showStatus('请求超时必须在5-60秒之间', 'error');
      isValid = false;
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