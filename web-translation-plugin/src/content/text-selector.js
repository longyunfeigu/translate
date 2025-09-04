// Web Translation Plugin - Text Selector
// 文本选择处理模块，负责监听用户文本选择事件并提供文本获取功能

/**
 * 文本选择处理器类
 * 提供统一的文本选择监听、获取和清理功能
 */
class TextSelector {
  constructor() {
    this.currentSelection = null;
    this.selectionCallbacks = new Set();
    this.isEnabled = true;
    
    // 防抖配置
    this.debounceDelay = 300;
    this.debounceTimer = null;
    
    // 文本长度限制
    this.minTextLength = 1;
    this.maxTextLength = 5000;
    
    this.init();
  }

  /**
   * 初始化文本选择器
   */
  init() {
    this.bindEvents();
    console.log('TextSelector initialized');
  }

  /**
   * 绑定DOM事件监听器
   */
  bindEvents() {
    // 鼠标释放事件 - 检测文本选择
    document.addEventListener('mouseup', this.handleMouseUp.bind(this), { passive: true });
    
    // 键盘事件 - 处理键盘选择
    document.addEventListener('keyup', this.handleKeyUp.bind(this), { passive: true });
    
    // 双击事件 - 快速选择单词
    document.addEventListener('dblclick', this.handleDoubleClick.bind(this), { passive: true });
    
    // 触摸事件 - 移动端支持
    document.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: true });
  }

  /**
   * 鼠标释放事件处理器
   */
  handleMouseUp(event) {
    if (!this.isEnabled) return;
    
    // 防抖处理
    this.debounceSelection(() => {
      const selection = this.getCurrentSelection();
      if (selection && selection.text.length >= this.minTextLength) {
        this.onSelectionChanged(selection, 'mouse');
      }
    });
  }

  /**
   * 键盘事件处理器
   */
  handleKeyUp(event) {
    if (!this.isEnabled) return;
    
    // 只处理可能影响选择的键盘事件
    const relevantKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift'];
    if (relevantKeys.includes(event.key) || event.shiftKey) {
      this.debounceSelection(() => {
        const selection = this.getCurrentSelection();
        if (selection && selection.text.length >= this.minTextLength) {
          this.onSelectionChanged(selection, 'keyboard');
        }
      });
    }
  }

  /**
   * 双击事件处理器
   */
  handleDoubleClick(event) {
    if (!this.isEnabled) return;
    
    setTimeout(() => {
      const selection = this.getCurrentSelection();
      if (selection && selection.text.length >= this.minTextLength) {
        this.onSelectionChanged(selection, 'doubleclick');
      }
    }, 50); // 等待选择完成
  }

  /**
   * 触摸结束事件处理器
   */
  handleTouchEnd(event) {
    if (!this.isEnabled) return;
    
    this.debounceSelection(() => {
      const selection = this.getCurrentSelection();
      if (selection && selection.text.length >= this.minTextLength) {
        this.onSelectionChanged(selection, 'touch');
      }
    });
  }

  /**
   * 防抖选择处理
   */
  debounceSelection(callback) {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    
    this.debounceTimer = setTimeout(() => {
      callback();
      this.debounceTimer = null;
    }, this.debounceDelay);
  }

  /**
   * 获取当前选择的文本及相关信息
   * @returns {Object|null} 选择信息对象或null
   */
  getCurrentSelection() {
    try {
      const selection = window.getSelection();
      
      if (!selection || selection.rangeCount === 0) {
        return null;
      }

      const text = selection.toString().trim();
      
      if (!text || text.length < this.minTextLength || text.length > this.maxTextLength) {
        return null;
      }

      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      
      return {
        text,
        range: range.cloneRange(),
        boundingRect: {
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height
        },
        anchorNode: selection.anchorNode,
        focusNode: selection.focusNode,
        isCollapsed: selection.isCollapsed,
        rangeCount: selection.rangeCount,
        timestamp: Date.now()
      };
    } catch (error) {
      console.error('Error getting current selection:', error);
      return null;
    }
  }

  /**
   * 清理选择的文本
   * @returns {string} 清理后的文本
   */
  cleanSelectedText(text) {
    if (!text || typeof text !== 'string') {
      return '';
    }
    
    return text
      // 去除首尾空白字符
      .trim()
      // 替换多个连续空白字符为单个空格
      .replace(/\s+/g, ' ')
      // 移除零宽字符
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      // 移除控制字符
      .replace(/[\x00-\x1F\x7F-\x9F]/g, '');
  }

  /**
   * 获取选择文本的上下文
   * @param {Range} range 文本范围对象
   * @param {number} contextLength 上下文长度
   * @returns {Object} 包含上下文的对象
   */
  getTextContext(range, contextLength = 100) {
    try {
      if (!range || !range.commonAncestorContainer) {
        return { before: '', after: '', full: '' };
      }

      const container = range.commonAncestorContainer;
      const textContent = container.textContent || '';
      
      const startOffset = this.getTextOffset(container, range.startContainer, range.startOffset);
      const endOffset = this.getTextOffset(container, range.endContainer, range.endOffset);
      
      const before = textContent.substring(
        Math.max(0, startOffset - contextLength), 
        startOffset
      ).trim();
      
      const after = textContent.substring(
        endOffset, 
        Math.min(textContent.length, endOffset + contextLength)
      ).trim();
      
      return { before, after, full: textContent };
    } catch (error) {
      console.error('Error getting text context:', error);
      return { before: '', after: '', full: '' };
    }
  }

  /**
   * 获取文本在容器中的偏移量
   */
  getTextOffset(container, node, offset) {
    let textOffset = 0;
    const walker = document.createTreeWalker(
      container,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );

    let currentNode;
    while (currentNode = walker.nextNode()) {
      if (currentNode === node) {
        return textOffset + offset;
      }
      textOffset += currentNode.textContent.length;
    }
    
    return textOffset;
  }

  /**
   * 选择变化回调
   */
  onSelectionChanged(selection, source) {
    this.currentSelection = {
      ...selection,
      text: this.cleanSelectedText(selection.text),
      source
    };

    // 通知所有监听器
    this.selectionCallbacks.forEach(callback => {
      try {
        callback(this.currentSelection);
      } catch (error) {
        console.error('Error in selection callback:', error);
      }
    });
  }

  /**
   * 添加选择变化监听器
   * @param {Function} callback 回调函数
   */
  addSelectionListener(callback) {
    if (typeof callback === 'function') {
      this.selectionCallbacks.add(callback);
    }
  }

  /**
   * 移除选择变化监听器
   * @param {Function} callback 回调函数
   */
  removeSelectionListener(callback) {
    this.selectionCallbacks.delete(callback);
  }

  /**
   * 清除当前选择
   */
  clearSelection() {
    try {
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
      }
      this.currentSelection = null;
    } catch (error) {
      console.error('Error clearing selection:', error);
    }
  }

  /**
   * 启用/禁用文本选择监听
   * @param {boolean} enabled 是否启用
   */
  setEnabled(enabled) {
    this.isEnabled = Boolean(enabled);
  }

  /**
   * 检查是否在可编辑元素中
   * @param {Element} element DOM元素
   * @returns {boolean} 是否在可编辑元素中
   */
  isInEditableElement(element) {
    if (!element) return false;
    
    const editableElements = ['INPUT', 'TEXTAREA'];
    const editableTypes = ['text', 'email', 'password', 'search', 'url'];
    
    // 检查是否是可编辑元素
    if (editableElements.includes(element.tagName)) {
      if (element.tagName === 'INPUT') {
        return editableTypes.includes(element.type?.toLowerCase());
      }
      return true;
    }
    
    // 检查contenteditable属性
    if (element.contentEditable === 'true' || element.isContentEditable) {
      return true;
    }
    
    // 递归检查父元素
    return element.parentElement ? this.isInEditableElement(element.parentElement) : false;
  }

  /**
   * 获取选择文本的语言信息（简单检测）
   * @param {string} text 文本内容
   * @returns {string} 语言代码
   */
  detectLanguage(text) {
    if (!text) return 'unknown';
    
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

  /**
   * 销毁文本选择器
   */
  destroy() {
    // 移除事件监听器
    document.removeEventListener('mouseup', this.handleMouseUp.bind(this));
    document.removeEventListener('keyup', this.handleKeyUp.bind(this));
    document.removeEventListener('dblclick', this.handleDoubleClick.bind(this));
    document.removeEventListener('touchend', this.handleTouchEnd.bind(this));
    
    // 清除定时器
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    
    // 清空回调
    this.selectionCallbacks.clear();
    this.currentSelection = null;
    
    console.log('TextSelector destroyed');
  }
}

// 导出文本选择器类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = TextSelector;
} else if (typeof window !== 'undefined') {
  window.TextSelector = TextSelector;
}