// Web Translation Plugin - Connection Manager
// 连接管理器，处理组件间的连接状态和生命周期

/**
 * 连接管理器类
 * 负责管理Chrome Extension各组件间的连接状态
 */
class ConnectionManager {
  constructor() {
    this.connections = new Map(); // 存储活动连接
    this.connectionStates = new Map(); // 存储连接状态
    this.heartbeatIntervals = new Map(); // 心跳检测定时器
    this.reconnectTimeouts = new Map(); // 重连定时器
    this.eventListeners = new Map(); // 事件监听器
    
    // 配置选项
    this.config = {
      heartbeatInterval: 30000, // 30秒心跳间隔
      connectionTimeout: 10000, // 10秒连接超时
      maxReconnectAttempts: 5, // 最大重连次数
      reconnectBaseDelay: 1000, // 基础重连延迟（毫秒）
      maxReconnectDelay: 30000 // 最大重连延迟
    };
    
    // 统计信息
    this.stats = {
      totalConnections: 0,
      activeConnections: 0,
      failedConnections: 0,
      reconnections: 0,
      messagesRouted: 0
    };
    
    this.initialize();
  }
  
  /**
   * 初始化连接管理器
   */
  initialize() {
    // 监听扩展连接事件
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.onConnect.addListener(this.handleNewConnection.bind(this));
      chrome.runtime.onStartup.addListener(this.handleExtensionStartup.bind(this));
    }
    
    // 设置清理定时器
    setInterval(() => {
      this.cleanupStaleConnections();
    }, 60000); // 每分钟清理一次
    
