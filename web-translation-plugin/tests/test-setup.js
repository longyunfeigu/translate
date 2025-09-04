// Web Translation Plugin - Test Setup
// 测试环境设置，包含通用的Mock和配置

// Mock Chrome Extension API
global.chrome = {
  runtime: {
    onMessage: {
      addListener: jest.fn(),
    },
    sendMessage: jest.fn((message, callback) => {
      if (callback) {
        setTimeout(() => callback({ success: true }), 10);
      }
    }),
    lastError: null,
    getManifest: jest.fn(() => ({
      version: '1.0.0'
    }))
  },
  contextMenus: {
    create: jest.fn(),
    update: jest.fn(),
    removeAll: jest.fn(),
    onClicked: {
      addListener: jest.fn(),
    },
  },
  storage: {
    local: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn(),
    },
    sync: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn(),
    },
  },
  tabs: {
    sendMessage: jest.fn(),
  },
};

// Mock DOM APIs
const mockElement = {
  style: { cssText: '' },
  textContent: '',
  innerHTML: '',
  className: '',
  classList: {
    add: jest.fn(),
    remove: jest.fn(),
    contains: jest.fn(),
  },
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  appendChild: jest.fn(),
  removeChild: jest.fn(),
  remove: jest.fn(),
  parentNode: null,
  tagName: 'DIV',
  contentEditable: 'false',
  isContentEditable: false,
  type: null,
};

global.document = {
  readyState: 'complete',
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  createElement: jest.fn(() => ({ ...mockElement })),
  querySelector: jest.fn(),
  querySelectorAll: jest.fn(() => []),
  createTreeWalker: jest.fn(() => ({
    nextNode: jest.fn(() => null)
  })),
  body: {
    appendChild: jest.fn(),
    removeChild: jest.fn(),
  },
};

// Mock Selection API
const mockRange = {
  cloneRange: jest.fn(() => mockRange),
  getBoundingClientRect: jest.fn(() => ({
    top: 10, 
    left: 10, 
    right: 50, 
    bottom: 30, 
    width: 40, 
    height: 20
  })),
  commonAncestorContainer: {
    textContent: 'some context test selection more context'
  },
  startContainer: null,
  endContainer: null,
  startOffset: 12,
  endOffset: 25,
};

const mockSelection = {
  toString: jest.fn(() => 'test selection'),
  removeAllRanges: jest.fn(),
  rangeCount: 1,
  isCollapsed: false,
  anchorNode: null,
  focusNode: null,
  getRangeAt: jest.fn(() => mockRange),
};

global.window = {
  getSelection: jest.fn(() => mockSelection),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  location: {
    href: 'https://example.com',
  },
  requestAnimationFrame: jest.fn(cb => setTimeout(cb, 16)),
  setTimeout: global.setTimeout,
  clearTimeout: global.clearTimeout,
  setInterval: global.setInterval,
  clearInterval: global.clearInterval,
};

// Mock NodeFilter for TreeWalker
global.NodeFilter = {
  SHOW_TEXT: 4,
  SHOW_ELEMENT: 1,
  SHOW_ALL: 0xFFFFFFFF,
};

// Global test utilities
global.mockUtils = {
  createMockElement: (tagName = 'div', properties = {}) => ({
    ...mockElement,
    tagName: tagName.toUpperCase(),
    ...properties
  }),
  
  createMockSelection: (text = 'test selection', options = {}) => ({
    ...mockSelection,
    toString: jest.fn(() => text),
    ...options
  }),
  
  createMockRange: (options = {}) => ({
    ...mockRange,
    ...options
  }),
  
  resetAllMocks: () => {
    Object.values(global.chrome.runtime).forEach(api => {
      if (api && typeof api.mockClear === 'function') {
        api.mockClear();
      }
    });
    
    Object.values(global.chrome.contextMenus).forEach(api => {
      if (api && typeof api.mockClear === 'function') {
        api.mockClear();
      }
    });
    
    Object.values(global.document).forEach(api => {
      if (api && typeof api.mockClear === 'function') {
        api.mockClear();
      }
    });
    
    Object.values(global.window).forEach(api => {
      if (api && typeof api.mockClear === 'function') {
        api.mockClear();
      }
    });
  }
};

// Console setup - suppress console.log in tests unless explicitly needed
const originalConsole = { ...console };
global.console = {
  ...console,
  log: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Restore console for specific tests when needed
global.restoreConsole = () => {
  global.console = originalConsole;
};

// Test environment detection
global.isTestEnvironment = true;

// Mock fetch for API calls
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({}),
    text: () => Promise.resolve(''),
  })
);

// Error handling for tests
global.addEventListener('error', (event) => {
  if (!event.error.message.includes('test')) {
    console.error('Unhandled test error:', event.error);
  }
});

global.addEventListener('unhandledrejection', (event) => {
  if (!event.reason.message.includes('test')) {
    console.error('Unhandled test promise rejection:', event.reason);
  }
});

module.exports = global;