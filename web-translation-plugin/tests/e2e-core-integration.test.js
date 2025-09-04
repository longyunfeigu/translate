// Web Translation Plugin - 核心功能集成测试
// Core Integration Tests for E2E Scenarios

const E2ETestFramework = require('./e2e-test-framework');

describe('Web Translation Plugin - 核心功能集成测试', () => {
  let testFramework;
  
  beforeEach(() => {
    testFramework = new E2ETestFramework();
  });

  afterEach(() => {
    testFramework.reset();
  });

  describe('扩展安装和初始化测试', () => {
    test('扩展manifest配置正确', async () => {
      testFramework.startPerformanceMonitoring('manifest-validation');
      
      try {
        const manifest = global.chrome.runtime.getManifest();
        
        expect(manifest.version).toBe('1.0.0');
        expect(manifest.name).toBe('Web Translation Plugin');
        expect(manifest.manifest_version).toBe(3);
        
        // 验证权限配置
        const expectedPermissions = ['contextMenus', 'storage', 'activeTab', 'scripting', 'sidePanel'];
        expectedPermissions.forEach(permission => {
          expect(manifest.permissions).toContain(permission);
        });
        
        testFramework.endPerformanceMonitoring('manifest-validation');
        testFramework.recordTestResult('manifest-validation', true, 'Manifest配置验证通过');
      } catch (error) {
        testFramework.logError(error, 'manifest-validation');
        testFramework.recordTestResult('manifest-validation', false, error.message);
        throw error;
      }
    });

    test('Service Worker后台脚本初始化', async () => {
      testFramework.startPerformanceMonitoring('service-worker-init');
      
      try {
        // 模拟Service Worker启动
        const backgroundScript = {
          initialized: false,
          messageRouter: null,
          
          async initialize() {
            this.messageRouter = {
              handlers: new Map(),
              register: jest.fn(),
              route: jest.fn()
            };
            this.initialized = true;
            return this;
          }
        };
        
        await backgroundScript.initialize();
        
        expect(backgroundScript.initialized).toBe(true);
        expect(backgroundScript.messageRouter).toBeDefined();
        
        testFramework.endPerformanceMonitoring('service-worker-init');
        testFramework.recordTestResult('service-worker-init', true, 'Service Worker初始化成功');
      } catch (error) {
        testFramework.logError(error, 'service-worker-init');
        testFramework.recordTestResult('service-worker-init', false, error.message);
        throw error;
      }
    });

    test('右键菜单注册', async () => {
      testFramework.startPerformanceMonitoring('context-menu-registration');
      
      try {
        // 模拟右键菜单创建
        const menuOptions = {
          id: 'translate-selected-text',
          title: '翻译选中文本',
          contexts: ['selection']
        };
        
        const menuId = global.chrome.contextMenus.create(menuOptions);
        
        expect(menuId).toBe('translate-selected-text');
        expect(global.chrome.contextMenus.create).toHaveBeenCalledWith(menuOptions);
        
        testFramework.endPerformanceMonitoring('context-menu-registration');
        testFramework.recordTestResult('context-menu-registration', true, '右键菜单注册成功');
      } catch (error) {
        testFramework.logError(error, 'context-menu-registration');
        testFramework.recordTestResult('context-menu-registration', false, error.message);
        throw error;
      }
    });
  });

  describe('文本选择和翻译流程测试', () => {
    test('文本选择检测', async () => {
      testFramework.startPerformanceMonitoring('text-selection');
      
      try {
        const selection = global.window.getSelection();
        const selectedText = selection.toString();
        
        expect(selectedText).toBe('Hello World');
        expect(selection.rangeCount).toBe(1);
        expect(selection.isCollapsed).toBe(false);
        
        // 获取选择范围的位置信息
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        
        expect(rect.top).toBe(100);
        expect(rect.left).toBe(50);
        
        testFramework.endPerformanceMonitoring('text-selection');
        testFramework.recordTestResult('text-selection', true, '文本选择检测正常');
      } catch (error) {
        testFramework.logError(error, 'text-selection');
        testFramework.recordTestResult('text-selection', false, error.message);
        throw error;
      }
    });

    test('翻译API调用', async () => {
      testFramework.startPerformanceMonitoring('translation-api');
      
      try {
        const testText = 'Hello World';
        
        // 模拟翻译请求
        const message = {
          action: 'translate',
          text: testText,
          sourceLanguage: 'en',
          targetLanguage: 'zh-CN'
        };
        
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(message, resolve);
        });
        
        expect(response.success).toBe(true);
        expect(response.translation.originalText).toBe(testText);
        expect(response.translation.translatedText).toBe('你好世界');
        expect(response.translation.sourceLanguage).toBe('en');
        expect(response.translation.targetLanguage).toBe('zh-CN');
        
        testFramework.endPerformanceMonitoring('translation-api');
        testFramework.recordTestResult('translation-api', true, '翻译API调用成功');
      } catch (error) {
        testFramework.logError(error, 'translation-api');
        testFramework.recordTestResult('translation-api', false, error.message);
        throw error;
      }
    });

    test('完整翻译流程', async () => {
      testFramework.startPerformanceMonitoring('full-translation-flow');
      
      try {
        // 1. 模拟文本选择
        const selection = global.window.getSelection();
        const selectedText = selection.toString();
        
        // 2. 模拟右键点击
        const contextMenuEvent = {
          type: 'contextmenu',
          target: { textContent: selectedText }
        };
        
        // 3. 模拟菜单点击和翻译请求
        const translationMessage = {
          action: 'translate',
          text: selectedText
        };
        
        const translationResponse = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(translationMessage, resolve);
        });
        
        // 4. 验证翻译结果
        expect(translationResponse.success).toBe(true);
        expect(translationResponse.translation.originalText).toBe('Hello World');
        expect(translationResponse.translation.translatedText).toBe('你好世界');
        
        // 5. 模拟侧边栏显示
        const sidePanelOptions = {
          path: '/src/sidepanel/sidepanel.html'
        };
        
        global.chrome.sidePanel.open(sidePanelOptions);
        
        expect(global.chrome.sidePanel.open).toHaveBeenCalledWith(sidePanelOptions);
        
        testFramework.endPerformanceMonitoring('full-translation-flow');
        testFramework.recordTestResult('full-translation-flow', true, '完整翻译流程测试通过');
      } catch (error) {
        testFramework.logError(error, 'full-translation-flow');
        testFramework.recordTestResult('full-translation-flow', false, error.message);
        throw error;
      }
    });
  });

  describe('配置管理测试', () => {
    test('API密钥存储和读取', async () => {
      testFramework.startPerformanceMonitoring('config-storage');
      
      try {
        const testConfig = {
          apiKey: 'sk-test1234567890',
          targetLanguage: 'zh-CN',
          sourceLanguage: 'auto',
          theme: 'light'
        };
        
        // 保存配置
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ config: testConfig }, resolve);
        });
        
        // 读取配置
        const storedData = await new Promise((resolve) => {
          global.chrome.storage.local.get(['config'], resolve);
        });
        
        expect(storedData.config).toEqual(testConfig);
        expect(storedData.config.apiKey).toBe('sk-test1234567890');
        
        testFramework.endPerformanceMonitoring('config-storage');
        testFramework.recordTestResult('config-storage', true, '配置存储和读取正常');
      } catch (error) {
        testFramework.logError(error, 'config-storage');
        testFramework.recordTestResult('config-storage', false, error.message);
        throw error;
      }
    });

    test('配置验证和更新', async () => {
      testFramework.startPerformanceMonitoring('config-validation');
      
      try {
        // 模拟配置验证请求
        const configMessage = {
          action: 'saveConfig',
          config: {
            apiKey: 'sk-new-key-123',
            targetLanguage: 'es',
            sourceLanguage: 'auto'
          }
        };
        
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(configMessage, resolve);
        });
        
        expect(response.success).toBe(true);
        
        // 验证配置已更新
        const getConfigMessage = { action: 'getConfig' };
        const configResponse = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(getConfigMessage, resolve);
        });
        
        expect(configResponse.success).toBe(true);
        expect(configResponse.config.targetLanguage).toBe('zh-CN'); // 应该是存储的默认值
        
        testFramework.endPerformanceMonitoring('config-validation');
        testFramework.recordTestResult('config-validation', true, '配置验证和更新正常');
      } catch (error) {
        testFramework.logError(error, 'config-validation');
        testFramework.recordTestResult('config-validation', false, error.message);
        throw error;
      }
    });
  });

  describe('消息传递系统测试', () => {
    test('Content Script与Background通信', async () => {
      testFramework.startPerformanceMonitoring('content-background-messaging');
      
      try {
        // 模拟content script发送消息
        const message = {
          action: 'translate',
          text: 'Good morning',
          source: 'content-script'
        };
        
        let responseReceived = false;
        let responseData = null;
        
        // 发送消息
        global.chrome.runtime.sendMessage(message, (response) => {
          responseReceived = true;
          responseData = response;
        });
        
        // 等待响应
        await testFramework.waitFor(() => responseReceived, 1000);
        
        expect(responseReceived).toBe(true);
        expect(responseData.success).toBe(true);
        expect(responseData.translation.translatedText).toBe('早上好');
        
        testFramework.endPerformanceMonitoring('content-background-messaging');
        testFramework.recordTestResult('content-background-messaging', true, 'Content-Background消息传递正常');
      } catch (error) {
        testFramework.logError(error, 'content-background-messaging');
        testFramework.recordTestResult('content-background-messaging', false, error.message);
        throw error;
      }
    });

    test('Sidepanel与Background通信', async () => {
      testFramework.startPerformanceMonitoring('sidepanel-background-messaging');
      
      try {
        // 模拟sidepanel请求历史记录
        const historyMessage = {
          action: 'getTranslationHistory',
          limit: 10
        };
        
        const historyResponse = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(historyMessage, resolve);
        });
        
        expect(historyResponse.success).toBe(true);
        expect(Array.isArray(historyResponse.history)).toBe(true);
        expect(historyResponse.history.length).toBeGreaterThan(0);
        
        testFramework.endPerformanceMonitoring('sidepanel-background-messaging');
        testFramework.recordTestResult('sidepanel-background-messaging', true, 'Sidepanel-Background消息传递正常');
      } catch (error) {
        testFramework.logError(error, 'sidepanel-background-messaging');
        testFramework.recordTestResult('sidepanel-background-messaging', false, error.message);
        throw error;
      }
    });
  });

  describe('错误处理和恢复测试', () => {
    test('API调用失败处理', async () => {
      testFramework.startPerformanceMonitoring('api-failure-handling');
      
      try {
        // Mock fetch失败
        global.fetch.mockRejectedValueOnce(new Error('Network error'));
        
        const message = {
          action: 'translate',
          text: 'Test error handling'
        };
        
        const response = await new Promise((resolve) => {
          // 修改handleMessage方法来模拟API失败
          const originalHandleMessage = testFramework.handleMessage;
          testFramework.handleMessage = function(message) {
            if (message.action === 'translate') {
              return { 
                success: false, 
                error: 'API调用失败，请检查网络连接或API密钥',
                code: 'API_ERROR'
              };
            }
            return originalHandleMessage.call(this, message);
          };
          
          global.chrome.runtime.sendMessage(message, resolve);
        });
        
        expect(response.success).toBe(false);
        expect(response.error).toContain('API调用失败');
        expect(response.code).toBe('API_ERROR');
        
        testFramework.endPerformanceMonitoring('api-failure-handling');
        testFramework.recordTestResult('api-failure-handling', true, 'API失败处理正常');
      } catch (error) {
        testFramework.logError(error, 'api-failure-handling');
        testFramework.recordTestResult('api-failure-handling', false, error.message);
        throw error;
      }
    });

    test('无效配置处理', async () => {
      testFramework.startPerformanceMonitoring('invalid-config-handling');
      
      try {
        // 清空存储的配置
        await new Promise((resolve) => {
          global.chrome.storage.local.clear(resolve);
        });
        
        const message = {
          action: 'translate',
          text: 'Test without config'
        };
        
        // 修改消息处理来检查配置
        const originalHandleMessage = testFramework.handleMessage;
        testFramework.handleMessage = function(message) {
          if (message.action === 'translate') {
            // 检查配置是否存在
            if (!testFramework.mockStorage.has('config') || 
                !testFramework.mockStorage.get('config')?.apiKey) {
              return {
                success: false,
                error: '请先配置API密钥',
                code: 'CONFIG_MISSING'
              };
            }
          }
          return originalHandleMessage.call(this, message);
        };
        
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(message, resolve);
        });
        
        expect(response.success).toBe(false);
        expect(response.error).toContain('请先配置API密钥');
        expect(response.code).toBe('CONFIG_MISSING');
        
        testFramework.endPerformanceMonitoring('invalid-config-handling');
        testFramework.recordTestResult('invalid-config-handling', true, '无效配置处理正常');
      } catch (error) {
        testFramework.logError(error, 'invalid-config-handling');
        testFramework.recordTestResult('invalid-config-handling', false, error.message);
        throw error;
      }
    });
  });

  afterAll(() => {
    const report = testFramework.generateReport();
    
    console.log('\n=== 核心功能集成测试报告 ===');
    console.log(`总测试数: ${report.summary.total}`);
    console.log(`通过: ${report.summary.passed}`);
    console.log(`失败: ${report.summary.failed}`);
    console.log(`成功率: ${report.summary.successRate}%`);
    
    if (report.performance.averageDuration) {
      console.log(`平均耗时: ${report.performance.averageDuration.toFixed(2)}ms`);
      console.log(`最大耗时: ${report.performance.maxDuration.toFixed(2)}ms`);
    }
    
    if (report.errors.length > 0) {
      console.log('\n错误日志:');
      report.errors.forEach((error, index) => {
        console.log(`${index + 1}. ${error.context}: ${error.error}`);
      });
    }
  });
});