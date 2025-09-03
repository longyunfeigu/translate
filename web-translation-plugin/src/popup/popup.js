// Web Translation Plugin - Popup Script
// 处理弹窗界面的交互逻辑

document.addEventListener('DOMContentLoaded', async () => {
  console.log('Popup script loaded');
  
  // 获取DOM元素
  const elements = {
    settingsBtn: document.getElementById('settings-btn'),
    sourceText: document.getElementById('source-text'),
    targetLanguage: document.getElementById('target-language'),
    translateBtn: document.getElementById('translate-btn'),
    resultText: document.getElementById('result-text'),
    loading: document.getElementById('loading'),
    status: document.getElementById('status')
  };
  
  // 加载设置和初始化
  await initializePopup();
  
  // 绑定事件监听器
  bindEventListeners();
  
  // 初始化函数
  async function initializePopup() {
    try {
      // 加载用户设置
      const response = await chrome.runtime.sendMessage({ action: 'getSettings' });
      if (response && response.success) {
        const settings = response.settings;
        
        // 设置默认目标语言
        if (settings.defaultTargetLang) {
          elements.targetLanguage.value = settings.defaultTargetLang;
        }
        
        // 检查API Key是否已配置
        if (!settings.apiKey) {
          updateStatus('请先在设置页面配置API Key', 'warning');
          elements.translateBtn.disabled = true;
        } else {
          updateStatus('准备就绪');
        }
      }
      
      // 尝试获取当前页面选中的文本
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'getSelectedText' });
        
        if (response && response.selectedText) {
          elements.sourceText.value = response.selectedText;
          elements.sourceText.focus();
        }
      } catch (error) {
        console.log('Could not get selected text:', error);
      }
      
    } catch (error) {
      console.error('Failed to initialize popup:', error);
      updateStatus('初始化失败', 'error');
    }
  }
  
  // 绑定事件监听器
  function bindEventListeners() {
    // 设置按钮点击
    elements.settingsBtn.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
    
    // 翻译按钮点击
    elements.translateBtn.addEventListener('click', handleTranslate);
    
    // 回车键翻译
    elements.sourceText.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.ctrlKey) {
        event.preventDefault();
        handleTranslate();
      }
    });
    
    // 文本输入变化
    elements.sourceText.addEventListener('input', () => {
      const text = elements.sourceText.value.trim();
      elements.translateBtn.disabled = !text;
      
      if (text) {
        updateStatus(`准备翻译 ${text.length} 个字符`);
      } else {
        updateStatus('请输入要翻译的文本');
      }
    });
  }
  
  // 处理翻译请求
  async function handleTranslate() {
    const sourceText = elements.sourceText.value.trim();
    const targetLang = elements.targetLanguage.value;
    
    if (!sourceText) {
      updateStatus('请输入要翻译的文本', 'warning');
      return;
    }
    
    try {
      // 显示加载状态
      setLoadingState(true);
      updateStatus('翻译中...');
      
      // 发送翻译请求到background script
      const response = await chrome.runtime.sendMessage({
        action: 'translate',
        text: sourceText,
        targetLang: targetLang
      });
      
      if (response && response.success) {
        // 显示翻译结果
        elements.resultText.textContent = response.translatedText;
        updateStatus('翻译完成');
      } else {
        // 显示错误
        const errorMsg = response?.error || '翻译失败';
        elements.resultText.textContent = `错误: ${errorMsg}`;
        updateStatus(errorMsg, 'error');
      }
      
    } catch (error) {
      console.error('Translation failed:', error);
      elements.resultText.textContent = '翻译服务暂时不可用';
      updateStatus('翻译失败', 'error');
    } finally {
      setLoadingState(false);
    }
  }
  
  // 设置加载状态
  function setLoadingState(loading) {
    elements.loading.classList.toggle('hidden', !loading);
    elements.translateBtn.disabled = loading;
    
    if (loading) {
      elements.translateBtn.textContent = '翻译中...';
    } else {
      elements.translateBtn.textContent = '翻译';
    }
  }
  
  // 更新状态显示
  function updateStatus(message, type = 'info') {
    elements.status.textContent = message;
    elements.status.className = `status ${type}`;
    
    // 自动清除错误和警告状态
    if (type === 'error' || type === 'warning') {
      setTimeout(() => {
        updateStatus('准备就绪');
      }, 5000);
    }
  }
});

// 处理窗口关闭前的清理
window.addEventListener('beforeunload', () => {
  console.log('Popup closing');
});