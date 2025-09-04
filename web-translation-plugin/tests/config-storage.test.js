// Web Translation Plugin - Configuration and Storage Tests
// 测试配置管理器和存储服务的功能

// Mock Chrome APIs
const mockChrome = {
  storage: {
    local: {
      data: {},
      get: function(keys, callback) {
        setTimeout(() => {
          if (keys === null) {
            callback(this.data);
          } else if (typeof keys === 'string') {
            callback({ [keys]: this.data[keys] });
          } else if (Array.isArray(keys)) {
            const result = {};
            keys.forEach(key => {
              if (this.data[key] !== undefined) {
                result[key] = this.data[key];
              }
            });
            callback(result);
          }
        }, 10);
      },
      set: function(items, callback) {
        setTimeout(() => {
          Object.assign(this.data, items);
          if (callback) callback();
        }, 10);
      },
      remove: function(keys, callback) {
        setTimeout(() => {
          if (typeof keys === 'string') {
            delete this.data[keys];
          } else if (Array.isArray(keys)) {
            keys.forEach(key => delete this.data[key]);
          }
          if (callback) callback();
        }, 10);
      },
      clear: function(callback) {
        setTimeout(() => {
          this.data = {};
          if (callback) callback();
        }, 10);
      },
      getBytesInUse: function(keys, callback) {
        setTimeout(() => {
          const dataString = JSON.stringify(this.data);
          callback(dataString.length);
        }, 10);
      }
    },
    onChanged: {
      addListener: function(callback) {
        // Mock implementation
      }
    }
  },
  runtime: {
    lastError: null,
    getManifest: () => ({ version: '1.0.0' })
  }
};

// 设置全局Chrome对象
global.chrome = mockChrome;

// 加载源代码
const fs = require('fs');
const path = require('path');

// 模拟importScripts环境
global.importScripts = () => {};

// 加载StorageService
const storageServiceCode = fs.readFileSync(
  path.join(__dirname, '../src/background/storage-service.js'), 
  'utf8'
);

// 创建一个新的上下文来执行代码
const vm = require('vm');
const storageContext = vm.createContext({
  chrome: global.chrome,
  console: console,
  setTimeout: setTimeout,
  setInterval: setInterval,
  clearTimeout: clearTimeout,
  clearInterval: clearInterval,
  Date: Date,
  Error: Error,
  Promise: Promise,
  global: {},
  globalThis: {}
});

vm.runInContext(storageServiceCode, storageContext);
const StorageService = storageContext.StorageService || storageContext.globalThis.StorageService;
const StorageError = storageContext.StorageError || storageContext.globalThis.StorageError;

// 加载ConfigManager
const configManagerCode = fs.readFileSync(
  path.join(__dirname, '../src/background/config-manager.js'), 
  'utf8'
);

const configContext = vm.createContext({
  chrome: global.chrome,
  console: console,
  setTimeout: setTimeout,
  setInterval: setInterval,
  clearTimeout: clearTimeout,
  clearInterval: clearInterval,
  Date: Date,
  Error: Error,
  Promise: Promise,
  Set: Set,
  global: {},
  globalThis: {}
});

vm.runInContext(configManagerCode, configContext);
const ConfigManager = configContext.ConfigManager || configContext.globalThis.ConfigManager;

// 验证类是否正确加载
if (!StorageService) {
  throw new Error('StorageService类加载失败');
}
if (!ConfigManager) {
  throw new Error('ConfigManager类加载失败');
}

// 测试辅助函数
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function resetMockStorage() {
  mockChrome.storage.local.data = {};
  mockChrome.runtime.lastError = null;
}

