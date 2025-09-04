# 图标资源说明

本目录包含Chrome扩展所需的图标文件。

## 图标规格要求

### 必需图标尺寸
- `icon16.png` - 16x16像素 - 扩展管理器和工具栏
- `icon48.png` - 48x48像素 - 扩展管理器
- `icon128.png` - 128x128像素 - Chrome Web Store

### 设计要求
- **主题适配**: 需要为明暗主题提供合适的对比度
- **识别性**: 图标应该清楚表达翻译功能的含义
- **品质**: 使用高质量的PNG格式，支持透明背景
- **风格**: 遵循Chrome扩展设计指南的现代化风格

### 建议设计元素
- 语言符号（如字母A/B、文字转换箭头）
- 翻译相关图标（双向箭头、文档转换等）
- 简洁的配色方案（推荐使用蓝色调 #4a90e2）

## 临时占位图标

在开发阶段，可以使用以下方式创建临时图标：

1. **在线图标生成器**
   - https://www.favicon-generator.org/
   - https://realfavicongenerator.net/

2. **设计软件**
   - Figma (免费)
   - GIMP (免费)
   - Adobe Illustrator/Photoshop

3. **图标库**
   - Google Material Icons
   - Font Awesome Icons
   - Feather Icons

## 文件位置
```
assets/icons/
├── icon16.png    # 16x16像素
├── icon48.png    # 48x48像素
├── icon128.png   # 128x128像素
└── README.md     # 本说明文件
```

## 注意事项

1. **版权**: 确保使用的图标有适当的使用权限
2. **格式**: 必须使用PNG格式，支持透明背景
3. **命名**: 文件名必须与manifest.json中的配置保持一致
4. **压缩**: 适当压缩图片以减小扩展包体积

## Chrome商店要求

如果计划发布到Chrome Web Store，还需要额外的素材：

- **应用截图**: 1280x800 或 640x400像素
- **宣传图片**: 440x280像素
- **图标**: 上述已列出的规格

更多详细信息请参考[Chrome Web Store开发者文档](https://developer.chrome.com/docs/webstore/images/)。