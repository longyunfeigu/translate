// Web Translation Plugin - Storage Service
// Chrome Storage API 封装和缓存管理

/**
 * 存储服务类
 * 封装Chrome Storage API，提供统一的存储接口
 */
class StorageService {
  constructor(options = {}) {
    this.options = {
      // 默认使用本地存储
      useSync: false,
      // 缓存过期时间（毫秒）
      defaultCacheExpiry: 24 * 60 * 60 * 1000, // 24小时
      // 自动清理过期缓存
      autoCleanup: true,
      // 清理间隔（毫秒）
      cleanupInterval: 60 * 60 * 1000, // 1小时
      // 最大存储配额（字节）
      maxQuota: 5 * 1024 * 1024, // 5MB
      ...options
    };

    // 存储API实例
    this.storage = this.options.useSync ? chrome.storage.sync : chrome.storage.local;
    
    // 缓存键前缀
    this.CACHE_PREFIX = 'cache_';
    this.CONFIG_KEY = 'config';
    this.STATS_KEY = 'storage_stats';
    
    // 存储统计
    this.stats = {
      reads: 0,
      writes: 0,
      deletes: 0,
      cacheHits: 0,
      cacheMisses: 0,
      errors: 0,
      lastCleanup: Date.now()
    };

    // 启动自动清理
    if (this.options.autoCleanup) {
      this.startAutoCleanup();
    }

    // 存储变更监听器
    this.changeListeners = new Set();
    this.setupStorageListener();
  }

  /**
   * 获取数据
   */
  async get(key, defaultValue = null) {
    try {
      this.stats.reads++;

      const result = await new Promise((resolve, reject) => {
        this.storage.get(key, (result) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(result);
          }
        });
      });

      const value = result[key];
      
      if (value !== undefined) {
        // 检查是否是缓存数据
        if (this.isCacheKey(key)) {
          const cacheData = this.parseCacheData(value);
          if (cacheData && this.isCacheValid(cacheData)) {
            this.stats.cacheHits++;
            console.log(`缓存命中: ${key}`);
            return cacheData.data;
          } else {
            this.stats.cacheMisses++;
            console.log(`缓存过期: ${key}`);
            // 异步删除过期缓存
            this.delete(key).catch(err => console.warn('删除过期缓存失败:', err));
            return defaultValue;
          }
        }
        
        return value;
      }