    console.log('Connection manager initialized');
  }
  
  /**
   * 处理新连接
   */
  handleNewConnection(port) {
    const connectionId = this.generateConnectionId();
    const connectionInfo = {
      id: connectionId,
      port: port,
      name: port.name || 'unknown',
      sender: port.sender,
      connected: true,
      connectedAt: Date.now(),
      lastHeartbeat: Date.now(),
      messageCount: 0,
      reconnectAttempts: 0
    };
    
    // 存储连接信息
    this.connections.set(connectionId, connectionInfo);
    this.connectionStates.set(connectionId, ConnectionStatus.CONNECTED);
    this.stats.totalConnections++;
    this.stats.activeConnections++;
    
    // 设置连接事件监听
    port.onMessage.addListener((message) => {
      this.handleConnectionMessage(connectionId, message);
    });
    
    port.onDisconnect.addListener(() => {
      this.handleConnectionDisconnect(connectionId);
    });
    
    // 开始心跳检测
    this.startHeartbeat(connectionId);
    
    // 触发连接建立事件
    this.emitEvent('connectionEstablished', { connectionId, connectionInfo });
    
    console.log(`New connection established: ${connectionId} (${port.name})`);
  }
  
  /**
   * 处理连接消息
   */
  handleConnectionMessage(connectionId, message) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      console.warn(`Message from unknown connection: ${connectionId}`);
      return;
    }
    
    connection.messageCount++;
    connection.lastHeartbeat = Date.now();
    this.stats.messagesRouted++;
    
    // 处理心跳消息
    if (message.action === MessageActions.PING) {
      this.handleHeartbeat(connectionId);
      return;
    }
    
    // 触发消息事件
    this.emitEvent('messageReceived', { 
      connectionId, 
      message, 
      connection 
    });
  }
  
  /**
   * 处理连接断开
   */
  handleConnectionDisconnect(connectionId) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      return;
    }
    
    console.log(`Connection disconnected: ${connectionId}`);
    
    // 更新状态
    connection.connected = false;
    connection.disconnectedAt = Date.now();
    this.connectionStates.set(connectionId, ConnectionStatus.DISCONNECTED);
    this.stats.activeConnections--;
    
    // 清理心跳定时器
    this.stopHeartbeat(connectionId);
    
    // 触发断开连接事件
    this.emitEvent('connectionDisconnected', { connectionId, connection });
    
    // 根据连接类型决定是否需要重连
    if (this.shouldReconnect(connection)) {
      this.scheduleReconnect(connectionId);
    } else {
      // 完全移除连接
      this.removeConnection(connectionId);
    }
  }
  
  /**
   * 开始心跳检测
   */
  startHeartbeat(connectionId) {
    const intervalId = setInterval(() => {
      this.sendHeartbeat(connectionId);
    }, this.config.heartbeatInterval);
    
    this.heartbeatIntervals.set(connectionId, intervalId);
  }
  
  /**
   * 停止心跳检测
   */
  stopHeartbeat(connectionId) {
    const intervalId = this.heartbeatIntervals.get(connectionId);
    if (intervalId) {
      clearInterval(intervalId);
      this.heartbeatIntervals.delete(connectionId);
    }
  }
  
  /**
   * 发送心跳
   */
  sendHeartbeat(connectionId) {
    const connection = this.connections.get(connectionId);
    if (!connection || !connection.connected) {
      return;
    }
    
    try {
      const heartbeatMessage = MessageFactory.createMessage(
        MessageActions.PING,
        { heartbeat: true },
        { source: MessageSources.BACKGROUND }
      );
      
      connection.port.postMessage(heartbeatMessage);
      
      // 检查心跳超时
      const timeSinceLastHeartbeat = Date.now() - connection.lastHeartbeat;
      if (timeSinceLastHeartbeat > this.config.connectionTimeout * 2) {
        console.warn(`Connection ${connectionId} heartbeat timeout`);
        this.handleConnectionTimeout(connectionId);
      }
      
    } catch (error) {
      console.error(`Failed to send heartbeat to ${connectionId}:`, error);
      this.handleConnectionError(connectionId, error);
    }
  }
  
  /**
   * 处理心跳响应
   */
  handleHeartbeat(connectionId) {
    const connection = this.connections.get(connectionId);
    if (connection) {
      connection.lastHeartbeat = Date.now();
      this.connectionStates.set(connectionId, ConnectionStatus.CONNECTED);
    }
  }
  
  /**
   * 处理连接超时
   */
  handleConnectionTimeout(connectionId) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      return;
    }
    
    console.log(`Connection timeout: ${connectionId}`);
    
    this.connectionStates.set(connectionId, ConnectionStatus.ERROR);
    this.emitEvent('connectionTimeout', { connectionId, connection });
    
    // 尝试重新建立连接
    if (this.shouldReconnect(connection)) {
      this.scheduleReconnect(connectionId);
    }
  }
  
  /**
   * 处理连接错误
   */
  handleConnectionError(connectionId, error) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      return;
    }
    
    console.error(`Connection error for ${connectionId}:`, error);
    
    connection.lastError = {
      message: error.message,
      timestamp: Date.now()
    };
    
    this.connectionStates.set(connectionId, ConnectionStatus.ERROR);
    this.stats.failedConnections++;
    
    this.emitEvent('connectionError', { connectionId, connection, error });
  }
  
  /**
   * 判断是否应该重连
   */
  shouldReconnect(connection) {
    // 基于连接类型和重连次数判断
    const maxAttempts = this.config.maxReconnectAttempts;
    
    // 内容脚本和侧边栏连接通常需要重连
    const shouldReconnectTypes = ['content_script', 'sidebar', 'popup'];
    const shouldReconnect = shouldReconnectTypes.includes(connection.name);
    
    return shouldReconnect && connection.reconnectAttempts < maxAttempts;
  }
  
  /**
   * 安排重连
   */
  scheduleReconnect(connectionId) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      return;
    }
    
    connection.reconnectAttempts++;
    this.connectionStates.set(connectionId, ConnectionStatus.RECONNECTING);
    
    // 计算重连延迟（指数退避）
    const delay = Math.min(
      this.config.reconnectBaseDelay * Math.pow(2, connection.reconnectAttempts - 1),
      this.config.maxReconnectDelay
    );
    
    console.log(`Scheduling reconnect for ${connectionId} in ${delay}ms (attempt ${connection.reconnectAttempts})`);
    
    const timeoutId = setTimeout(() => {
      this.attemptReconnect(connectionId);
    }, delay);
    
    this.reconnectTimeouts.set(connectionId, timeoutId);
  }
  
  /**
   * 尝试重连
   */
  attemptReconnect(connectionId) {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      return;
    }
    
    console.log(`Attempting to reconnect: ${connectionId}`);
    
    try {
      // 对于内容脚本，发送重连消息到相应标签页
      if (connection.name === 'content_script' && connection.sender?.tab?.id) {
        this.reconnectContentScript(connectionId, connection.sender.tab.id);
      } else {
        // 其他类型的连接重连逻辑
        this.reconnectGeneric(connectionId);
      }
      
      this.stats.reconnections++;
      
    } catch (error) {
      console.error(`Reconnection failed for ${connectionId}:`, error);
      
      if (connection.reconnectAttempts < this.config.maxReconnectAttempts) {
        // 继续尝试重连
        this.scheduleReconnect(connectionId);
      } else {
        // 达到最大重连次数，放弃重连
        console.log(`Max reconnect attempts reached for ${connectionId}`);
        this.removeConnection(connectionId);
        this.emitEvent('reconnectFailed', { connectionId, connection });
      }
    }
  }
  
  /**
   * 重连内容脚本
   */
  reconnectContentScript(connectionId, tabId) {
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.sendMessage(tabId, {
        action: 'reconnectContentScript',
        connectionId: connectionId
      }).catch(error => {
        console.warn(`Failed to send reconnect message to tab ${tabId}:`, error);
      });
    }
  }
  
  /**
   * 通用重连逻辑
   */
  reconnectGeneric(connectionId) {
    // 发送重连事件，让其他组件处理
    this.emitEvent('reconnectRequested', { connectionId });
  }
  
  /**
   * 移除连接
   */
  removeConnection(connectionId) {
    // 清理定时器
    this.stopHeartbeat(connectionId);
    
    const timeoutId = this.reconnectTimeouts.get(connectionId);
    if (timeoutId) {
      clearTimeout(timeoutId);
      this.reconnectTimeouts.delete(connectionId);
    }
    
    // 移除连接数据
    this.connections.delete(connectionId);
    this.connectionStates.delete(connectionId);
    
    console.log(`Connection removed: ${connectionId}`);
  }
  
  /**
   * 清理过期连接
   */
  cleanupStaleConnections() {
    const now = Date.now();
    const staleThreshold = 5 * 60 * 1000; // 5分钟
    
    for (const [connectionId, connection] of this.connections) {
      if (!connection.connected && 
          connection.disconnectedAt && 
          (now - connection.disconnectedAt) > staleThreshold) {
        this.removeConnection(connectionId);
      }
    }
  }
  
  /**
   * 处理扩展启动
   */
  handleExtensionStartup() {
    console.log('Extension startup detected, reinitializing connections');
    
    // 清理所有现有连接
    for (const connectionId of this.connections.keys()) {
      this.removeConnection(connectionId);
    }
    
    // 重置统计信息
    this.stats.activeConnections = 0;
  }
  
  /**
   * 生成连接ID
   */
  generateConnectionId() {
    return `conn_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
  
  /**
   * 广播消息到所有连接
   */
  broadcastMessage(message, filter = null) {
    let sent = 0;
    
    for (const [connectionId, connection] of this.connections) {
      if (!connection.connected) {
        continue;
      }
      
      // 应用过滤器
      if (filter && !filter(connection)) {
        continue;
      }
      
      try {
        connection.port.postMessage(message);
        sent++;
      } catch (error) {
        console.error(`Failed to broadcast to ${connectionId}:`, error);
        this.handleConnectionError(connectionId, error);
      }
    }
    
    return sent;
  }
  
  /**
   * 发送消息到特定连接
   */
  sendMessage(connectionId, message) {
    const connection = this.connections.get(connectionId);
    if (!connection || !connection.connected) {
      throw new Error(`Connection not available: ${connectionId}`);
    }
    
    try {
      connection.port.postMessage(message);
      connection.messageCount++;
      return true;
    } catch (error) {
      this.handleConnectionError(connectionId, error);
      throw error;
    }
  }
  
  /**
   * 获取连接信息
   */
  getConnection(connectionId) {
    return this.connections.get(connectionId);
  }
  
  /**
   * 获取连接状态
   */
  getConnectionStatus(connectionId) {
    return this.connectionStates.get(connectionId) || ConnectionStatus.DISCONNECTED;
  }
  
  /**
   * 获取所有活动连接
   */
  getActiveConnections() {
    const active = [];
    for (const [connectionId, connection] of this.connections) {
      if (connection.connected) {
        active.push({ connectionId, ...connection });
      }
    }
    return active;
  }
  
  /**
   * 获取统计信息
   */
  getStats() {
    return {
      ...this.stats,
      connections: this.connections.size,
      heartbeatIntervals: this.heartbeatIntervals.size,
      reconnectTimeouts: this.reconnectTimeouts.size
    };
  }
  
  /**
   * 添加事件监听器
   */
  addEventListener(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(callback);
  }
  
  /**
   * 移除事件监听器
   */
  removeEventListener(event, callback) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }
  
  /**
   * 触发事件
   */
  emitEvent(event, data) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }
  
  /**
   * 销毁连接管理器
   */
  destroy() {
    // 清理所有连接
    for (const connectionId of this.connections.keys()) {
      this.removeConnection(connectionId);
    }
    
    // 清理事件监听器
    this.eventListeners.clear();
    
    console.log('Connection manager destroyed');
  }
}

// 导出类
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ConnectionManager;
} else if (typeof globalThis !== 'undefined') {
  globalThis.ConnectionManager = ConnectionManager;
}