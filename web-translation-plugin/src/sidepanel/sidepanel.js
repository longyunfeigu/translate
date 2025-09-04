/**
 * Web Translation Plugin - Sidepanel Script
 * 侧边栏用户界面逻辑
 */

class SidepanelManager {
    constructor() {
        this.isInitialized = false;
        this.currentTranslation = null;
        this.sessionCount = 0;
        this.totalCount = 0;
        this.connectionStatus = 'connected';
        this.historyCollapsed = true;
        this.translationHistory = [];
        
        this.init();
    }
    
    /**
     * 初始化侧边栏
     */
    async init() {
        try {
            await this.initializeElements();
            await this.loadUserStats();
            await this.loadTranslationHistory();
            this.setupEventListeners();
            this.setupMessageListeners();
            this.updateConnectionStatus();
            this.showStatus('就绪', 'ready');
            
            this.isInitialized = true;
            console.log('Sidepanel initialized successfully');
        } catch (error) {
            console.error('Failed to initialize sidepanel:', error);
            this.showError('初始化失败', error.message);
        }
    }
    
    /**
     * 获取DOM元素
     */
    async initializeElements() {
        this.elements = {
            // 状态指示器
            statusIndicator: document.getElementById('statusIndicator'),
            statusText: document.querySelector('.status-text'),
            statusDot: document.querySelector('.status-dot'),
            
            // 主要内容区域
            resultEmpty: document.getElementById('resultEmpty'),
            resultContent: document.getElementById('resultContent'),
            sourceText: document.getElementById('sourceText'),
            translationText: document.getElementById('translationText'),
            detectedLang: document.getElementById('detectedLang'),
            targetLang: document.getElementById('targetLang'),
            
            // 状态显示
            loadingState: document.getElementById('loadingState'),
            progressBar: document.getElementById('progressBar'),
            errorMessage: document.getElementById('errorMessage'),
            errorDetails: document.getElementById('errorDetails'),
            errorSuggestions: document.getElementById('errorSuggestions'),
            
            // 历史记录
            historySection: document.getElementById('historySection'),
            historyHeader: document.getElementById('historyHeader'),
            historyList: document.getElementById('historyList'),
            
            // 操作按钮
            retryBtn: document.getElementById('retryBtn'),
            clearBtn: document.getElementById('clearBtn'),
            settingsBtn: document.getElementById('settingsBtn'),
            copySourceBtn: document.getElementById('copySourceBtn'),
            copyTranslationBtn: document.getElementById('copyTranslationBtn'),
            
            // 统计信息
            sessionCount: document.getElementById('sessionCount'),
            totalCount: document.getElementById('totalCount'),
            connectionStatus: document.getElementById('connectionStatus'),
            connectionDot: document.querySelector('.connection-dot'),
            connectionText: document.querySelector('.connection-text'),
            
            // 通知和模态框
            toast: document.getElementById('toast'),
            toastContent: document.getElementById('toastContent'),
            confirmModal: document.getElementById('confirmModal'),
            modalTitle: document.getElementById('modalTitle'),
            modalMessage: document.getElementById('modalMessage'),
            modalCancelBtn: document.getElementById('modalCancelBtn'),
            modalConfirmBtn: document.getElementById('modalConfirmBtn')
        };
        
        // 验证所有关键元素是否存在
        const missingElements = Object.entries(this.elements)
            .filter(([key, element]) => !element)
            .map(([key]) => key);
            
        if (missingElements.length > 0) {
            throw new Error(`Missing DOM elements: ${missingElements.join(', ')}`);
        }
    }
    
    /**
     * 设置事件监听器
     */
    setupEventListeners() {
        // 操作按钮
        this.elements.retryBtn.addEventListener('click', () => this.handleRetry());
        this.elements.clearBtn.addEventListener('click', () => this.handleClear());
        this.elements.settingsBtn.addEventListener('click', () => this.handleSettings());
        
        // 复制按钮
        this.elements.copySourceBtn.addEventListener('click', () => this.handleCopy('source'));
        this.elements.copyTranslationBtn.addEventListener('click', () => this.handleCopy('translation'));
        
        // 历史记录折叠
        this.elements.historyHeader.addEventListener('click', () => this.toggleHistory());
        
        // 模态框
        this.elements.modalCancelBtn.addEventListener('click', () => this.hideModal());
        this.elements.modalConfirmBtn.addEventListener('click', () => this.confirmModal());
        this.elements.confirmModal.addEventListener('click', (e) => {
            if (e.target === this.elements.confirmModal || e.target.classList.contains('modal-overlay')) {
                this.hideModal();
            }
        });
        
        // 键盘快捷键
        document.addEventListener('keydown', (e) => this.handleKeydown(e));
        
        // 窗口焦点事件
        window.addEventListener('focus', () => this.handleWindowFocus());
        window.addEventListener('blur', () => this.handleWindowBlur());
    }
    
