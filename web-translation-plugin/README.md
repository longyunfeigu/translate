# Web Translation Plugin

一个轻量级的Chrome扩展，通过右键菜单选中文本并调用OpenAI API进行翻译，在侧边栏显示结果。

## 功能特性

- ✅ 右键菜单翻译选中文本
- ✅ 支持多种目标语言
- ✅ 弹窗界面快速翻译
- ✅ 完整的设置页面
- ✅ 键盘快捷键支持 (Ctrl+Shift+T)
- 🚧 侧边栏显示翻译结果 (开发中)
- 🚧 OpenAI API集成 (开发中)
- 🚧 翻译结果缓存 (开发中)

## 技术架构

- **Chrome Extension Manifest V3**: 使用最新的扩展规范
- **原生JavaScript**: 无框架依赖，轻量高效
- **Service Worker**: 后台处理API调用和消息传递
- **Chrome Storage API**: 安全存储配置和缓存

## 开发状态

当前版本：1.0.0-alpha  
项目状态：开发中

### 已完成的模块
- [x] 基础项目结构
- [x] Manifest V3配置
- [x] 弹窗界面 (popup)
- [x] 设置页面 (options)
- [x] 基础的Service Worker
- [x] 内容脚本框架
- [x] 右键菜单集成

### 开发中的模块
- [ ] OpenAI API集成
- [ ] 消息传递协调
- [ ] 侧边栏UI实现
- [ ] 翻译结果缓存
- [ ] 错误处理优化
- [ ] 端到端测试

## 安装和使用

### 开发者模式安装

1. 克隆项目到本地
2. 打开Chrome浏览器，进入扩展管理页面 (`chrome://extensions/`)
3. 开启"开发者模式"
4. 点击"加载已解压的扩展程序"
5. 选择项目的根目录

### 配置设置

1. 点击扩展图标或通过扩展管理页面进入设置
2. 在"API配置"中输入您的OpenAI API Key
3. 选择适合的翻译模型和目标语言
4. 保存设置并测试连接

## 使用方法

1. **右键菜单翻译**: 选中网页文本，右键选择"翻译选中文本"
2. **弹窗翻译**: 点击扩展图标，在弹窗中输入或粘贴文本
3. **快捷键翻译**: 选中文本后按 `Ctrl+Shift+T`

## 权限说明

- `contextMenus`: 在右键菜单中添加翻译选项
- `storage`: 安全存储用户设置和缓存
- `activeTab`: 访问当前标签页以获取选中文本
- `scripting`: 注入内容脚本处理页面交互
- `host_permissions`: 调用OpenAI API (https://*.openai.com/*)

## 开发团队

本项目采用多Agent协作开发模式，各个模块由专门的Agent负责：

- **项目架构**: 基础结构和配置
- **后台服务**: Service Worker和消息处理
- **API集成**: OpenAI接口封装和错误处理
- **用户界面**: 弹窗和设置页面
- **测试验证**: 功能测试和用户体验验证

## 许可证

MIT License - 查看 [LICENSE](LICENSE) 文件了解详情。

## 贡献

欢迎提交Issue和Pull Request！请确保：

1. 遵循现有的代码风格
2. 添加适当的测试
3. 更新相关文档

## 联系方式

- GitHub Issues: [项目Issue页面](https://github.com/longyunfeigu/translate/issues/1)
- 项目文档: 查看 `docs/` 目录

---

**注意**: 本扩展需要用户自备OpenAI API Key，请确保遵守OpenAI的使用条款和条件。