// Web Translation Plugin - Content Script
// 注入到网页中的脚本，处理文本选择和用户交互

console.log('Web Translation Plugin content script loaded');

// 监听来自background script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received message:', request);
  
  switch (request.action) {
    case 'translateText':
      handleTranslateText(request.text);
      break;
      
    case 'getSelectedText':
      const selectedText = window.getSelection().toString().trim();
      sendResponse({ selectedText });
      break;
  }
});

// 处理翻译文本请求
function handleTranslateText(text) {
  console.log('Handling translate request for text:', text);
  
  // TODO: 在任务007中实现消息传递协调
  // TODO: 在任务008中实现侧边栏UI显示
  
  // 临时显示一个简单的通知
  showTranslationNotification(text);
}

// 临时通知显示函数
function showTranslationNotification(text) {
  // 创建临时通知元素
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
    font-family: 'Segoe UI', sans-serif;
    font-size: 14px;
    z-index: 10000;
    max-width: 300px;
    word-wrap: break-word;
  `;
  
  notification.textContent = `准备翻译: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`;
  
  document.body.appendChild(notification);
  
  // 3秒后自动移除
  setTimeout(() => {
    if (notification.parentNode) {
      notification.parentNode.removeChild(notification);
    }
  }, 3000);
}

// 监听文本选择事件 (为后续功能预留)
document.addEventListener('mouseup', () => {
  const selectedText = window.getSelection().toString().trim();
  if (selectedText.length > 0) {
    console.log('Text selected:', selectedText);
    // TODO: 在后续任务中添加选择处理逻辑
  }
});

// 键盘快捷键监听 (Ctrl+Shift+T)
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey && event.shiftKey && event.key === 'T') {
    event.preventDefault();
    
    const selectedText = window.getSelection().toString().trim();
    if (selectedText) {
      console.log('Keyboard shortcut triggered for text:', selectedText);
      handleTranslateText(selectedText);
    } else {
      console.log('No text selected for keyboard shortcut');
    }
  }
});