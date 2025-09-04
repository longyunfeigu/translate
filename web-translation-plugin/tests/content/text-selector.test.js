// Web Translation Plugin - Text Selector Tests
// 文本选择器功能测试

// Setup mocks before importing
require('../test-setup');

describe('TextSelector', () => {
  let TextSelector;
  let textSelector;

  beforeAll(() => {
    // Load the TextSelector module
    TextSelector = require('../../src/content/text-selector.js');
    if (typeof TextSelector === 'object' && TextSelector.default) {
      TextSelector = TextSelector.default;
    }
    if (!TextSelector && typeof global.TextSelector !== 'undefined') {
      TextSelector = global.TextSelector;
    }
  });

  beforeEach(() => {
    // Reset DOM mocks
    jest.clearAllMocks();
    
    // Create fresh instance
    textSelector = new TextSelector();
  });

  afterEach(() => {
    if (textSelector && typeof textSelector.destroy === 'function') {
      textSelector.destroy();
    }
  });

  describe('Initialization', () => {
    test('should initialize with default properties', () => {
      expect(textSelector.currentSelection).toBeNull();
      expect(textSelector.isEnabled).toBe(true);
      expect(textSelector.selectionCallbacks).toBeInstanceOf(Set);
      expect(textSelector.debounceDelay).toBe(300);
      expect(textSelector.minTextLength).toBe(1);
      expect(textSelector.maxTextLength).toBe(5000);
    });

    test('should bind event listeners during initialization', () => {
      expect(document.addEventListener).toHaveBeenCalledWith('mouseup', expect.any(Function), { passive: true });
      expect(document.addEventListener).toHaveBeenCalledWith('keyup', expect.any(Function), { passive: true });
      expect(document.addEventListener).toHaveBeenCalledWith('dblclick', expect.any(Function), { passive: true });
      expect(document.addEventListener).toHaveBeenCalledWith('touchend', expect.any(Function), { passive: true });
    });
  });

  describe('Text Selection', () => {
    test('should get current selection successfully', () => {
      const mockSelection = {
        toString: () => 'hello world',
        rangeCount: 1,
        isCollapsed: false,
        anchorNode: { nodeType: 3 },
        focusNode: { nodeType: 3 },
        getRangeAt: () => ({
          cloneRange: () => ({}),
          getBoundingClientRect: () => ({
            top: 10, left: 20, right: 100, bottom: 30,
            width: 80, height: 20
          })
        })
      };
      
      global.window.getSelection.mockReturnValue(mockSelection);
      
      const selection = textSelector.getCurrentSelection();
      
      expect(selection).toBeTruthy();
      expect(selection.text).toBe('hello world');
      expect(selection.boundingRect).toBeDefined();
      expect(selection.timestamp).toBeGreaterThan(0);
    });

    test('should return null for empty selection', () => {
      global.window.getSelection.mockReturnValue({
        toString: () => '',
        rangeCount: 0
      });
      
      const selection = textSelector.getCurrentSelection();
      expect(selection).toBeNull();
    });

    test('should return null for collapsed selection', () => {
      global.window.getSelection.mockReturnValue({
        toString: () => '',
        rangeCount: 1,
        isCollapsed: true
      });
      
      const selection = textSelector.getCurrentSelection();
      expect(selection).toBeNull();
    });

    test('should handle selection that exceeds maximum length', () => {
      const longText = 'a'.repeat(6000);
      global.window.getSelection.mockReturnValue({
        toString: () => longText,
        rangeCount: 1,
        isCollapsed: false
      });
      
      const selection = textSelector.getCurrentSelection();
      expect(selection).toBeNull();
    });
  });

  describe('Text Cleaning', () => {
    test('should clean text properly', () => {
      expect(textSelector.cleanSelectedText('  hello   world  ')).toBe('hello world');
      expect(textSelector.cleanSelectedText('\n\nhello\n\nworld\n\n')).toBe('hello world');
      expect(textSelector.cleanSelectedText('hello\u200Bworld')).toBe('helloworld');
      expect(textSelector.cleanSelectedText('hello\x00world')).toBe('helloworld');
    });

    test('should handle edge cases in text cleaning', () => {
      expect(textSelector.cleanSelectedText('')).toBe('');
      expect(textSelector.cleanSelectedText(null)).toBe('');
      expect(textSelector.cleanSelectedText(undefined)).toBe('');
      expect(textSelector.cleanSelectedText(123)).toBe('');
    });

    test('should preserve meaningful spaces', () => {
      expect(textSelector.cleanSelectedText('hello world test')).toBe('hello world test');
      expect(textSelector.cleanSelectedText('a b c d')).toBe('a b c d');
    });
  });

  describe('Language Detection', () => {
    test('should detect Chinese text', () => {
      expect(textSelector.detectLanguage('你好世界')).toBe('zh');
      expect(textSelector.detectLanguage('这是一个测试')).toBe('zh');
      expect(textSelector.detectLanguage('Hello 你好')).toBe('zh'); // Mixed text with Chinese
    });

    test('should detect Japanese text', () => {
      expect(textSelector.detectLanguage('こんにちは')).toBe('ja');
      expect(textSelector.detectLanguage('ひらがな')).toBe('ja');
      expect(textSelector.detectLanguage('カタカナ')).toBe('ja');
    });

    test('should detect Korean text', () => {
      expect(textSelector.detectLanguage('안녕하세요')).toBe('ko');
      expect(textSelector.detectLanguage('한국어')).toBe('ko');
    });

    test('should detect Arabic text', () => {
      expect(textSelector.detectLanguage('مرحبا')).toBe('ar');
      expect(textSelector.detectLanguage('العربية')).toBe('ar');
    });

    test('should detect Cyrillic text', () => {
      expect(textSelector.detectLanguage('Привет')).toBe('ru');
      expect(textSelector.detectLanguage('русский')).toBe('ru');
    });

    test('should default to English for other text', () => {
      expect(textSelector.detectLanguage('Hello world')).toBe('en');
      expect(textSelector.detectLanguage('Test 123')).toBe('en');
      expect(textSelector.detectLanguage('Français')).toBe('en'); // French defaults to English
    });

    test('should handle empty or invalid input', () => {
      expect(textSelector.detectLanguage('')).toBe('unknown');
      expect(textSelector.detectLanguage(null)).toBe('unknown');
      expect(textSelector.detectLanguage(undefined)).toBe('unknown');
    });
  });

  describe('Event Handling', () => {
    test('should handle mouse up event', () => {
      const mockEvent = { type: 'mouseup' };
      
      // Get the mouseup handler
      const mouseUpCall = document.addEventListener.mock.calls
        .find(call => call[0] === 'mouseup');
      
      expect(mouseUpCall).toBeDefined();
      
      // Mock successful selection
      global.window.getSelection.mockReturnValue({
        toString: () => 'test text',
        rangeCount: 1,
        isCollapsed: false,
        getRangeAt: () => ({
          cloneRange: () => ({}),
          getBoundingClientRect: () => ({
            top: 10, left: 20, right: 100, bottom: 30,
            width: 80, height: 20
          })
        })
      });
      
      // Should not throw
      expect(() => mouseUpCall[1](mockEvent)).not.toThrow();
    });

    test('should handle keyboard events', () => {
      const keyUpCall = document.addEventListener.mock.calls
        .find(call => call[0] === 'keyup');
      
      expect(keyUpCall).toBeDefined();
      
      const mockEvent = { 
        key: 'ArrowLeft', 
        shiftKey: true 
      };
      
      expect(() => keyUpCall[1](mockEvent)).not.toThrow();
    });

    test('should handle double click events', () => {
      const dblClickCall = document.addEventListener.mock.calls
        .find(call => call[0] === 'dblclick');
      
      expect(dblClickCall).toBeDefined();
      expect(() => dblClickCall[1]({})).not.toThrow();
    });

    test('should handle touch events', () => {
      const touchEndCall = document.addEventListener.mock.calls
        .find(call => call[0] === 'touchend');
      
      expect(touchEndCall).toBeDefined();
      expect(() => touchEndCall[1]({})).not.toThrow();
    });
  });

  describe('Selection Callbacks', () => {
    test('should add and remove callbacks', () => {
      const callback1 = jest.fn();
      const callback2 = jest.fn();
      
      textSelector.addSelectionListener(callback1);
      textSelector.addSelectionListener(callback2);
      
      expect(textSelector.selectionCallbacks.has(callback1)).toBe(true);
      expect(textSelector.selectionCallbacks.has(callback2)).toBe(true);
      
      textSelector.removeSelectionListener(callback1);
      expect(textSelector.selectionCallbacks.has(callback1)).toBe(false);
      expect(textSelector.selectionCallbacks.has(callback2)).toBe(true);
    });

    test('should call callbacks on selection change', () => {
      const callback = jest.fn();
      textSelector.addSelectionListener(callback);
      
      const mockSelection = {
        text: 'test text',
        source: 'mouse',
        boundingRect: { top: 10, left: 20 }
      };
      
      textSelector.onSelectionChanged(mockSelection);
      
      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'test text',
          source: 'mouse'
        })
      );
    });

    test('should handle callback errors gracefully', () => {
      const goodCallback = jest.fn();
      const badCallback = jest.fn(() => {
        throw new Error('Callback error');
      });
      
      textSelector.addSelectionListener(goodCallback);
      textSelector.addSelectionListener(badCallback);
      
      const mockSelection = { text: 'test', source: 'mouse' };
      
      // Should not throw despite bad callback
      expect(() => {
        textSelector.onSelectionChanged(mockSelection);
      }).not.toThrow();
      
      expect(goodCallback).toHaveBeenCalled();
      expect(badCallback).toHaveBeenCalled();
    });

    test('should ignore non-function callbacks', () => {
      const initialSize = textSelector.selectionCallbacks.size;
      
      textSelector.addSelectionListener('not a function');
      textSelector.addSelectionListener(null);
      textSelector.addSelectionListener(undefined);
      textSelector.addSelectionListener(123);
      
      expect(textSelector.selectionCallbacks.size).toBe(initialSize);
    });
  });

  describe('Context Extraction', () => {
    test('should get text context successfully', () => {
      const mockRange = {
        commonAncestorContainer: {
          textContent: 'This is some test text with more content around it'
        },
        startContainer: {},
        endContainer: {},
        startOffset: 13,
        endOffset: 17
      };
      
      // Mock the TreeWalker
      document.createTreeWalker = jest.fn(() => ({
        nextNode: jest.fn()
          .mockReturnValueOnce({ textContent: 'This is some ' })
          .mockReturnValueOnce({ textContent: 'test' })
          .mockReturnValueOnce(null)
      }));
      
      const context = textSelector.getTextContext(mockRange, 20);
      
      expect(context).toHaveProperty('before');
      expect(context).toHaveProperty('after');
      expect(context).toHaveProperty('full');
      expect(typeof context.full).toBe('string');
    });

    test('should handle invalid range in context extraction', () => {
      const context = textSelector.getTextContext(null);
      
      expect(context).toEqual({
        before: '',
        after: '',
        full: ''
      });
    });

    test('should handle context extraction errors', () => {
      const mockRange = {
        commonAncestorContainer: null
      };
      
      const context = textSelector.getTextContext(mockRange);
      
      expect(context).toEqual({
        before: '',
        after: '',
        full: ''
      });
    });
  });

  describe('Editable Element Detection', () => {
    test('should detect input elements', () => {
      const input = { tagName: 'INPUT', type: 'text' };
      expect(textSelector.isInEditableElement(input)).toBe(true);
      
      const passwordInput = { tagName: 'INPUT', type: 'password' };
      expect(textSelector.isInEditableElement(passwordInput)).toBe(true);
      
      const buttonInput = { tagName: 'INPUT', type: 'button' };
      expect(textSelector.isInEditableElement(buttonInput)).toBe(false);
    });

    test('should detect textarea elements', () => {
      const textarea = { tagName: 'TEXTAREA' };
      expect(textSelector.isInEditableElement(textarea)).toBe(true);
    });

    test('should detect contenteditable elements', () => {
      const editableDiv = { 
        tagName: 'DIV',
        contentEditable: 'true',
        isContentEditable: true
      };
      expect(textSelector.isInEditableElement(editableDiv)).toBe(true);
      
      const nonEditableDiv = { 
        tagName: 'DIV',
        contentEditable: 'false',
        isContentEditable: false
      };
      expect(textSelector.isInEditableElement(nonEditableDiv)).toBe(false);
    });

    test('should check parent elements recursively', () => {
      const child = {
        tagName: 'SPAN',
        contentEditable: 'inherit',
        parentElement: {
          tagName: 'DIV',
          contentEditable: 'true',
          isContentEditable: true
        }
      };
      
      expect(textSelector.isInEditableElement(child)).toBe(true);
    });

    test('should handle null elements', () => {
      expect(textSelector.isInEditableElement(null)).toBe(false);
      expect(textSelector.isInEditableElement(undefined)).toBe(false);
    });
  });

  describe('Enable/Disable Functionality', () => {
    test('should enable and disable text selector', () => {
      expect(textSelector.isEnabled).toBe(true);
      
      textSelector.setEnabled(false);
      expect(textSelector.isEnabled).toBe(false);
      
      textSelector.setEnabled(true);
      expect(textSelector.isEnabled).toBe(true);
      
      textSelector.setEnabled('false'); // Should convert to boolean
      expect(textSelector.isEnabled).toBe(true);
      
      textSelector.setEnabled(0); // Should convert to boolean
      expect(textSelector.isEnabled).toBe(false);
    });

    test('should not process events when disabled', () => {
      textSelector.setEnabled(false);
      
      const callback = jest.fn();
      textSelector.addSelectionListener(callback);
      
      // Mock a selection
      global.window.getSelection.mockReturnValue({
        toString: () => 'test text',
        rangeCount: 1,
        isCollapsed: false
      });
      
      // Simulate mouse up event when disabled
      const mockEvent = { type: 'mouseup' };
      textSelector.handleMouseUp(mockEvent);
      
      // Callback should not be called since selector is disabled
      setTimeout(() => {
        expect(callback).not.toHaveBeenCalled();
      }, 400);
    });
  });

  describe('Cleanup and Destruction', () => {
    test('should clear selection on clearSelection call', () => {
      const mockSelection = {
        removeAllRanges: jest.fn()
      };
      global.window.getSelection.mockReturnValue(mockSelection);
      
      textSelector.clearSelection();
      
      expect(mockSelection.removeAllRanges).toHaveBeenCalled();
      expect(textSelector.currentSelection).toBeNull();
    });

    test('should destroy properly', () => {
      const callback = jest.fn();
      textSelector.addSelectionListener(callback);
      
      textSelector.destroy();
      
      expect(textSelector.selectionCallbacks.size).toBe(0);
      expect(textSelector.currentSelection).toBeNull();
      expect(document.removeEventListener).toHaveBeenCalled();
    });

    test('should handle destroy errors gracefully', () => {
      // Mock removeEventListener to throw
      document.removeEventListener = jest.fn(() => {
        throw new Error('Remove event listener error');
      });
      
      expect(() => textSelector.destroy()).not.toThrow();
    });
  });

  describe('Debouncing', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('should debounce selection events', () => {
      const callback = jest.fn();
      textSelector.addSelectionListener(callback);
      
      // Mock selection
      global.window.getSelection.mockReturnValue({
        toString: () => 'test text',
        rangeCount: 1,
        isCollapsed: false,
        getRangeAt: () => ({
          cloneRange: () => ({}),
          getBoundingClientRect: () => ({ top: 0, left: 0, right: 50, bottom: 20, width: 50, height: 20 })
        })
      });
      
      // Trigger multiple rapid selections
      textSelector.handleMouseUp({});
      textSelector.handleMouseUp({});
      textSelector.handleMouseUp({});
      
      // Fast forward time to trigger debounced function
      jest.advanceTimersByTime(300);
      
      // Callback should only be called once due to debouncing
      expect(callback).toHaveBeenCalledTimes(1);
    });

    test('should clear existing timer when new event occurs', () => {
      const callback = jest.fn();
      textSelector.addSelectionListener(callback);
      
      // Mock clearTimeout to verify it's called
      const originalClearTimeout = global.clearTimeout;
      global.clearTimeout = jest.fn();
      
      textSelector.debounceSelection(() => callback());
      textSelector.debounceSelection(() => callback());
      
      expect(global.clearTimeout).toHaveBeenCalled();
      
      global.clearTimeout = originalClearTimeout;
    });
  });
});