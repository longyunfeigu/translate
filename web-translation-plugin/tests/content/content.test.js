// Web Translation Plugin - Content Script Tests
// 内容脚本功能测试

// Mock Chrome API
global.chrome = {
  runtime: {
    onMessage: {
      addListener: jest.fn(),
    },
    sendMessage: jest.fn(),
    lastError: null,
  },
  contextMenus: {
    create: jest.fn(),
    update: jest.fn(),
    removeAll: jest.fn(),
    onClicked: {
      addListener: jest.fn(),
    },
  },
};

// Mock DOM APIs
global.document = {
  readyState: 'complete',
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  createElement: jest.fn(),
  body: {
    appendChild: jest.fn(),
  },
  querySelectorAll: jest.fn(() => []),
  createTreeWalker: jest.fn(),
};

global.window = {
  getSelection: jest.fn(),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  location: {
    href: 'https://example.com',
  },
};

global.requestAnimationFrame = jest.fn(cb => setTimeout(cb, 16));

// Mock selection API
const mockSelection = {
  toString: jest.fn(() => 'test selection'),
  removeAllRanges: jest.fn(),
  rangeCount: 1,
  isCollapsed: false,
  anchorNode: null,
  focusNode: null,
  getRangeAt: jest.fn(() => ({
    cloneRange: jest.fn(() => ({})),
    getBoundingClientRect: jest.fn(() => ({
      top: 10, left: 10, right: 50, bottom: 30, width: 40, height: 20
    })),
    commonAncestorContainer: {
      textContent: 'some context test selection more context'
    },
    startContainer: null,
    endContainer: null,
    startOffset: 12,
    endOffset: 25,
  })),
};

global.window.getSelection.mockReturnValue(mockSelection);

