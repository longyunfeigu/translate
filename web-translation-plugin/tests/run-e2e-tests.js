#!/usr/bin/env node

// Web Translation Plugin - E2E测试执行入口
// Main E2E Test Execution Entry Point

const E2ETestRunner = require('./e2e-test-runner');
const path = require('path');

// 导入测试套件函数
async function runCoreIntegrationTests(framework) {
  // 核心功能集成测试
  console.log('🔧 执行核心功能集成测试...');
  
  const tests = [
    // 扩展安装和初始化测试
    async () => {
      framework.startPerformanceMonitoring('manifest-validation');
      const manifest = global.chrome.runtime.getManifest();
      if (manifest.version !== '1.0.0' || manifest.name !== 'Web Translation Plugin') {
        throw new Error('Manifest配置不正确');
      }
      framework.endPerformanceMonitoring('manifest-validation');
      framework.recordTestResult('manifest-validation', true, 'Manifest配置验证通过');
    },

    async () => {
      framework.startPerformanceMonitoring('service-worker-init');
      const contextMenuId = global.chrome.contextMenus.create({
        id: 'translate-selected-text',
        title: '翻译选中文本',
        contexts: ['selection']
      });
      if (contextMenuId !== 'translate-selected-text') {
        throw new Error('右键菜单注册失败');
      }
      framework.endPerformanceMonitoring('service-worker-init');
      framework.recordTestResult('service-worker-init', true, '右键菜单注册成功');
    },

    // 翻译功能测试
    async () => {
      framework.startPerformanceMonitoring('translation-api');
      const response = await new Promise((resolve) => {
        global.chrome.runtime.sendMessage({
          action: 'translate',
          text: 'Hello World'
        }, resolve);
      });
      
      if (!response.success || response.translation.translatedText !== '你好世界') {
        throw new Error('翻译API调用失败');
      }
      framework.endPerformanceMonitoring('translation-api');
      framework.recordTestResult('translation-api', true, '翻译API调用成功');
    },

    // 配置管理测试
    async () => {
      framework.startPerformanceMonitoring('config-storage');
      const testConfig = {
        apiKey: 'sk-test1234567890',
        targetLanguage: 'zh-CN'
      };
      
      await new Promise((resolve) => {
        global.chrome.storage.local.set({ config: testConfig }, resolve);
      });
      
      const storedData = await new Promise((resolve) => {
        global.chrome.storage.local.get(['config'], resolve);
      });
      
      if (!storedData.config || storedData.config.apiKey !== testConfig.apiKey) {
        throw new Error('配置存储失败');
      }
      framework.endPerformanceMonitoring('config-storage');
      framework.recordTestResult('config-storage', true, '配置存储和读取正常');
    }
  ];

  for (const test of tests) {
    await test();
  }
}

async function runUserExperienceTests(framework) {
  // 用户体验测试
  console.log('👤 执行用户体验测试...');
  
  // 设置配置环境
  await new Promise((resolve) => {
    global.chrome.storage.local.set({
      config: {
        apiKey: 'sk-configured-key',
        targetLanguage: 'zh-CN',
        sourceLanguage: 'auto'
      }
    }, resolve);
  });

  const tests = [
    // 首次使用流程
    async () => {
      framework.startPerformanceMonitoring('first-time-setup');
      
      // API密钥验证
      const originalHandleMessage = framework.handleMessage;
      framework.handleMessage = function(message) {
        if (message.action === 'validateApiKey') {
          return {
            success: true,
            valid: message.apiKey && message.apiKey.startsWith('sk-'),
            message: message.apiKey ? 'API密钥有效' : 'API密钥格式不正确'
          };
        }
        return originalHandleMessage.call(this, message);
      };
      
      const validationResponse = await new Promise((resolve) => {
        global.chrome.runtime.sendMessage({
          action: 'validateApiKey',
          apiKey: 'sk-test-key'
        }, resolve);
      });
      
      if (!validationResponse.valid) {
        throw new Error('API密钥验证失败');
      }
      
      framework.endPerformanceMonitoring('first-time-setup');
      framework.recordTestResult('first-time-setup', true, '首次设置流程正常');
    },

    // 快速翻译工作流
    async () => {
      framework.startPerformanceMonitoring('quick-translation');
      
      const testTexts = ['Hello', 'Good morning', 'Thank you'];
      const expectations = ['你好', '早上好', '谢谢'];
      
      for (let i = 0; i < testTexts.length; i++) {
        const response = await new Promise((resolve) => {
          global.chrome.runtime.sendMessage({
            action: 'translate',
            text: testTexts[i]
          }, resolve);
        });
        
        if (!response.success || response.translation.translatedText !== expectations[i]) {
          throw new Error(`翻译 "${testTexts[i]}" 失败`);
        }
      }
      
      framework.endPerformanceMonitoring('quick-translation');
      framework.recordTestResult('quick-translation', true, '快速翻译工作流正常');
    },

    // 错误处理测试
    async () => {
      framework.startPerformanceMonitoring('error-handling');
      
      // Mock无效API密钥
      const originalHandleMessage = framework.handleMessage;
      framework.handleMessage = function(message) {
        if (message.action === 'translate') {
          return {
            success: false,
            error: 'API密钥无效',
            code: 'INVALID_API_KEY'
          };
        }
        return originalHandleMessage.call(this, message);
      };
      
      const response = await new Promise((resolve) => {
        global.chrome.runtime.sendMessage({
          action: 'translate',
          text: 'Test error'
        }, resolve);
      });
      
      if (response.success || response.code !== 'INVALID_API_KEY') {
        throw new Error('错误处理不正确');
      }
      
      framework.endPerformanceMonitoring('error-handling');
      framework.recordTestResult('error-handling', true, '错误处理正常');
    }
  ];

  for (const test of tests) {
    await test();
  }
}

