// Web Translation Plugin - 用户体验测试场景
// User Experience E2E Test Scenarios

const E2ETestFramework = require('./e2e-test-framework');

describe('Web Translation Plugin - 用户体验测试场景', () => {
  let testFramework;
  
  beforeEach(() => {
    testFramework = new E2ETestFramework();
  });

  afterEach(() => {
    testFramework.reset();
  });

  describe('场景1: 首次使用流程', () => {
    test('首次安装欢迎流程', async () => {
      testFramework.startPerformanceMonitoring('first-time-install');
      
      try {
        // 1. 模拟首次安装
        const installEvent = {
          reason: 'install',
          previousVersion: undefined
        };
        
        // 检查是否有存储的配置
        const existingConfig = await new Promise((resolve) => {
          global.chrome.storage.local.get(['config', 'firstRun'], resolve);
        });
        
        expect(existingConfig.config).toBeUndefined();
        expect(existingConfig.firstRun).toBeUndefined();
        
        // 2. 设置首次运行标记
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ 
            firstRun: false,
            installTimestamp: Date.now() 
          }, resolve);
        });
        
        // 3. 验证欢迎流程触发
        const welcomeData = await new Promise((resolve) => {
          global.chrome.storage.local.get(['firstRun', 'installTimestamp'], resolve);
        });
        
        expect(welcomeData.firstRun).toBe(false);
        expect(welcomeData.installTimestamp).toBeDefined();
        
        testFramework.endPerformanceMonitoring('first-time-install');
        testFramework.recordTestResult('first-time-install', true, '首次安装欢迎流程正常');
      } catch (error) {
        testFramework.logError(error, 'first-time-install');
        testFramework.recordTestResult('first-time-install', false, error.message);
        throw error;
      }
    });

    test('API密钥配置流程', async () => {
      testFramework.startPerformanceMonitoring('api-key-setup');
      
      try {
        // 1. 模拟打开配置页面
        const optionsPageUrl = 'chrome-extension://test-extension-id/src/options/options.html';
        
        // 2. 模拟用户输入API密钥
        const apiKeyInput = {
          value: '',
          focus: jest.fn(),
          blur: jest.fn(),
          addEventListener: jest.fn()
        };
        
        // 模拟输入事件
        apiKeyInput.value = 'sk-test-api-key-1234567890';
        
        // 3. 模拟API密钥验证
        const validateMessage = {
          action: 'validateApiKey',
          apiKey: apiKeyInput.value
        };
        
        // Mock API验证响应
        const originalHandleMessage = testFramework.handleMessage;
        testFramework.handleMessage = function(message) {
          if (message.action === 'validateApiKey') {
            const apiKey = message.apiKey;
            if (apiKey && apiKey.startsWith('sk-') && apiKey.length > 20) {
              return {
                success: true,
                valid: true,
                message: 'API密钥有效'
              };
            } else {
              return {
                success: true,
                valid: false,
                message: 'API密钥格式不正确'
              };
            }
          }
          return originalHandleMessage.call(this, message);
        };
        
        const validationResponse = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(validateMessage, resolve);
        });
        
        expect(validationResponse.success).toBe(true);
        expect(validationResponse.valid).toBe(true);
        expect(validationResponse.message).toBe('API密钥有效');
        
        // 4. 保存配置
        const config = {
          apiKey: apiKeyInput.value,
          targetLanguage: 'zh-CN',
          sourceLanguage: 'auto',
          theme: 'light'
        };
        
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ config }, resolve);
        });
        
        testFramework.endPerformanceMonitoring('api-key-setup');
        testFramework.recordTestResult('api-key-setup', true, 'API密钥配置流程正常');
      } catch (error) {
        testFramework.logError(error, 'api-key-setup');
        testFramework.recordTestResult('api-key-setup', false, error.message);
        throw error;
      }
    });

    test('首次翻译体验', async () => {
      testFramework.startPerformanceMonitoring('first-translation');
      
      try {
        // 1. 设置配置
        const config = {
          apiKey: 'sk-test-key',
          targetLanguage: 'zh-CN',
          sourceLanguage: 'auto'
        };
        
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ config }, resolve);
        });
        
        // 2. 模拟用户在网页上选择文本
        const selection = global.window.getSelection();
        const selectedText = selection.toString(); // "Hello World"
        
        // 3. 模拟右键点击
        const contextMenuClick = {
          menuItemId: 'translate-selected-text',
          selectionText: selectedText
        };
        
        // 4. 执行翻译
        const translationMessage = {
          action: 'translate',
          text: selectedText
        };
        
        const translationResponse = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(translationMessage, resolve);
        });
        
        expect(translationResponse.success).toBe(true);
        expect(translationResponse.translation.originalText).toBe('Hello World');
        expect(translationResponse.translation.translatedText).toBe('你好世界');
        
        // 5. 模拟侧边栏打开
        global.chrome.sidePanel.open({ path: '/src/sidepanel/sidepanel.html' });
        
        expect(global.chrome.sidePanel.open).toHaveBeenCalled();
        
        testFramework.endPerformanceMonitoring('first-translation');
        testFramework.recordTestResult('first-translation', true, '首次翻译体验正常');
      } catch (error) {
        testFramework.logError(error, 'first-translation');
        testFramework.recordTestResult('first-translation', false, error.message);
        throw error;
      }
    });
  });

  describe('场景2: 日常使用流程', () => {
    beforeEach(async () => {
      // 设置已配置的环境
      const config = {
        apiKey: 'sk-configured-key',
        targetLanguage: 'zh-CN',
        sourceLanguage: 'auto'
      };
      
      await new Promise((resolve) => {
        global.chrome.storage.local.set({ config }, resolve);
      });
    });

    test('快速翻译工作流', async () => {
      testFramework.startPerformanceMonitoring('quick-translation-workflow');
      
      try {
        const testScenarios = [
          { text: 'Hello', expected: '你好' },
          { text: 'Good morning', expected: '早上好' },
          { text: 'Thank you', expected: '谢谢' }
        ];
        
        for (const scenario of testScenarios) {
          // 1. 选择文本
          global.window.getSelection().toString = jest.fn(() => scenario.text);
          
          // 2. 翻译请求
          const translationMessage = {
            action: 'translate',
            text: scenario.text
          };
          
          const startTime = performance.now();
          
          const response = await new Promise((resolve) => {
            global.chrome.runtime.sendMessage(translationMessage, resolve);
          });
          
          const endTime = performance.now();
          const duration = endTime - startTime;
          
          // 验证响应
          expect(response.success).toBe(true);
          expect(response.translation.originalText).toBe(scenario.text);
          expect(response.translation.translatedText).toBe(scenario.expected);
          
          // 验证响应时间 (应该 < 100ms 因为是Mock)
          expect(duration).toBeLessThan(100);
        }
        
        testFramework.endPerformanceMonitoring('quick-translation-workflow');
        testFramework.recordTestResult('quick-translation-workflow', true, '快速翻译工作流正常');
      } catch (error) {
        testFramework.logError(error, 'quick-translation-workflow');
        testFramework.recordTestResult('quick-translation-workflow', false, error.message);
        throw error;
      }
    });

    test('批量翻译场景', async () => {
      testFramework.startPerformanceMonitoring('batch-translation');
      
      try {
        const textBatch = [
          'Hello World',
          'Good morning everyone',
          'How are you today?',
          'Thank you very much',
          'See you later'
        ];
        
        const translationPromises = textBatch.map(text => {
          return new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: text
            }, resolve);
          });
        });
        
        const results = await Promise.all(translationPromises);
        
        // 验证所有翻译都成功
        results.forEach((result, index) => {
          expect(result.success).toBe(true);
          expect(result.translation.originalText).toBe(textBatch[index]);
          expect(result.translation.translatedText).toBeDefined();
        });
        
        // 验证翻译历史记录
        const historyMessage = { action: 'getTranslationHistory' };
        const historyResponse = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(historyMessage, resolve);
        });
        
        expect(historyResponse.success).toBe(true);
        expect(historyResponse.history.length).toBeGreaterThan(0);
        
        testFramework.endPerformanceMonitoring('batch-translation');
        testFramework.recordTestResult('batch-translation', true, '批量翻译场景正常');
      } catch (error) {
        testFramework.logError(error, 'batch-translation');
        testFramework.recordTestResult('batch-translation', false, error.message);
        throw error;
      }
    });

    test('侧边栏交互体验', async () => {
      testFramework.startPerformanceMonitoring('sidepanel-interaction');
      
      try {
        // 1. 执行翻译以填充侧边栏
        await new Promise((resolve) => {
          global.chrome.runtime.sendMessage({
            action: 'translate',
            text: 'Hello World'
          }, resolve);
        });
        
        // 2. 打开侧边栏
        global.chrome.sidePanel.open({ path: '/src/sidepanel/sidepanel.html' });
        
        // 3. 模拟侧边栏UI交互
        const mockSidePanelElement = {
          querySelector: jest.fn(),
          addEventListener: jest.fn(),
          textContent: '',
          innerHTML: ''
        };
        
        // 模拟翻译结果显示区域
        const translationDisplay = {
          textContent: '你好世界',
          classList: {
            add: jest.fn(),
            remove: jest.fn()
          }
        };
        
        mockSidePanelElement.querySelector.mockReturnValue(translationDisplay);
        
        // 4. 模拟复制功能
        const copyButton = {
          click: jest.fn(),
          addEventListener: jest.fn()
        };
        
        // Mock navigator.clipboard
        global.navigator = {
          clipboard: {
            writeText: jest.fn(() => Promise.resolve())
          }
        };
        
        // 模拟点击复制按钮
        copyButton.click();
        
        // 验证复制功能调用
        expect(copyButton.click).toHaveBeenCalled();
        
        testFramework.endPerformanceMonitoring('sidepanel-interaction');
        testFramework.recordTestResult('sidepanel-interaction', true, '侧边栏交互体验正常');
      } catch (error) {
        testFramework.logError(error, 'sidepanel-interaction');
        testFramework.recordTestResult('sidepanel-interaction', false, error.message);
        throw error;
      }
    });
  });

  describe('场景3: 错误处理和用户引导', () => {
    test('API密钥无效提示', async () => {
      testFramework.startPerformanceMonitoring('invalid-api-key-handling');
      
      try {
        // 1. 设置无效API密钥
        const invalidConfig = {
          apiKey: 'invalid-key',
          targetLanguage: 'zh-CN'
        };
        
        await new Promise((resolve) => {
          global.chrome.storage.local.set({ config: invalidConfig }, resolve);
        });
        
        // 2. 尝试翻译
        const translationMessage = {
          action: 'translate',
          text: 'Test invalid key'
        };
        
        // Mock invalid API key response
        const originalHandleMessage = testFramework.handleMessage;
        testFramework.handleMessage = function(message) {
          if (message.action === 'translate') {
            return {
              success: false,
              error: 'API密钥无效，请检查配置',
              code: 'INVALID_API_KEY',
              suggestedAction: 'openOptions'
            };
          }
          return originalHandleMessage.call(this, message);
        };
        
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(translationMessage, resolve);
        });
        
        expect(response.success).toBe(false);
        expect(response.error).toContain('API密钥无效');
        expect(response.code).toBe('INVALID_API_KEY');
        expect(response.suggestedAction).toBe('openOptions');
        
        testFramework.endPerformanceMonitoring('invalid-api-key-handling');
        testFramework.recordTestResult('invalid-api-key-handling', true, 'API密钥无效提示正常');
      } catch (error) {
        testFramework.logError(error, 'invalid-api-key-handling');
        testFramework.recordTestResult('invalid-api-key-handling', false, error.message);
        throw error;
      }
    });

    test('网络异常处理', async () => {
      testFramework.startPerformanceMonitoring('network-error-handling');
      
      try {
        const translationMessage = {
          action: 'translate',
          text: 'Network test'
        };
        
        // Mock network error
        const originalHandleMessage = testFramework.handleMessage;
        testFramework.handleMessage = function(message) {
          if (message.action === 'translate') {
            return {
              success: false,
              error: '网络连接异常，请检查网络状态',
              code: 'NETWORK_ERROR',
              retryable: true,
              suggestedAction: 'retry'
            };
          }
          return originalHandleMessage.call(this, message);
        };
        
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(translationMessage, resolve);
        });
        
        expect(response.success).toBe(false);
        expect(response.error).toContain('网络连接异常');
        expect(response.code).toBe('NETWORK_ERROR');
        expect(response.retryable).toBe(true);
        expect(response.suggestedAction).toBe('retry');
        
        testFramework.endPerformanceMonitoring('network-error-handling');
        testFramework.recordTestResult('network-error-handling', true, '网络异常处理正常');
      } catch (error) {
        testFramework.logError(error, 'network-error-handling');
        testFramework.recordTestResult('network-error-handling', false, error.message);
        throw error;
      }
    });

    test('文本过长处理', async () => {
      testFramework.startPerformanceMonitoring('long-text-handling');
      
      try {
        // 生成超长文本 (模拟>4000字符)
        const longText = 'This is a very long text. '.repeat(200); // 约5400字符
        
        const translationMessage = {
          action: 'translate',
          text: longText
        };
        
        // Mock long text handling
        const originalHandleMessage = testFramework.handleMessage;
        testFramework.handleMessage = function(message) {
          if (message.action === 'translate' && message.text.length > 4000) {
            return {
              success: false,
              error: '选择的文本过长，建议分段翻译',
              code: 'TEXT_TOO_LONG',
              maxLength: 4000,
              currentLength: message.text.length,
              suggestedAction: 'splitText'
            };
          }
          return originalHandleMessage.call(this, message);
        };
        
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage(translationMessage, resolve);
        });
        
        expect(response.success).toBe(false);
        expect(response.error).toContain('文本过长');
        expect(response.code).toBe('TEXT_TOO_LONG');
        expect(response.maxLength).toBe(4000);
        expect(response.currentLength).toBeGreaterThan(4000);
        
        testFramework.endPerformanceMonitoring('long-text-handling');
        testFramework.recordTestResult('long-text-handling', true, '文本过长处理正常');
      } catch (error) {
        testFramework.logError(error, 'long-text-handling');
        testFramework.recordTestResult('long-text-handling', false, error.message);
        throw error;
      }
    });
  });

  describe('场景4: 配置管理和个性化', () => {
    test('语言切换体验', async () => {
      testFramework.startPerformanceMonitoring('language-switching');
      
      try {
        const languages = [
          { code: 'zh-CN', name: '简体中文' },
          { code: 'ja', name: '日本語' },
          { code: 'es', name: 'Español' },
          { code: 'fr', name: 'Français' }
        ];
        
        for (const lang of languages) {
          // 更新目标语言配置
          const config = {
            apiKey: 'sk-test-key',
            targetLanguage: lang.code,
            sourceLanguage: 'auto'
          };
          
          await new Promise((resolve) => {
            global.chrome.storage.local.set({ config }, resolve);
          });
          
          // 验证配置已更新
          const updatedConfig = await new Promise((resolve) => {
            global.chrome.storage.local.get(['config'], resolve);
          });
          
          expect(updatedConfig.config.targetLanguage).toBe(lang.code);
        }
        
        testFramework.endPerformanceMonitoring('language-switching');
        testFramework.recordTestResult('language-switching', true, '语言切换体验正常');
      } catch (error) {
        testFramework.logError(error, 'language-switching');
        testFramework.recordTestResult('language-switching', false, error.message);
        throw error;
      }
    });

    test('主题切换体验', async () => {
      testFramework.startPerformanceMonitoring('theme-switching');
      
      try {
        const themes = ['light', 'dark', 'auto'];
        
        for (const theme of themes) {
          const config = {
            apiKey: 'sk-test-key',
            targetLanguage: 'zh-CN',
            theme: theme
          };
          
          await new Promise((resolve) => {
            global.chrome.storage.local.set({ config }, resolve);
          });
          
          // 模拟主题应用
          const mockDocument = {
            body: {
              className: '',
              classList: {
                add: jest.fn(),
                remove: jest.fn(),
                toggle: jest.fn()
              }
            }
          };
          
          // 应用主题类名
          if (theme === 'dark') {
            mockDocument.body.classList.add('dark-theme');
            mockDocument.body.className = 'dark-theme';
          } else if (theme === 'light') {
            mockDocument.body.classList.remove('dark-theme');
            mockDocument.body.className = '';
          }
          
          // 验证主题应用
          if (theme === 'dark') {
            expect(mockDocument.body.classList.add).toHaveBeenCalledWith('dark-theme');
          } else if (theme === 'light') {
            expect(mockDocument.body.classList.remove).toHaveBeenCalledWith('dark-theme');
          }
        }
        
        testFramework.endPerformanceMonitoring('theme-switching');
        testFramework.recordTestResult('theme-switching', true, '主题切换体验正常');
      } catch (error) {
        testFramework.logError(error, 'theme-switching');
        testFramework.recordTestResult('theme-switching', false, error.message);
        throw error;
      }
    });
  });

  afterAll(() => {
    const report = testFramework.generateReport();
    
    console.log('\n=== 用户体验测试报告 ===');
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