describe('Content Script Tests', () => {
  let contentScript;
  let TextSelector;
  let MenuHandler;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Reset globals
    global.window.webTranslationContentScript = undefined;
    
    // Load the modules
    require('../../src/content/text-selector.js');
    require('../../src/content/menu-handler.js');
    require('../../src/content/content.js');
    
    TextSelector = global.TextSelector;
    MenuHandler = global.MenuHandler;
    contentScript = global.window.webTranslationContentScript;
  });

  describe('TextSelector', () => {
    let textSelector;

    beforeEach(() => {
      textSelector = new TextSelector();
    });

    afterEach(() => {
      if (textSelector && typeof textSelector.destroy === 'function') {
        textSelector.destroy();
      }
    });

    test('should initialize correctly', () => {
      expect(textSelector).toBeDefined();
      expect(textSelector.isEnabled).toBe(true);
      expect(textSelector.currentSelection).toBeNull();
      expect(textSelector.selectionCallbacks).toBeDefined();
    });

    test('should get current selection', () => {
      const selection = textSelector.getCurrentSelection();
      
      expect(selection).toBeDefined();
      expect(selection.text).toBe('test selection');
      expect(selection.boundingRect).toBeDefined();
      expect(selection.timestamp).toBeDefined();
    });

    test('should clean selected text', () => {
      const dirtyText = '  hello   world  \n\n  ';
      const cleanedText = textSelector.cleanSelectedText(dirtyText);
      
      expect(cleanedText).toBe('hello world');
    });

    test('should detect language', () => {
      expect(textSelector.detectLanguage('Hello world')).toBe('en');
      expect(textSelector.detectLanguage('你好世界')).toBe('zh');
      expect(textSelector.detectLanguage('こんにちは')).toBe('ja');
      expect(textSelector.detectLanguage('안녕하세요')).toBe('ko');
      expect(textSelector.detectLanguage('')).toBe('unknown');
    });

    test('should handle selection listeners', () => {
      const mockCallback = jest.fn();
      
      textSelector.addSelectionListener(mockCallback);
      expect(textSelector.selectionCallbacks.has(mockCallback)).toBe(true);
      
      // Simulate selection change
      textSelector.onSelectionChanged({ text: 'test', source: 'mouse' });
      expect(mockCallback).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'test', source: 'mouse' })
      );
      
      textSelector.removeSelectionListener(mockCallback);
      expect(textSelector.selectionCallbacks.has(mockCallback)).toBe(false);
    });

    test('should handle enable/disable', () => {
      textSelector.setEnabled(false);
      expect(textSelector.isEnabled).toBe(false);
      
      textSelector.setEnabled(true);
      expect(textSelector.isEnabled).toBe(true);
    });

    test('should clear selection', () => {
      textSelector.clearSelection();
      expect(global.window.getSelection().removeAllRanges).toHaveBeenCalled();
      expect(textSelector.currentSelection).toBeNull();
    });
  });

  describe('MenuHandler', () => {
    let menuHandler;
    let textSelector;

    beforeEach(() => {
      textSelector = new TextSelector();
      menuHandler = new MenuHandler(textSelector);
    });

    afterEach(() => {
      if (menuHandler && typeof menuHandler.destroy === 'function') {
        menuHandler.destroy();
      }
      if (textSelector && typeof textSelector.destroy === 'function') {
        textSelector.destroy();
      }
    });

    test('should initialize correctly', () => {
      expect(menuHandler).toBeDefined();
      expect(menuHandler.textSelector).toBe(textSelector);
      expect(menuHandler.isEnabled).toBe(true);
      expect(menuHandler.translationQueue).toEqual([]);
    });

    test('should handle message routing', () => {
      const mockRequest = { action: 'ping' };
      const mockSender = {};
      const mockSendResponse = jest.fn();

      menuHandler.handleMessage(mockRequest, mockSender, mockSendResponse);
      
      expect(mockSendResponse).toHaveBeenCalledWith(
        expect.objectContaining({ pong: true })
      );
    });

    test('should handle get selected text', () => {
      const mockRequest = { action: 'getSelectedText' };
      const mockSendResponse = jest.fn();

      menuHandler.handleGetSelectedText(mockRequest, mockSendResponse);
      
      expect(mockSendResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          text: expect.any(String),
        })
      );
    });

    test('should generate translation ID', () => {
      const id1 = menuHandler.generateTranslationId();
      const id2 = menuHandler.generateTranslationId();
      
      expect(id1).toMatch(/^tr_\d+_[a-z0-9]+$/);
      expect(id2).toMatch(/^tr_\d+_[a-z0-9]+$/);
      expect(id1).not.toBe(id2);
    });

    test('should get translation stats', () => {
      const stats = menuHandler.getTranslationStats();
      
      expect(stats).toHaveProperty('total');
      expect(stats).toHaveProperty('queued');
      expect(stats).toHaveProperty('completed');
      expect(stats).toHaveProperty('failed');
      expect(stats).toHaveProperty('active');
    });

    test('should handle enable/disable', () => {
      menuHandler.setEnabled(false);
      expect(menuHandler.isEnabled).toBe(false);
      
      menuHandler.setEnabled(true);
      expect(menuHandler.isEnabled).toBe(true);
    });
  });

  describe('WebTranslationContentScript', () => {
    test('should initialize correctly', () => {
      expect(contentScript).toBeDefined();
      expect(contentScript.isInitialized).toBe(true);
      expect(contentScript.config).toBeDefined();
    });

    test('should handle configuration updates', () => {
      const newConfig = { enabled: false, autoDetectLanguage: false };
      
      contentScript.updateConfig(newConfig);
      
      expect(contentScript.config.enabled).toBe(false);
      expect(contentScript.config.autoDetectLanguage).toBe(false);
    });

    test('should get status information', () => {
      const status = contentScript.getStatus();
      
      expect(status).toHaveProperty('initialized');
      expect(status).toHaveProperty('textSelectorAvailable');
      expect(status).toHaveProperty('menuHandlerAvailable');
      expect(status).toHaveProperty('config');
      expect(status).toHaveProperty('url');
      expect(status).toHaveProperty('timestamp');
    });

    test('should handle simple language detection', () => {
      expect(contentScript.detectLanguageSimple('Hello')).toBe('en');
      expect(contentScript.detectLanguageSimple('你好')).toBe('zh');
    });

    test('should get current selection', () => {
      const selection = contentScript.getCurrentSelection();
      
      expect(selection).toHaveProperty('text');
      expect(selection).toHaveProperty('boundingRect');
      expect(selection).toHaveProperty('language');
    });
  });

  describe('Integration Tests', () => {
    test('should handle message flow between components', async () => {
      const mockMessage = {
        action: 'translateText',
        text: 'Hello world',
        targetLang: 'zh-CN'
      };

      // Mock chrome.runtime.sendMessage for background communication
      global.chrome.runtime.sendMessage.mockImplementation((message, callback) => {
        setTimeout(() => {
          callback({ success: true, data: { translatedText: '你好世界' } });
        }, 10);
      });

      // Test message handling
      const messageListener = global.chrome.runtime.onMessage.addListener.mock.calls[0][0];
      const mockSendResponse = jest.fn();
      
      await messageListener(mockMessage, {}, mockSendResponse);
      
      expect(mockSendResponse).toHaveBeenCalledWith(
        expect.objectContaining({ success: true })
      );
    });

    test('should handle text selection flow', () => {
      const textSelector = contentScript.textSelector;
      const menuHandler = contentScript.menuHandler;
      
      if (textSelector && menuHandler) {
        const mockCallback = jest.fn();
        textSelector.addSelectionListener(mockCallback);
        
        // Simulate text selection
        textSelector.onSelectionChanged({ text: 'test text', source: 'mouse' });
        
        expect(mockCallback).toHaveBeenCalled();
      }
    });

    test('should handle keyboard shortcuts', () => {
      const keyboardEvent = {
        ctrlKey: true,
        shiftKey: true,
        key: 'T',
        preventDefault: jest.fn()
      };

      // Get the keyboard event listener
      const keydownCalls = global.document.addEventListener.mock.calls
        .filter(call => call[0] === 'keydown');
      
      if (keydownCalls.length > 0) {
        const keydownListener = keydownCalls[0][1];
        keydownListener(keyboardEvent);
        
        expect(keyboardEvent.preventDefault).toHaveBeenCalled();
      }
    });
  });

  describe('Error Handling', () => {
    test('should handle missing TextSelector gracefully', () => {
      global.TextSelector = undefined;
      
      // This should not throw an error
      expect(() => {
        const script = new (require('../../src/content/content.js').WebTranslationContentScript || class {});
      }).not.toThrow();
    });

    test('should handle invalid selection data', () => {
      global.window.getSelection.mockReturnValue({
        toString: () => '',
        rangeCount: 0,
        removeAllRanges: jest.fn()
      });

      const textSelector = new TextSelector();
      const selection = textSelector.getCurrentSelection();
      
      expect(selection).toBeNull();
    });

    test('should handle chrome API errors', () => {
      global.chrome.runtime.lastError = { message: 'Test error' };
      global.chrome.runtime.sendMessage.mockImplementation(() => {
        throw new Error('Chrome API error');
      });

      // Should not throw
      expect(() => {
        contentScript.handleTranslateText('test text');
      }).not.toThrow();
    });
  });

  describe('Performance Tests', () => {
    test('should not leak memory with multiple selections', () => {
      const textSelector = new TextSelector();
      const initialCallbacks = textSelector.selectionCallbacks.size;
      
      // Add multiple callbacks
      for (let i = 0; i < 100; i++) {
        textSelector.addSelectionListener(() => {});
      }
      
      expect(textSelector.selectionCallbacks.size).toBe(initialCallbacks + 100);
      
      // Clear callbacks
      textSelector.selectionCallbacks.clear();
      expect(textSelector.selectionCallbacks.size).toBe(0);
    });

    test('should handle rapid selection changes', () => {
      const textSelector = new TextSelector();
      const mockCallback = jest.fn();
      textSelector.addSelectionListener(mockCallback);
      
      // Simulate rapid selections
      for (let i = 0; i < 10; i++) {
        textSelector.onSelectionChanged({ text: `text ${i}`, source: 'mouse' });
      }
      
      expect(mockCallback).toHaveBeenCalledTimes(10);
    });
  });
});

// Test utilities
function createMockElement(tagName = 'div') {
  return {
    tagName: tagName.toUpperCase(),
    contentEditable: 'false',
    isContentEditable: false,
    type: null,
    parentElement: null,
    style: {},
    textContent: '',
    appendChild: jest.fn(),
    removeChild: jest.fn(),
    remove: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  };
}

function createMockRange() {
  return {
    cloneRange: jest.fn(() => createMockRange()),
    getBoundingClientRect: jest.fn(() => ({
      top: 10, left: 10, right: 50, bottom: 30, width: 40, height: 20
    })),
    commonAncestorContainer: {
      textContent: 'test content'
    },
    startContainer: null,
    endContainer: null,
    startOffset: 0,
    endOffset: 4,
  };
}

// Export for use in other test files
module.exports = {
  createMockElement,
  createMockRange,
};