// 测试套件
async function runTests() {
  console.log('🧪 开始配置管理和存储服务测试...\n');

  let passedTests = 0;
  let totalTests = 0;

  function test(name, testFn) {
    return async () => {
      totalTests++;
      try {
        console.log(`⏳ 测试: ${name}`);
        await testFn();
        console.log(`✅ 通过: ${name}\n`);
        passedTests++;
      } catch (error) {
        console.error(`❌ 失败: ${name}`);
        console.error(`   错误: ${error.message}\n`);
      }
    };
  }

  // 1. 存储服务基础功能测试
  await test('存储服务 - 基础读写操作', async () => {
    resetMockStorage();
    const storage = new StorageService();
    
    // 测试设置值
    await storage.set('testKey', 'testValue');
    await sleep(50);
    
    // 测试获取值
    const value = await storage.get('testKey');
    if (value !== 'testValue') {
      throw new Error(`期望 'testValue', 实际 '${value}'`);
    }
    
    // 测试默认值
    const defaultValue = await storage.get('nonExistentKey', 'default');
    if (defaultValue !== 'default') {
      throw new Error(`期望 'default', 实际 '${defaultValue}'`);
    }
  })();

  // 2. 存储服务批量操作测试
  await test('存储服务 - 批量操作', async () => {
    resetMockStorage();
    const storage = new StorageService();
    
    // 测试批量设置
    const testData = {
      key1: 'value1',
      key2: 'value2',
      key3: { nested: 'object' }
    };
    
    await storage.setMultiple(testData);
    await sleep(50);
    
    // 测试批量获取
    const retrieved = await storage.getMultiple(['key1', 'key2', 'key3']);
    
    if (retrieved.key1 !== 'value1' || 
        retrieved.key2 !== 'value2' || 
        retrieved.key3.nested !== 'object') {
      throw new Error('批量获取数据不匹配');
    }
  })();

  // 3. 存储服务缓存功能测试
  await test('存储服务 - 缓存功能', async () => {
    resetMockStorage();
    const storage = new StorageService();
    
    // 设置缓存
    const cacheData = { message: 'cached data' };
    await storage.setCache('testCache', cacheData, Date.now() + 1000);
    await sleep(50);
    
    // 获取缓存
    const cached = await storage.getCache('testCache');
    if (cached.message !== 'cached data') {
      throw new Error('缓存数据不匹配');
    }
    
    // 测试过期缓存
    await storage.setCache('expiredCache', cacheData, Date.now() - 1000);
    await sleep(50);
    
    const expired = await storage.getCache('expiredCache');
    if (expired !== null) {
      throw new Error('过期缓存应该返回null');
    }
  })();

  // 4. 存储服务统计功能测试
  await test('存储服务 - 统计功能', async () => {
    resetMockStorage();
    const storage = new StorageService();
    
    // 执行一些操作
    await storage.set('key1', 'value1');
    await storage.get('key1');
    await storage.get('nonExistent', 'default');
    await storage.delete('key1');
    await sleep(50);
    
    const stats = storage.getStats();
    
    if (stats.writes === 0 || stats.reads === 0 || stats.deletes === 0) {
      throw new Error('统计数据不正确');
    }
    
    console.log('   存储统计:', stats);
  })();

  // 5. 配置管理器初始化测试
  await test('配置管理器 - 初始化和默认配置', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 获取默认配置
    const defaultConfig = config.getDefaultConfig();
    
    if (!defaultConfig.apiModel || defaultConfig.apiModel !== 'gpt-3.5-turbo') {
      throw new Error('默认配置不正确');
    }
    
    if (typeof defaultConfig.maxTextLength !== 'number' || defaultConfig.maxTextLength !== 2000) {
      throw new Error('默认数值配置不正确');
    }
    
    console.log('   默认配置字段数:', Object.keys(defaultConfig).length);
  })();

  // 6. 配置管理器验证功能测试
  await test('配置管理器 - 配置验证', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 测试有效配置
    const validConfig = {
      apiModel: 'gpt-4',
      maxTextLength: 1500,
      requestTimeout: 25
    };
    
    const validationResult = config.validateConfig(validConfig);
    if (!validationResult.valid) {
      throw new Error(`有效配置验证失败: ${validationResult.errors.join(', ')}`);
    }
    
    // 测试无效配置
    const invalidConfig = {
      apiModel: 'invalid-model',
      maxTextLength: 50000, // 超出范围
      requestTimeout: 'invalid' // 错误类型
    };
    
    const invalidResult = config.validateConfig(invalidConfig);
    if (invalidResult.valid) {
      throw new Error('无效配置应该验证失败');
    }
    
    console.log('   验证错误数:', invalidResult.errors.length);
  })();

  // 7. 配置管理器读写功能测试
  await test('配置管理器 - 配置读写', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 设置配置
    const testConfig = {
      apiModel: 'gpt-4',
      defaultTargetLang: 'en',
      maxTextLength: 3000,
      enableShortcuts: false
    };
    
    await config.setConfig(testConfig);
    await sleep(100);
    
    // 读取配置
    const savedConfig = await config.getConfig();
    
    if (savedConfig.apiModel !== 'gpt-4' || 
        savedConfig.defaultTargetLang !== 'en' ||
        savedConfig.maxTextLength !== 3000 ||
        savedConfig.enableShortcuts !== false) {
      throw new Error('保存的配置与设置的不一致');
    }
    
    // 测试部分配置读取
    const apiModel = await config.getConfig('apiModel');
    if (apiModel !== 'gpt-4') {
      throw new Error('单个配置项读取失败');
    }
  })();

  // 8. 配置管理器重置功能测试
  await test('配置管理器 - 配置重置', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 先设置一些非默认配置
    await config.setConfig({
      apiModel: 'gpt-4',
      maxTextLength: 3000
    });
    await sleep(50);
    
    // 重置配置
    await config.resetConfig();
    await sleep(100);
    
    // 验证配置已重置
    const resetConfig = await config.getConfig();
    if (resetConfig.apiModel !== 'gpt-3.5-turbo' || resetConfig.maxTextLength !== 2000) {
      throw new Error('配置重置失败');
    }
  })();

  // 9. 配置管理器统计功能测试
  await test('配置管理器 - 统计功能', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 设置配置
    await config.setConfig({
      apiKey: 'sk-test-key-123456789',
      apiModel: 'gpt-4',
      enableShortcuts: true,
      cacheTranslations: true
    });
    await sleep(100);
    
    // 获取统计信息
    const stats = await config.getConfigStats();
    
    if (!stats.hasApiKey || !stats.shortcutsEnabled || !stats.cacheEnabled) {
      throw new Error('配置统计信息不正确');
    }
    
    console.log('   配置统计:', stats);
  })();

  // 10. 配置管理器API密钥验证测试
  await test('配置管理器 - API密钥验证', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 测试有效密钥
    const validKeyResult = config.validateApiKey('sk-1234567890abcdef');
    if (!validKeyResult.valid) {
      throw new Error(`有效API密钥验证失败: ${validKeyResult.error}`);
    }
    
    // 测试无效密钥
    const invalidKeyResult = config.validateApiKey('invalid-key');
    if (invalidKeyResult.valid) {
      throw new Error('无效API密钥应该验证失败');
    }
    
    // 测试空密钥
    const emptyKeyResult = config.validateApiKey('');
    if (emptyKeyResult.valid) {
      throw new Error('空API密钥应该验证失败');
    }
  })();

  // 11. 配置导入导出功能测试
  await test('配置管理器 - 导入导出功能', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 设置配置
    const originalConfig = {
      apiKey: 'sk-test-key-123456789',
      apiModel: 'gpt-4',
      maxTextLength: 3000
    };
    
    await config.setConfig(originalConfig);
    await sleep(100);
    
    // 导出配置（不包含敏感信息）
    const exportData = await config.exportConfig(false);
    
    if (!exportData.config || exportData.config.apiKey) {
      throw new Error('导出配置应该不包含敏感信息');
    }
    
    if (exportData.config.apiModel !== 'gpt-4') {
      throw new Error('导出配置缺少非敏感信息');
    }
    
    // 重置配置
    await config.resetConfig();
    await sleep(100);
    
    // 导入配置
    await config.importConfig(exportData);
    await sleep(100);
    
    // 验证导入结果
    const importedConfig = await config.getConfig();
    if (importedConfig.apiModel !== 'gpt-4' || importedConfig.maxTextLength !== 3000) {
      throw new Error('配置导入不成功');
    }
  })();

  // 12. 集成测试 - 存储服务和配置管理器协同工作
  await test('集成测试 - 存储服务与配置管理器协同', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 设置配置
    await config.setConfig({
      apiModel: 'gpt-4',
      cacheTranslations: true
    });
    
    // 使用存储服务设置缓存
    await storage.setCache('translation_en_zh', {
      original: 'Hello World',
      translated: '你好世界',
      timestamp: Date.now()
    });
    
    await sleep(100);
    
    // 验证配置存储
    const savedConfig = await config.getConfig();
    if (savedConfig.apiModel !== 'gpt-4') {
      throw new Error('配置存储失败');
    }
    
    // 验证缓存存储
    const cachedTranslation = await storage.getCache('translation_en_zh');
    if (!cachedTranslation || cachedTranslation.original !== 'Hello World') {
      throw new Error('缓存存储失败');
    }
    
    // 获取存储使用情况
    const usage = await storage.getUsage();
    if (usage.totalItems < 2) {
      throw new Error('存储使用情况统计不正确');
    }
    
    console.log('   存储使用情况:', usage);
  })();

  // 13. 错误处理测试
  await test('错误处理 - 存储和配置错误场景', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    // 模拟Chrome存储错误
    const originalSet = mockChrome.storage.local.set;
    mockChrome.storage.local.set = function(items, callback) {
      mockChrome.runtime.lastError = { message: 'Storage quota exceeded' };
      setTimeout(callback, 10);
    };
    
    try {
      await storage.set('testKey', 'testValue');
      throw new Error('应该抛出存储错误');
    } catch (error) {
      if (!error.name || error.name !== 'StorageError') {
        throw new Error('错误类型不正确');
      }
    }
    
    // 恢复正常功能
    mockChrome.storage.local.set = originalSet;
    mockChrome.runtime.lastError = null;
    
    // 测试配置验证错误
    try {
      await config.setConfig({ invalidField: 'value' }, true);
      throw new Error('应该抛出验证错误');
    } catch (error) {
      if (!error.message.includes('验证失败')) {
        throw new Error(`错误消息不正确: ${error.message}`);
      }
    }
  })();

  // 14. 性能测试
  await test('性能测试 - 大量配置操作', async () => {
    resetMockStorage();
    const storage = new StorageService();
    const config = new ConfigManager(storage);
    
    const startTime = Date.now();
    
    // 执行多个配置操作
    const operations = [];
    for (let i = 0; i < 10; i++) {
      operations.push(config.setConfig({
        apiModel: i % 2 === 0 ? 'gpt-3.5-turbo' : 'gpt-4',
        maxTextLength: 1000 + (i * 100)
      }));
    }
    
    await Promise.all(operations);
    
    // 执行多个读取操作
    const readOperations = [];
    for (let i = 0; i < 10; i++) {
      readOperations.push(config.getConfig());
    }
    
    await Promise.all(readOperations);
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log(`   性能测试完成，用时: ${duration}ms`);
    
    if (duration > 2000) {
      throw new Error('性能测试超时，操作过慢');
    }
  })();

  // 输出测试结果
  console.log('📊 测试结果汇总:');
  console.log(`   总测试数: ${totalTests}`);
  console.log(`   通过测试: ${passedTests}`);
  console.log(`   失败测试: ${totalTests - passedTests}`);
  console.log(`   成功率: ${Math.round((passedTests / totalTests) * 100)}%`);

  if (passedTests === totalTests) {
    console.log('\n🎉 所有测试通过！配置管理和存储服务功能正常。');
  } else {
    console.log('\n⚠️ 部分测试失败，请检查实现。');
  }

  return {
    total: totalTests,
    passed: passedTests,
    failed: totalTests - passedTests,
    successRate: Math.round((passedTests / totalTests) * 100)
  };
}

// 运行测试
if (require.main === module) {
  runTests().catch(error => {
    console.error('测试执行失败:', error);
    process.exit(1);
  });
}

module.exports = { runTests };