      this.stats.cacheMisses++;
      return defaultValue;
    } catch (error) {
      this.stats.errors++;
      console.error('存储读取失败:', error);
      throw new StorageError('GET', key, error);
    }
  }

  /**
   * 获取多个键的数据
   */
  async getMultiple(keys, defaultValues = {}) {
    try {
      this.stats.reads++;

      const result = await new Promise((resolve, reject) => {
        this.storage.get(keys, (result) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(result);
          }
        });
      });

      const processedResult = {};
      
      for (const key of keys) {
        const value = result[key];
        
        if (value !== undefined) {
          // 检查是否是缓存数据
          if (this.isCacheKey(key)) {
            const cacheData = this.parseCacheData(value);
            if (cacheData && this.isCacheValid(cacheData)) {
              this.stats.cacheHits++;
              processedResult[key] = cacheData.data;
            } else {
              this.stats.cacheMisses++;
              processedResult[key] = defaultValues[key] || null;
              // 异步删除过期缓存
              this.delete(key).catch(err => console.warn('删除过期缓存失败:', err));
            }
          } else {
            processedResult[key] = value;
          }
        } else {
          this.stats.cacheMisses++;
          processedResult[key] = defaultValues[key] || null;
        }
      }

      return processedResult;
    } catch (error) {
      this.stats.errors++;
      console.error('存储批量读取失败:', error);
      throw new StorageError('GET_MULTIPLE', keys, error);
    }
  }

  /**
   * 设置数据
   */
  async set(key, value, options = {}) {
    try {
      this.stats.writes++;

      // 检查存储配额
      await this.checkQuota();

      const data = { [key]: value };
      
      await new Promise((resolve, reject) => {
        this.storage.set(data, () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve();
          }
        });
      });

      console.log(`存储已设置: ${key}`);
      
      // 触发变更监听器
      this.notifyChange(key, value, null, 'set');
      
      return { success: true };
    } catch (error) {
      this.stats.errors++;
      console.error('存储设置失败:', error);
      throw new StorageError('SET', key, error);
    }
  }

  /**
   * 设置多个数据
   */
  async setMultiple(data) {
    try {
      this.stats.writes++;

      // 检查存储配额
      await this.checkQuota();

      await new Promise((resolve, reject) => {
        this.storage.set(data, () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve();
          }
        });
      });

      console.log(`批量存储已设置:`, Object.keys(data));
      
      // 触发变更监听器
      Object.entries(data).forEach(([key, value]) => {
        this.notifyChange(key, value, null, 'set');
      });
      
      return { success: true };
    } catch (error) {
      this.stats.errors++;
      console.error('存储批量设置失败:', error);
      throw new StorageError('SET_MULTIPLE', Object.keys(data), error);
    }
  }

  /**
   * 删除数据
   */
  async delete(key) {
    try {
      this.stats.deletes++;

      const oldValue = await this.get(key);

      await new Promise((resolve, reject) => {
        this.storage.remove(key, () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve();
          }
        });
      });

      console.log(`存储已删除: ${key}`);
      
      // 触发变更监听器
      this.notifyChange(key, null, oldValue, 'delete');
      
      return { success: true };
    } catch (error) {
      this.stats.errors++;
      console.error('存储删除失败:', error);
      throw new StorageError('DELETE', key, error);
    }
  }

  /**
   * 删除多个数据
   */
  async deleteMultiple(keys) {
    try {
      this.stats.deletes++;

      // 获取删除前的值
      const oldValues = await this.getMultiple(keys);

      await new Promise((resolve, reject) => {
        this.storage.remove(keys, () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve();
          }
        });
      });

      console.log(`批量存储已删除:`, keys);
      
      // 触发变更监听器
      keys.forEach(key => {
        this.notifyChange(key, null, oldValues[key], 'delete');
      });
      
      return { success: true };
    } catch (error) {
      this.stats.errors++;
      console.error('存储批量删除失败:', error);
      throw new StorageError('DELETE_MULTIPLE', keys, error);
    }
  }

  /**
   * 清空所有数据
   */
  async clear() {
    try {
      this.stats.deletes++;

      await new Promise((resolve, reject) => {
        this.storage.clear(() => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve();
          }
        });
      });

      console.log('存储已清空');
      
      // 重置统计
      this.stats = {
        reads: 0,
        writes: 0,
        deletes: 0,
        cacheHits: 0,
        cacheMisses: 0,
        errors: 0,
        lastCleanup: Date.now()
      };
      
      return { success: true };
    } catch (error) {
      this.stats.errors++;
      console.error('存储清空失败:', error);
      throw new StorageError('CLEAR', null, error);
    }
  }

  /**
   * 获取所有数据
   */
  async getAll() {
    try {
      this.stats.reads++;

      const result = await new Promise((resolve, reject) => {
        this.storage.get(null, (result) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(result);
          }
        });
      });

      // 处理缓存数据
      const processedResult = {};
      const expiredKeys = [];

      for (const [key, value] of Object.entries(result)) {
        if (this.isCacheKey(key)) {
          const cacheData = this.parseCacheData(value);
          if (cacheData && this.isCacheValid(cacheData)) {
            this.stats.cacheHits++;
            processedResult[key] = cacheData.data;
          } else {
            this.stats.cacheMisses++;
            expiredKeys.push(key);
          }
        } else {
          processedResult[key] = value;
        }
      }

      // 异步删除过期缓存
      if (expiredKeys.length > 0) {
        this.deleteMultiple(expiredKeys).catch(err => 
          console.warn('删除过期缓存失败:', err)
        );
      }

      return processedResult;
    } catch (error) {
      this.stats.errors++;
      console.error('获取所有存储失败:', error);
      throw new StorageError('GET_ALL', null, error);
    }
  }

  /**
   * 设置缓存
   */
  async setCache(key, data, expiry = null) {
    const cacheKey = this.getCacheKey(key);
    const expiryTime = expiry || (Date.now() + this.options.defaultCacheExpiry);
    
    const cacheData = {
      data,
      expiry: expiryTime,
      created: Date.now()
    };

    return this.set(cacheKey, cacheData);
  }

  /**
   * 获取缓存
   */
  async getCache(key, defaultValue = null) {
    const cacheKey = this.getCacheKey(key);
    return this.get(cacheKey, defaultValue);
  }

  /**
   * 删除缓存
   */
  async deleteCache(key) {
    const cacheKey = this.getCacheKey(key);
    return this.delete(cacheKey);
  }

  /**
   * 清空所有缓存
   */
  async clearCache() {
    try {
      const allData = await this.getAll();
      const cacheKeys = Object.keys(allData).filter(key => this.isCacheKey(key));
      
      if (cacheKeys.length > 0) {
        await this.deleteMultiple(cacheKeys);
        console.log(`已清空 ${cacheKeys.length} 个缓存项`);
      }
      
      return { cleared: cacheKeys.length };
    } catch (error) {
      console.error('清空缓存失败:', error);
      throw error;
    }
  }

  /**
   * 清理过期缓存
   */
  async cleanupExpiredCache() {
    try {
      const allData = await this.getAll();
      const now = Date.now();
      const expiredKeys = [];

      Object.entries(allData).forEach(([key, value]) => {
        if (this.isCacheKey(key)) {
          const cacheData = this.parseCacheData(value);
          if (!cacheData || !this.isCacheValid(cacheData, now)) {
            expiredKeys.push(key);
          }
        }
      });

      if (expiredKeys.length > 0) {
        await this.deleteMultiple(expiredKeys);
        console.log(`已清理 ${expiredKeys.length} 个过期缓存项`);
      }

      this.stats.lastCleanup = now;
      
      return { cleaned: expiredKeys.length };
    } catch (error) {
      console.error('清理过期缓存失败:', error);
      throw error;
    }
  }

  /**
   * 获取存储使用情况
   */
  async getUsage() {
    try {
      const bytesInUse = await new Promise((resolve, reject) => {
        this.storage.getBytesInUse(null, (bytes) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(bytes);
          }
        });
      });

      const allData = await this.getAll();
      const totalItems = Object.keys(allData).length;
      const cacheItems = Object.keys(allData).filter(key => this.isCacheKey(key)).length;
      const configItems = Object.keys(allData).filter(key => key === this.CONFIG_KEY).length;

      return {
        bytesInUse,
        totalItems,
        cacheItems,
        configItems,
        maxQuota: this.options.maxQuota,
        usagePercentage: Math.round((bytesInUse / this.options.maxQuota) * 100)
      };
    } catch (error) {
      console.error('获取存储使用情况失败:', error);
      return {
        bytesInUse: 0,
        totalItems: 0,
        cacheItems: 0,
        configItems: 0,
        maxQuota: this.options.maxQuota,
        usagePercentage: 0
      };
    }
  }

  /**
   * 获取存储统计
   */
  getStats() {
    return { ...this.stats };
  }

  /**
   * 重置统计
   */
  resetStats() {
    this.stats = {
      reads: 0,
      writes: 0,
      deletes: 0,
      cacheHits: 0,
      cacheMisses: 0,
      errors: 0,
      lastCleanup: Date.now()
    };
  }

  /**
   * 添加变更监听器
   */
  addChangeListener(listener) {
    if (typeof listener === 'function') {
      this.changeListeners.add(listener);
      return () => this.changeListeners.delete(listener);
    }
    throw new Error('监听器必须是一个函数');
  }

  /**
   * 移除变更监听器
   */
  removeChangeListener(listener) {
    this.changeListeners.delete(listener);
  }

  // 私有方法

  /**
   * 获取缓存键
   */
  getCacheKey(key) {
    return `${this.CACHE_PREFIX}${key}`;
  }

  /**
   * 检查是否是缓存键
   */
  isCacheKey(key) {
    return key.startsWith(this.CACHE_PREFIX);
  }

  /**
   * 解析缓存数据
   */
  parseCacheData(value) {
    try {
      if (typeof value === 'object' && value.expiry && value.data !== undefined) {
        return value;
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * 检查缓存是否有效
   */
  isCacheValid(cacheData, now = Date.now()) {
    return cacheData && cacheData.expiry > now;
  }

  /**
   * 检查存储配额
   */
  async checkQuota() {
    try {
      const usage = await this.getUsage();
      if (usage.usagePercentage > 90) {
        console.warn(`存储使用率过高: ${usage.usagePercentage}%`);
        
        // 自动清理过期缓存
        await this.cleanupExpiredCache();
        
        // 再次检查
        const newUsage = await this.getUsage();
        if (newUsage.usagePercentage > 95) {
          throw new Error(`存储空间不足: ${newUsage.usagePercentage}%`);
        }
      }
    } catch (error) {
      console.error('检查存储配额失败:', error);
      // 不阻断操作，只是记录警告
    }
  }

  /**
   * 启动自动清理
   */
  startAutoCleanup() {
    setInterval(() => {
      this.cleanupExpiredCache().catch(error => {
        console.error('自动清理失败:', error);
      });
    }, this.options.cleanupInterval);
  }

  /**
   * 设置存储监听器
   */
  setupStorageListener() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === (this.options.useSync ? 'sync' : 'local')) {
        Object.entries(changes).forEach(([key, change]) => {
          this.notifyChange(key, change.newValue, change.oldValue, 'external');
        });
      }
    });
  }

  /**
   * 通知变更
   */
  notifyChange(key, newValue, oldValue, type) {
    const change = { key, newValue, oldValue, type, timestamp: Date.now() };
    
    this.changeListeners.forEach(listener => {
      try {
        listener(change);
      } catch (error) {
        console.error('存储变更监听器执行错误:', error);
      }
    });
  }
}

/**
 * 存储错误类
 */
class StorageError extends Error {
  constructor(operation, key, originalError) {
    const message = `存储操作失败 - ${operation}${key ? ` (${key})` : ''}: ${originalError.message}`;
    super(message);
    this.name = 'StorageError';
    this.operation = operation;
    this.key = key;
    this.originalError = originalError;
  }
}

// 导出类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { StorageService, StorageError };
} else if (typeof globalThis !== 'undefined') {
  globalThis.StorageService = StorageService;
  globalThis.StorageError = StorageError;
}