// Web Translation Plugin - Background Script
// Service Worker for Chrome Extension Manifest V3

console.log('Web Translation Plugin background script loaded');

// 扩展安装时的初始化
chrome.runtime.onInstalled.addListener((details) => {
  console.log('Extension installed:', details.reason);
  
  // 创建右键菜单
  chrome.contextMenus.create({
    id: 'translate-text',
    title: '翻译选中文本',
    contexts: ['selection']
  });
  
  // 设置默认配置
  if (details.reason === 'install') {
    setDefaultSettings();
  }
});

// 设置默认配置
function setDefaultSettings() {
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
    cacheTranslations: true
  };
  
  chrome.storage.local.set(defaultSettings, () => {
    console.log('Default settings saved');
  });
}

// 右键菜单点击事件
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translate-text' && info.selectionText) {
    console.log('Context menu clicked, selected text:', info.selectionText);
    
    // 发送消息给内容脚本处理翻译
    chrome.tabs.sendMessage(tab.id, {
      action: 'translateText',
      text: info.selectionText
    });
  }
});

// 处理来自popup和content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);
  
  switch (request.action) {
    case 'getSettings':
      getSettings().then(settings => {
        sendResponse({ success: true, settings });
      });
      return true; // 保持消息通道开放
      
    case 'saveSettings':
      saveSettings(request.settings).then(() => {
        sendResponse({ success: true });
      });
      return true;
      
    case 'translate':
      translateText(request.text, request.targetLang).then(result => {
        sendResponse(result);
      });
      return true;
      
    case 'testApiKey':
      testApiConnection().then(result => {
        sendResponse(result);
      });
      return true;
  }
});

// 获取设置
async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (settings) => {
      resolve(settings);
    });
  });
}

// 保存设置
async function saveSettings(settings) {
  return new Promise((resolve) => {
    chrome.storage.local.set(settings, () => {
      console.log('Settings saved:', settings);
      resolve();
    });
  });
}

// 翻译文本 (占位函数，将在后续任务中实现)
async function translateText(text, targetLang) {
  console.log('Translate request:', { text, targetLang });
  
  // TODO: 在任务005中实现OpenAI API集成
  return {
    success: false,
    error: 'Translation service not yet implemented'
  };
}

// 测试API连接 (占位函数)
async function testApiConnection() {
  console.log('Testing API connection');
  
  // TODO: 在任务005中实现API连接测试
  return {
    success: false,
    error: 'API connection test not yet implemented'
  };
}