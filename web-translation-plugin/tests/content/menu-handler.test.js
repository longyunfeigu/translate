// Web Translation Plugin - Menu Handler Tests
// 菜单处理器功能测试

// Setup mocks before importing
require('../test-setup');

describe('MenuHandler', () => {
  let MenuHandler;
  let TextSelector;
  let menuHandler;
  let textSelector;

  beforeAll(() => {
    // Load the modules
    TextSelector = require('../../src/content/text-selector.js');
    MenuHandler = require('../../src/content/menu-handler.js');
    
    if (typeof TextSelector === 'object' && TextSelector.default) {
      TextSelector = TextSelector.default;
    }
    if (typeof MenuHandler === 'object' && MenuHandler.default) {
      MenuHandler = MenuHandler.default;
    }
    
    // Fallback to global variables if modules didn't export properly
    if (!TextSelector && typeof global.TextSelector !== 'undefined') {
      TextSelector = global.TextSelector;
    }
    if (!MenuHandler && typeof global.MenuHandler !== 'undefined') {
      MenuHandler = global.MenuHandler;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create TextSelector first
    textSelector = new TextSelector();
    
    // Create MenuHandler with TextSelector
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

  describe('Initialization', () => {
    test('should initialize with default properties', () => {
      expect(menuHandler.textSelector).toBe(textSelector);
      expect(menuHandler.isEnabled).toBe(true);
      expect(menuHandler.translationQueue).toEqual([]);
      expect(menuHandler.activeTranslations).toBeInstanceOf(Map);
      expect(menuHandler.config).toBeDefined();
      expect(menuHandler.config.maxQueueSize).toBe(10);
    });

    test('should bind event listeners during initialization', () => {
      expect(document.addEventListener).toHaveBeenCalledWith('contextmenu', expect.any(Function), { passive: false });
      expect(document.addEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
    });

    test('should setup message handling', () => {
      expect(chrome.runtime.onMessage.addListener).toHaveBeenCalled();
    });
  });

  describe('Message Handling', () => {
    test('should handle ping message', () => {
      const mockSendResponse = jest.fn();
      const request = { action: 'ping' };
      
      menuHandler.handleMessage(request, {}, mockSendResponse);
      
      expect(mockSendResponse).toHaveBeenCalledWith({
        pong: true,
        timestamp: expect.any(Number)
      });
    });

    test('should handle getSelectedText message', () => {
      const mockSendResponse = jest.fn();
      const request = { action: 'getSelectedText' };
      
      // Mock text selector to return text
      textSelector.getCurrentSelection = jest.fn(() => ({
        text: 'test text',
        boundingRect: { top: 10, left: 20 }
      }));
      textSelector.getTextContext = jest.fn(() => ({
        before: 'context',
        after: 'more'
      }));
      
      menuHandler.handleGetSelectedText(request, mockSendResponse);
      
      expect(mockSendResponse).toHaveBeenCalledWith({
        success: true,
        text: 'test text',
        boundingRect: { top: 10, left: 20 },
        context: { before: 'context', after: 'more' }
      });
    });

    test('should handle updateConfig message', () => {
      const mockSendResponse = jest.fn();
      const request = {
        action: 'updateConfig',
        config: { maxQueueSize: 20 },
        enabled: false
      };
      
      menuHandler.handleUpdateConfig(request, mockSendResponse);
      
      expect(menuHandler.config.maxQueueSize).toBe(20);
      expect(menuHandler.isEnabled).toBe(false);
      expect(mockSendResponse).toHaveBeenCalledWith({ success: true });
    });

    test('should handle unknown action', () => {
      const mockSendResponse = jest.fn();
      const request = { action: 'unknownAction' };
      
      menuHandler.handleMessage(request, {}, mockSendResponse);
      
      expect(mockSendResponse).toHaveBeenCalledWith({
        success: false,
        error: 'Unknown action'
      });
    });
  });

  describe('Context Menu Handling', () => {
    test('should handle context menu event with selected text', () => {
      const mockEvent = {
        type: 'contextmenu',
        preventDefault: jest.fn()
      };
      
      // Mock text selection
      textSelector.getCurrentSelection = jest.fn(() => ({
        text: 'selected text',
        boundingRect: { top: 10, left: 20 }
      }));
      
      menuHandler.handleContextMenu(mockEvent);
      
      expect(menuHandler.currentContextSelection).toBeDefined();
      expect(menuHandler.currentContextSelection.text).toBe('selected text');
    });

    test('should handle context menu event without selected text', () => {
      const mockEvent = {
        type: 'contextmenu',
        preventDefault: jest.fn()
      };
      
      // Mock no text selection
      textSelector.getCurrentSelection = jest.fn(() => null);
      
      menuHandler.handleContextMenu(mockEvent);
      
      expect(menuHandler.currentContextSelection).toBeNull();
    });
  });

  describe('Keyboard Shortcuts', () => {
    test('should handle Ctrl+Shift+T shortcut with selected text', () => {
      const mockEvent = {
        ctrlKey: true,
        shiftKey: true,
        key: 'T',
        preventDefault: jest.fn()
      };
      
      // Mock text selection
      textSelector.getCurrentSelection = jest.fn(() => ({
        text: 'shortcut text',
        boundingRect: { top: 10, left: 20 }
      }));
      
      // Mock initiate translation
      menuHandler.initiateTranslation = jest.fn();
      
      menuHandler.handleKeyboardShortcut(mockEvent);
      
      expect(mockEvent.preventDefault).toHaveBeenCalled();
      expect(menuHandler.initiateTranslation).toHaveBeenCalledWith('shortcut text', 'keyboard');
    });

    test('should ignore non-translation shortcuts', () => {
      const mockEvent = {
        ctrlKey: true,
        shiftKey: false,
        key: 'T',
        preventDefault: jest.fn()
      };
      
      menuHandler.initiateTranslation = jest.fn();
      
      menuHandler.handleKeyboardShortcut(mockEvent);
      
      expect(mockEvent.preventDefault).not.toHaveBeenCalled();
      expect(menuHandler.initiateTranslation).not.toHaveBeenCalled();
    });

    test('should show warning when no text selected for shortcut', () => {
      const mockEvent = {
        ctrlKey: true,
        shiftKey: true,
        key: 'T',
        preventDefault: jest.fn()
      };
      
      // Mock no text selection
      textSelector.getCurrentSelection = jest.fn(() => null);
      
      menuHandler.showNotification = jest.fn();
      
      menuHandler.handleKeyboardShortcut(mockEvent);
      
      expect(mockEvent.preventDefault).toHaveBeenCalled();
      expect(menuHandler.showNotification).toHaveBeenCalledWith(
        '请先选择要翻译的文本',
        'warning'
      );
    });
  });

  describe('Translation Initiation', () => {
    test('should initiate translation successfully', async () => {
      const mockText = 'test translation text';
      
      // Mock text cleaning
      textSelector.cleanSelectedText = jest.fn(text => text.trim());
      
      // Mock background message sending
      menuHandler.sendTranslationToBackground = jest.fn().mockResolvedValue({
        success: true,
        data: { translatedText: '测试翻译文本' }
      });
      
      // Mock notification
      menuHandler.showTranslationNotification = jest.fn();
      
      const result = await menuHandler.initiateTranslation(mockText);
      
      expect(textSelector.cleanSelectedText).toHaveBeenCalledWith(mockText);
      expect(menuHandler.sendTranslationToBackground).toHaveBeenCalled();
      expect(result.translatedText).toBe('测试翻译文本');
      expect(menuHandler.showTranslationNotification).toHaveBeenCalledTimes(2); // started and completed
    });

    test('should handle empty text after cleaning', async () => {
      textSelector.cleanSelectedText = jest.fn(() => '');
      
      await expect(menuHandler.initiateTranslation('   ')).rejects.toThrow('Text is empty after cleaning');
    });

    test('should handle text too long', async () => {
      const longText = 'a'.repeat(6000);
      textSelector.cleanSelectedText = jest.fn(text => text);
      
      await expect(menuHandler.initiateTranslation(longText)).rejects.toThrow('Text is too long');
    });

    test('should handle full translation queue', async () => {
      // Fill up the queue
      for (let i = 0; i < 10; i++) {
        menuHandler.translationQueue.push({ id: `test_${i}` });
      }
      
      textSelector.cleanSelectedText = jest.fn(text => text.trim());
      
      await expect(menuHandler.initiateTranslation('test')).rejects.toThrow('Translation queue is full');
    });

    test('should handle translation failure', async () => {
      textSelector.cleanSelectedText = jest.fn(text => text.trim());
      
      // Mock failed translation
      menuHandler.sendTranslationToBackground = jest.fn().mockResolvedValue({
        success: false,
        error: 'Translation failed'
      });
      
      menuHandler.showTranslationNotification = jest.fn();
      
      await expect(menuHandler.initiateTranslation('test')).rejects.toThrow('Translation failed');
      expect(menuHandler.showTranslationNotification).toHaveBeenCalledWith(
        'test',
        'failed',
        'Translation failed'
      );
    });
  });

  describe('Background Communication', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('should send message to background successfully', async () => {
      const mockRequest = { action: 'translate', text: 'test' };
      const mockResponse = { success: true, data: 'result' };
      
      chrome.runtime.sendMessage.mockImplementation((request, callback) => {
        setTimeout(() => callback(mockResponse), 100);
      });
      
      const promise = menuHandler.sendTranslationToBackground(mockRequest);
      
      // Fast forward timers
      jest.advanceTimersByTime(100);
      
      const result = await promise;
      expect(result).toEqual(mockResponse);
    });

    test('should handle background communication timeout', async () => {
      const mockRequest = { action: 'translate', text: 'test' };
      
      chrome.runtime.sendMessage.mockImplementation(() => {
        // Don't call callback to simulate timeout
      });
      
      const promise = menuHandler.sendTranslationToBackground(mockRequest);
      
      // Fast forward past timeout
      jest.advanceTimersByTime(31000);
      
      await expect(promise).rejects.toThrow('Translation request timeout');
    });

    test('should handle chrome runtime error', async () => {
      const mockRequest = { action: 'translate', text: 'test' };
      
      chrome.runtime.lastError = { message: 'Runtime error' };
      chrome.runtime.sendMessage.mockImplementation((request, callback) => {
        callback();
      });
      
      await expect(menuHandler.sendTranslationToBackground(mockRequest)).rejects.toThrow('Runtime error');
      
      chrome.runtime.lastError = null;
    });
  });

  describe('Notification System', () => {
    test('should show translation notification for different states', () => {
      // Mock DOM operations
      const mockNotification = {
        style: { cssText: '', opacity: '0' },
        textContent: '',
        addEventListener: jest.fn(),
        remove: jest.fn(),
        parentNode: document.body
      };
      
      document.createElement.mockReturnValue(mockNotification);
      document.body.appendChild = jest.fn();
      
      // Test started state
      menuHandler.showTranslationNotification('test text', 'started');
      expect(mockNotification.textContent).toContain('正在翻译');
      
      // Test completed state
      menuHandler.showTranslationNotification('test text', 'completed', {
        translatedText: '测试文本'
      });
      expect(mockNotification.textContent).toContain('翻译完成');
      
      // Test failed state
      menuHandler.showTranslationNotification('test text', 'failed', 'Error message');
      expect(mockNotification.textContent).toContain('翻译失败');
    });

    test('should show general notification', () => {
      const mockNotification = {
        style: { cssText: '', opacity: '0' },
        textContent: '',
        className: '',
        addEventListener: jest.fn(),
        remove: jest.fn(),
        parentNode: document.body
      };
      
      document.createElement.mockReturnValue(mockNotification);
      
      menuHandler.showNotification('Test message', 'info', '#123456');
      
      expect(mockNotification.textContent).toBe('Test message');
      expect(mockNotification.style.cssText).toContain('#123456');
      expect(document.body.appendChild).toHaveBeenCalledWith(mockNotification);
    });

    test('should remove existing notification before showing new one', () => {
      const existingNotification = { remove: jest.fn() };
      document.querySelector.mockReturnValue(existingNotification);
      
      const mockNotification = {
        style: { cssText: '', opacity: '0' },
        textContent: '',
        className: '',
        addEventListener: jest.fn()
      };
      
      document.createElement.mockReturnValue(mockNotification);
      
      menuHandler.showNotification('Test');
      
      expect(existingNotification.remove).toHaveBeenCalled();
    });
  });

  describe('Translation ID Generation', () => {
    test('should generate unique translation IDs', () => {
      const id1 = menuHandler.generateTranslationId();
      const id2 = menuHandler.generateTranslationId();
      
      expect(id1).toMatch(/^tr_\d+_[a-z0-9]+$/);
      expect(id2).toMatch(/^tr_\d+_[a-z0-9]+$/);
      expect(id1).not.toBe(id2);
    });

    test('should generate IDs with correct format', () => {
      const id = menuHandler.generateTranslationId();
      const parts = id.split('_');
      
      expect(parts).toHaveLength(3);
      expect(parts[0]).toBe('tr');
      expect(parts[1]).toMatch(/^\d+$/); // timestamp
      expect(parts[2]).toMatch(/^[a-z0-9]+$/); // random string
    });
  });

  describe('Translation Statistics', () => {
    test('should get translation statistics', () => {
      // Add some test translations
      menuHandler.activeTranslations.set('id1', { status: 'completed' });
      menuHandler.activeTranslations.set('id2', { status: 'failed' });
      menuHandler.activeTranslations.set('id3', { status: 'queued' });
      menuHandler.translationQueue.push({ id: 'queue1' });
      
      const stats = menuHandler.getTranslationStats();
      
      expect(stats.total).toBe(3);
      expect(stats.completed).toBe(1);
      expect(stats.failed).toBe(1);
      expect(stats.queued).toBe(1);
      expect(stats.active).toBe(1);
    });

    test('should get empty statistics initially', () => {
      const stats = menuHandler.getTranslationStats();
      
      expect(stats.total).toBe(0);
      expect(stats.queued).toBe(0);
      expect(stats.completed).toBe(0);
      expect(stats.failed).toBe(0);
      expect(stats.active).toBe(0);
    });
  });

  describe('Cleanup', () => {
    test('should cleanup expired translations', () => {
      const oldTimestamp = Date.now() - (6 * 60 * 1000); // 6 minutes ago
      const newTimestamp = Date.now() - (2 * 60 * 1000); // 2 minutes ago
      
      // Add expired and current translations
      menuHandler.translationQueue.push(
        { id: 'old1', timestamp: oldTimestamp },
        { id: 'new1', timestamp: newTimestamp }
      );
      
      menuHandler.activeTranslations.set('old2', { timestamp: oldTimestamp });
      menuHandler.activeTranslations.set('new2', { timestamp: newTimestamp });
      
      menuHandler.cleanupExpiredTranslations();
      
      expect(menuHandler.translationQueue).toHaveLength(1);
      expect(menuHandler.translationQueue[0].id).toBe('new1');
      expect(menuHandler.activeTranslations.has('old2')).toBe(false);
      expect(menuHandler.activeTranslations.has('new2')).toBe(true);
    });
  });

  describe('Enable/Disable', () => {
    test('should enable and disable menu handler', () => {
      expect(menuHandler.isEnabled).toBe(true);
      
      menuHandler.setEnabled(false);
      expect(menuHandler.isEnabled).toBe(false);
      
      menuHandler.setEnabled(true);
      expect(menuHandler.isEnabled).toBe(true);
    });

    test('should not handle events when disabled', () => {
      menuHandler.setEnabled(false);
      
      const mockEvent = {
        ctrlKey: true,
        shiftKey: true,
        key: 'T',
        preventDefault: jest.fn()
      };
      
      menuHandler.initiateTranslation = jest.fn();
      
      menuHandler.handleKeyboardShortcut(mockEvent);
      
      expect(menuHandler.initiateTranslation).not.toHaveBeenCalled();
    });
  });

  describe('Destruction', () => {
    test('should destroy properly', () => {
      // Add some data to clean up
      menuHandler.translationQueue.push({ id: 'test' });
      menuHandler.activeTranslations.set('test', {});
      
      // Mock notifications in DOM
      const mockNotifications = [
        { remove: jest.fn() },
        { remove: jest.fn() }
      ];
      document.querySelectorAll.mockReturnValue(mockNotifications);
      
      menuHandler.destroy();
      
      expect(menuHandler.translationQueue).toEqual([]);
      expect(menuHandler.activeTranslations.size).toBe(0);
      expect(document.removeEventListener).toHaveBeenCalledWith('contextmenu', expect.any(Function));
      expect(document.removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
      
      mockNotifications.forEach(notification => {
        expect(notification.remove).toHaveBeenCalled();
      });
    });

    test('should handle destruction errors gracefully', () => {
      // Mock removeEventListener to throw
      document.removeEventListener = jest.fn(() => {
        throw new Error('Remove listener error');
      });
      
      expect(() => menuHandler.destroy()).not.toThrow();
    });
  });
});