// Web Translation Plugin - Quick Configuration Test
// 快速测试配置管理功能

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
          }
          if (callback) callback();
        }, 10);
      },
      getBytesInUse: function(keys, callback) {
        setTimeout(() => callback(JSON.stringify(this.data).length), 10);
      }
    },
    onChanged: {
      addListener: function(callback) {}
    }
  },
  runtime: {
    lastError: null,
    getManifest: () => ({ version: '1.0.0' })
  }
};

global.chrome = mockChrome;

// 简化的StorageService类
class StorageService {
  async get(key, defaultValue = null) {
    return new Promise((resolve) => {
      mockChrome.storage.local.get(key, (result) => {
        resolve(result[key] !== undefined ? result[key] : defaultValue);
      });
    });
  }

  async set(key, value) {
    return new Promise((resolve) => {
      mockChrome.storage.local.set({ [key]: value }, () => {
        resolve({ success: true });
      });
    });
  }
}

// 简化的ConfigManager类
class ConfigManager {
  constructor(storageService) {
    this.storageService = storageService;
    this.defaultConfig = {
      apiKey: '',
      apiModel: 'gpt-3.5-turbo',
      defaultTargetLang: 'zh-CN',
      maxTextLength: 2000,
      enableShortcuts: true
    };
  }

  async getConfig(key = null) {
    const config = await this.storageService.get('config') || this.defaultConfig;
    return key ? config[key] : { ...this.defaultConfig, ...config };
  }

  async setConfig(newConfig) {
    const currentConfig = await this.getConfig();
    const mergedConfig = { ...currentConfig, ...newConfig };
    await this.storageService.set('config', mergedConfig);
    return { success: true };
  }

  async resetConfig() {
    await this.storageService.set('config', this.defaultConfig);
    return { success: true };
  }
}

// 测试函数
async function runQuickTest() {
  console.log('🧪 开始快速配置测试...\n');

  try {
    // 初始化服务
    const storage = new StorageService();
    const config = new ConfigManager(storage);

    console.log('1. 测试默认配置获取...');
    const defaultConfig = await config.getConfig();
    console.log('   默认配置:', defaultConfig);
    console.log('   ✅ 默认配置获取成功\n');

    console.log('2. 测试配置设置...');
    await config.setConfig({
      apiKey: 'sk-test123456789',
      apiModel: 'gpt-4',
      maxTextLength: 3000
    });
    console.log('   ✅ 配置设置成功\n');

    console.log('3. 测试配置读取...');
    const savedConfig = await config.getConfig();
    console.log('   保存的配置:', savedConfig);
    
    if (savedConfig.apiKey === 'sk-test123456789' && 
        savedConfig.apiModel === 'gpt-4' &&
        savedConfig.maxTextLength === 3000) {
      console.log('   ✅ 配置读取验证成功\n');
    } else {
      throw new Error('配置读取验证失败');
    }

    console.log('4. 测试单个配置项读取...');
    const apiModel = await config.getConfig('apiModel');
    if (apiModel === 'gpt-4') {
      console.log('   ✅ 单个配置项读取成功\n');
    } else {
      throw new Error('单个配置项读取失败');
    }

    console.log('5. 测试配置重置...');
    await config.resetConfig();
    const resetConfig = await config.getConfig();
    
    if (resetConfig.apiModel === 'gpt-3.5-turbo' && 
        resetConfig.maxTextLength === 2000) {
      console.log('   ✅ 配置重置成功\n');
    } else {
      throw new Error('配置重置失败');
    }

    console.log('🎉 所有快速测试通过！\n');
    return true;

  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    return false;
  }
}

// 运行测试
if (require.main === module) {
  runQuickTest()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('测试执行失败:', error);
      process.exit(1);
    });
}

module.exports = { runQuickTest };