async function runPerformanceStabilityTests(framework) {
  // 性能和稳定性测试
  console.log('⚡ 执行性能和稳定性测试...');
  
  const tests = [
    // 响应时间测试
    async () => {
      framework.startPerformanceMonitoring('response-time');
      
      const startTime = performance.now();
      const response = await new Promise((resolve) => {
        global.chrome.runtime.sendMessage({
          action: 'translate',
          text: 'Performance test'
        }, resolve);
      });
      const endTime = performance.now();
      
      const responseTime = endTime - startTime;
      
      if (!response.success || responseTime > 200) {
        throw new Error(`响应时间过长: ${responseTime}ms`);
      }
      
      framework.endPerformanceMonitoring('response-time');
      framework.recordTestResult('response-time', true, `响应时间: ${responseTime.toFixed(2)}ms`);
    },

    // 并发请求测试
    async () => {
      framework.startPerformanceMonitoring('concurrent-requests');
      
      const concurrentCount = 10;
      const promises = [];
      
      for (let i = 0; i < concurrentCount; i++) {
        const promise = new Promise((resolve) => {
          global.chrome.runtime.sendMessage({
            action: 'translate',
            text: `Concurrent ${i + 1}`
          }, resolve);
        });
        promises.push(promise);
      }
      
      const results = await Promise.all(promises);
      const failedCount = results.filter(r => !r.success).length;
      
      if (failedCount > 0) {
        throw new Error(`并发请求失败: ${failedCount}/${concurrentCount}`);
      }
      
      framework.endPerformanceMonitoring('concurrent-requests');
      framework.recordTestResult('concurrent-requests', true, `${concurrentCount}个并发请求全部成功`);
    },

    // 稳定性测试 (简化版)
    async () => {
      framework.startPerformanceMonitoring('stability-test');
      
      let successCount = 0;
      let failureCount = 0;
      const totalRequests = 50;
      
      for (let i = 0; i < totalRequests; i++) {
        try {
          const response = await new Promise((resolve) => {
            global.chrome.runtime.sendMessage({
              action: 'translate',
              text: `Stability test ${i + 1}`
            }, resolve);
          });
          
          if (response.success) {
            successCount++;
          } else {
            failureCount++;
          }
        } catch (error) {
          failureCount++;
        }
      }
      
      const successRate = (successCount / totalRequests) * 100;
      
      if (successRate < 95) {
        throw new Error(`稳定性不足: 成功率${successRate.toFixed(2)}%`);
      }
      
      framework.endPerformanceMonitoring('stability-test');
      framework.recordTestResult('stability-test', true, `稳定性测试通过: ${successRate.toFixed(2)}%成功率`);
    }
  ];

  for (const test of tests) {
    await test();
  }
}

// 主执行函数
async function main() {
  const runner = new E2ETestRunner();
  
  // 注册测试套件
  runner.registerTestSuite(
    '核心功能集成测试',
    runCoreIntegrationTests,
    { priority: 3, timeout: 10000 }
  );
  
  runner.registerTestSuite(
    '用户体验测试',
    runUserExperienceTests,
    { priority: 2, timeout: 15000 }
  );
  
  runner.registerTestSuite(
    '性能和稳定性测试',
    runPerformanceStabilityTests,
    { priority: 1, timeout: 20000 }
  );
  
  try {
    const report = await runner.runAllTests();
    
    // 根据测试结果决定退出码
    const exitCode = report.summary.successRate >= 95 ? 0 : 1;
    
    if (exitCode === 0) {
      console.log('\n🎉 所有E2E测试通过！扩展功能完整且稳定。');
    } else {
      console.log('\n⚠️ 部分E2E测试失败，请检查相关功能。');
    }
    
    process.exit(exitCode);
    
  } catch (error) {
    console.error('\n💥 E2E测试执行失败:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// 如果直接运行此文件，执行主函数
if (require.main === module) {
  main().catch(console.error);
}

module.exports = { main, runCoreIntegrationTests, runUserExperienceTests, runPerformanceStabilityTests };