    /**
     * 设置消息监听器
     */
    setupMessageListeners() {
        // 监听来自background的消息
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            this.handleMessage(message, sender, sendResponse);
            return true; // 保持消息通道开放
        });
        
        // 通知background侧边栏已就绪
        this.sendMessage(MessageActions.SIDEBAR_READY, {
            timestamp: Date.now()
        }).catch(error => {
            console.error('Failed to notify sidebar ready:', error);
        });
    }
    
    /**
     * 处理接收到的消息
     */
    async handleMessage(message, sender, sendResponse) {
        try {
            console.log('Sidepanel received message:', message);
            
            switch (message.action) {
                case MessageActions.UPDATE_SIDEBAR:
                    await this.handleUpdateSidebar(message);
                    break;
                    
                case MessageActions.TRANSLATE_TEXT:
                    await this.handleTranslationStart(message);
                    break;
                    
                case 'TRANSLATION_PROGRESS':
                    this.handleTranslationProgress(message);
                    break;
                    
                case 'TRANSLATION_COMPLETED':
                    await this.handleTranslationCompleted(message);
                    break;
                    
                case 'TRANSLATION_FAILED':
                    this.handleTranslationFailed(message);
                    break;
                    
                case MessageActions.PING:
                    sendResponse({ success: true, timestamp: Date.now() });
                    break;
                    
                default:
                    console.log('Unhandled message action:', message.action);
            }
            
            sendResponse({ success: true });
        } catch (error) {
            console.error('Error handling message:', error);
            sendResponse({ success: false, error: error.message });
        }
    }
    
    /**
     * 处理侧边栏更新
     */
    async handleUpdateSidebar(message) {
        if (message.data) {
            const { type, payload } = message.data;
            
            switch (type) {
                case 'translation_result':
                    await this.displayTranslationResult(payload);
                    break;
                case 'loading_start':
                    this.showLoadingState(payload.text);
                    break;
                case 'loading_progress':
                    this.updateLoadingProgress(payload.progress);
                    break;
                case 'error':
                    this.showError(payload.title, payload.message, payload.suggestions);
                    break;
            }
        }
    }
    
    /**
     * 处理翻译开始
     */
    async handleTranslationStart(message) {
        const text = message.text || message.data?.text;
        if (text) {
            this.showLoadingState(text);
            this.currentTranslation = {
                sourceText: text,
                sourceLang: message.sourceLang || 'auto',
                targetLang: message.targetLang || 'zh-CN',
                startTime: Date.now()
            };
        }
    }
    
    /**
     * 处理翻译进度
     */
    handleTranslationProgress(message) {
        const progress = message.progress || 50;
        this.updateLoadingProgress(progress);
    }
    
    /**
     * 处理翻译完成
     */
    async handleTranslationCompleted(message) {
        if (message.data) {
            await this.displayTranslationResult(message.data);
            this.sessionCount++;
            this.totalCount++;
            this.updateStats();
        }
    }
    
    /**
     * 处理翻译失败
     */
    handleTranslationFailed(message) {
        const error = message.error || message.data?.error || {};
        this.showError(
            error.title || '翻译失败',
            error.message || '发生未知错误',
            error.suggestions || ['请检查网络连接', '确认API密钥是否有效', '稍后重试']
        );
    }
    
    /**
     * 显示翻译结果
     */
    async displayTranslationResult(data) {
        try {
            // 隐藏加载和错误状态
            this.hideLoadingState();
            this.hideError();
            
            // 显示结果内容
            this.elements.resultEmpty.style.display = 'none';
            this.elements.resultContent.style.display = 'block';
            
            // 填充数据
            this.elements.sourceText.textContent = data.sourceText || this.currentTranslation?.sourceText || '';
            this.elements.translationText.textContent = data.translationText || '';
            this.elements.detectedLang.textContent = data.detectedLang || data.sourceLang || 'auto';
            this.elements.targetLang.textContent = data.targetLang || 'zh-CN';
            
            // 更新当前翻译数据
            this.currentTranslation = {
                ...this.currentTranslation,
                ...data,
                timestamp: Date.now()
            };
            
            // 启用重试按钮
            this.elements.retryBtn.disabled = false;
            
            // 添加到历史记录
            this.addToHistory(this.currentTranslation);
            
            // 显示成功状态
            this.showStatus('翻译完成', 'ready');
            
            // 添加淡入动画
            this.elements.resultContent.classList.add('fade-in');
            setTimeout(() => {
                this.elements.resultContent.classList.remove('fade-in');
            }, 300);
            
        } catch (error) {
            console.error('Error displaying translation result:', error);
            this.showError('显示错误', '无法显示翻译结果');
        }
    }
    
    /**
     * 显示加载状态
     */
    showLoadingState(text) {
        this.elements.resultEmpty.style.display = 'none';
        this.elements.resultContent.style.display = 'none';
        this.elements.errorMessage.style.display = 'none';
        this.elements.loadingState.style.display = 'block';
        
        this.elements.retryBtn.disabled = true;
        this.showStatus('翻译中...', 'loading');
        
        // 重置进度条
        this.elements.progressBar.style.width = '0%';
        
        // 开始模拟进度
        this.simulateProgress();
    }
    
    /**
     * 隐藏加载状态
     */
    hideLoadingState() {
        this.elements.loadingState.style.display = 'none';
        if (this.progressTimer) {
            clearInterval(this.progressTimer);
            this.progressTimer = null;
        }
    }
    
    /**
     * 更新加载进度
     */
    updateLoadingProgress(progress) {
        this.elements.progressBar.style.width = `${Math.min(progress, 100)}%`;
    }
    
    /**
     * 模拟加载进度
     */
    simulateProgress() {
        let progress = 0;
        this.progressTimer = setInterval(() => {
            progress += Math.random() * 15;
            if (progress >= 90) {
                progress = 90;
            }
            this.updateLoadingProgress(progress);
            
            if (progress >= 90) {
                clearInterval(this.progressTimer);
                this.progressTimer = null;
            }
        }, 300);
    }
    
    /**
     * 显示错误信息
     */
    showError(title, message, suggestions = []) {
        this.elements.resultEmpty.style.display = 'none';
        this.elements.resultContent.style.display = 'none';
        this.elements.loadingState.style.display = 'none';
        this.elements.errorMessage.style.display = 'block';
        
        this.elements.errorMessage.querySelector('.error-title').textContent = title;
        this.elements.errorDetails.textContent = message;
        
        if (suggestions.length > 0) {
            this.elements.errorSuggestions.textContent = '建议: ' + suggestions.join('; ');
        } else {
            this.elements.errorSuggestions.textContent = '';
        }
        
        this.elements.retryBtn.disabled = false;
        this.showStatus('翻译失败', 'error');
        
        this.elements.errorMessage.classList.add('fade-in');
        setTimeout(() => {
            this.elements.errorMessage.classList.remove('fade-in');
        }, 300);
    }
    
    /**
     * 隐藏错误信息
     */
    hideError() {
        this.elements.errorMessage.style.display = 'none';
    }
    
    /**
     * 显示状态
     */
    showStatus(text, type = 'ready') {
        this.elements.statusText.textContent = text;
        
        // 重置状态点样式
        this.elements.statusDot.classList.remove('loading', 'error');
        
        if (type === 'loading') {
            this.elements.statusDot.classList.add('loading');
        } else if (type === 'error') {
            this.elements.statusDot.classList.add('error');
        }
    }
    
    /**
     * 处理重试
     */
    async handleRetry() {
        if (this.currentTranslation && this.currentTranslation.sourceText) {
            try {
                await this.sendMessage(MessageActions.TRANSLATE_TEXT, {
                    text: this.currentTranslation.sourceText,
                    sourceLang: this.currentTranslation.sourceLang,
                    targetLang: this.currentTranslation.targetLang,
                    retry: true
                });
                
                this.showLoadingState(this.currentTranslation.sourceText);
            } catch (error) {
                console.error('Failed to retry translation:', error);
                this.showToast('重试失败: ' + error.message, 'error');
            }
        }
    }
    
    /**
     * 处理清空
     */
    handleClear() {
        this.showModal(
            '确认清空',
            '确定要清空当前翻译结果吗？',
            () => {
                this.clearCurrentResult();
                this.showToast('已清空翻译结果', 'success');
            }
        );
    }
    
    /**
     * 清空当前结果
     */
    clearCurrentResult() {
        this.elements.resultContent.style.display = 'none';
        this.elements.errorMessage.style.display = 'none';
        this.elements.loadingState.style.display = 'none';
        this.elements.resultEmpty.style.display = 'block';
        
        this.currentTranslation = null;
        this.elements.retryBtn.disabled = true;
        this.showStatus('就绪', 'ready');
    }
    
    /**
     * 处理设置
     */
    handleSettings() {
        chrome.runtime.openOptionsPage();
    }
    
    /**
     * 处理复制
     */
    async handleCopy(type) {
        try {
            let textToCopy = '';
            
            if (type === 'source') {
                textToCopy = this.elements.sourceText.textContent;
            } else if (type === 'translation') {
                textToCopy = this.elements.translationText.textContent;
            }
            
            if (!textToCopy) {
                this.showToast('没有可复制的内容', 'warning');
                return;
            }
            
            await navigator.clipboard.writeText(textToCopy);
            this.showToast(`已复制${type === 'source' ? '原文' : '译文'}`, 'success');
            
            // 视觉反馈
            const button = type === 'source' ? this.elements.copySourceBtn : this.elements.copyTranslationBtn;
            button.style.transform = 'scale(0.9)';
            setTimeout(() => {
                button.style.transform = '';
            }, 150);
            
        } catch (error) {
            console.error('Failed to copy text:', error);
            this.showToast('复制失败', 'error');
        }
    }
    
    /**
     * 切换历史记录展开/折叠
     */
    toggleHistory() {
        this.historyCollapsed = !this.historyCollapsed;
        
        this.elements.historyHeader.classList.toggle('collapsed', this.historyCollapsed);
        this.elements.historyList.classList.toggle('collapsed', this.historyCollapsed);
    }
    
    /**
     * 添加到历史记录
     */
    addToHistory(translation) {
        // 避免重复添加
        if (this.translationHistory.length > 0) {
            const lastItem = this.translationHistory[0];
            if (lastItem.sourceText === translation.sourceText && 
                lastItem.translationText === translation.translationText) {
                return;
            }
        }
        
        // 添加到历史记录开头
        this.translationHistory.unshift({
            ...translation,
            id: Date.now().toString()
        });
        
        // 限制历史记录数量
        if (this.translationHistory.length > 50) {
            this.translationHistory = this.translationHistory.slice(0, 50);
        }
        
        // 更新显示
        this.updateHistoryDisplay();
        
        // 保存到本地存储
        this.saveTranslationHistory();
    }
    
    /**
     * 更新历史记录显示
     */
    updateHistoryDisplay() {
        const historyList = this.elements.historyList;
        historyList.innerHTML = '';
        
        if (this.translationHistory.length === 0) {
            historyList.innerHTML = '<div class="history-empty">暂无翻译记录</div>';
            return;
        }
        
        this.translationHistory.slice(0, 10).forEach(item => {
            const historyItem = this.createHistoryItem(item);
            historyList.appendChild(historyItem);
        });
    }
    
    /**
     * 创建历史记录项
     */
    createHistoryItem(translation) {
        const item = document.createElement('div');
        item.className = 'history-item';
        item.dataset.id = translation.id;
        
        const timeStr = new Date(translation.timestamp).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        item.innerHTML = `
            <div class="history-source">${this.escapeHtml(translation.sourceText)}</div>
            <div class="history-translation">${this.escapeHtml(translation.translationText)}</div>
            <div class="history-meta">
                <span>${translation.detectedLang || translation.sourceLang} → ${translation.targetLang}</span>
                <span>${timeStr}</span>
            </div>
        `;
        
        // 点击恢复翻译结果
        item.addEventListener('click', () => {
            this.restoreTranslation(translation);
        });
        
        return item;
    }
    
    /**
     * 恢复历史翻译
     */
    restoreTranslation(translation) {
        this.currentTranslation = translation;
        this.displayTranslationResult(translation);
        this.showToast('已恢复翻译结果', 'success');
    }
    
    /**
     * 处理键盘事件
     */
    handleKeydown(event) {
        // Ctrl/Cmd + C: 复制译文
        if ((event.ctrlKey || event.metaKey) && event.key === 'c') {
            if (this.elements.translationText.textContent) {
                event.preventDefault();
                this.handleCopy('translation');
            }
        }
        
        // Ctrl/Cmd + Shift + C: 复制原文
        if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'C') {
            if (this.elements.sourceText.textContent) {
                event.preventDefault();
                this.handleCopy('source');
            }
        }
        
        // F5 或 Ctrl/Cmd + R: 重试
        if (event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key === 'r')) {
            if (!this.elements.retryBtn.disabled) {
                event.preventDefault();
                this.handleRetry();
            }
        }
        
        // Escape: 隐藏模态框
        if (event.key === 'Escape') {
            if (this.elements.confirmModal.style.display !== 'none') {
                this.hideModal();
            }
        }
    }
    
    /**
     * 窗口获得焦点
     */
    handleWindowFocus() {
        this.updateConnectionStatus();
    }
    
    /**
     * 窗口失去焦点
     */
    handleWindowBlur() {
        // 可以在这里添加一些清理逻辑
    }
    
    /**
     * 更新连接状态
     */
    async updateConnectionStatus() {
        try {
            const response = await this.sendMessage(MessageActions.PING);
            this.setConnectionStatus('connected');
        } catch (error) {
            this.setConnectionStatus('disconnected');
        }
    }
    
    /**
     * 设置连接状态
     */
    setConnectionStatus(status) {
        this.connectionStatus = status;
        
        this.elements.connectionDot.classList.remove('disconnected', 'connecting');
        
        switch (status) {
            case 'connected':
                this.elements.connectionText.textContent = '已连接';
                break;
            case 'connecting':
                this.elements.connectionDot.classList.add('connecting');
                this.elements.connectionText.textContent = '连接中...';
                break;
            case 'disconnected':
                this.elements.connectionDot.classList.add('disconnected');
                this.elements.connectionText.textContent = '连接断开';
                break;
        }
    }
    
    /**
     * 加载用户统计
     */
    async loadUserStats() {
        try {
            const response = await this.sendMessage(MessageActions.GET_STATS);
            if (response.success && response.data) {
                this.totalCount = response.data.totalTranslations || 0;
                this.sessionCount = response.data.sessionTranslations || 0;
                this.updateStats();
            }
        } catch (error) {
            console.error('Failed to load user stats:', error);
        }
    }
    
    /**
     * 更新统计显示
     */
    updateStats() {
        this.elements.sessionCount.textContent = this.sessionCount.toString();
        this.elements.totalCount.textContent = this.totalCount.toString();
    }
    
    /**
     * 加载翻译历史
     */
    async loadTranslationHistory() {
        try {
            const response = await this.sendMessage(MessageActions.GET_TRANSLATION_HISTORY);
            if (response.success && response.data) {
                this.translationHistory = response.data.slice(0, 50) || [];
                this.updateHistoryDisplay();
            }
        } catch (error) {
            console.error('Failed to load translation history:', error);
        }
    }
    
    /**
     * 保存翻译历史
     */
    async saveTranslationHistory() {
        try {
            // 只保存最近的50条记录
            const historyToSave = this.translationHistory.slice(0, 50);
            await chrome.storage.local.set({ 
                translationHistory: historyToSave 
            });
        } catch (error) {
            console.error('Failed to save translation history:', error);
        }
    }
    
    /**
     * 发送消息到background
     */
    async sendMessage(action, data = {}) {
        return new Promise((resolve, reject) => {
            const message = MessageFactory.createMessage(action, data, {
                source: MessageSources.SIDEBAR
            });
            
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else if (response && response.success) {
                    resolve(response);
                } else {
                    reject(new Error(response?.error || 'Unknown error'));
                }
            });
        });
    }
    
    /**
     * 显示Toast通知
     */
    showToast(message, type = 'info') {
        this.elements.toastContent.textContent = message;
        this.elements.toast.className = `toast ${type}`;
        this.elements.toast.classList.add('show');
        
        setTimeout(() => {
            this.elements.toast.classList.remove('show');
        }, 3000);
    }
    
    /**
     * 显示模态框
     */
    showModal(title, message, onConfirm) {
        this.elements.modalTitle.textContent = title;
        this.elements.modalMessage.textContent = message;
        this.modalConfirmCallback = onConfirm;
        this.elements.confirmModal.style.display = 'block';
    }
    
    /**
     * 隐藏模态框
     */
    hideModal() {
        this.elements.confirmModal.style.display = 'none';
        this.modalConfirmCallback = null;
    }
    
    /**
     * 确认模态框
     */
    confirmModal() {
        if (this.modalConfirmCallback) {
            this.modalConfirmCallback();
        }
        this.hideModal();
    }
    
    /**
     * HTML转义
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// 初始化侧边栏管理器
let sidepanelManager;

// DOM加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        sidepanelManager = new SidepanelManager();
    });
} else {
    sidepanelManager = new SidepanelManager();
}

// 导出给全局使用（用于调试）
window.sidepanelManager = sidepanelManager;