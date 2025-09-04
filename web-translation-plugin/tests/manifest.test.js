// Web Translation Plugin - Manifest 测试
// 验证manifest.json的基础配置是否正确

/**
 * 简单的测试框架
 */
class SimpleTest {
  constructor(name) {
    this.name = name;
    this.tests = [];
    this.results = { passed: 0, failed: 0, errors: [] };
  }
  
  test(description, testFn) {
    this.tests.push({ description, testFn });
  }
  
  async run() {
    console.log(`\n🧪 Running tests for: ${this.name}\n`);
    
    for (const { description, testFn } of this.tests) {
      try {
        await testFn();
        console.log(`✅ ${description}`);
        this.results.passed++;
      } catch (error) {
        console.log(`❌ ${description}`);
        console.log(`   Error: ${error.message}`);
        this.results.failed++;
        this.results.errors.push({ description, error: error.message });
      }
    }
    
    console.log(`\n📊 Test Results:`);
    console.log(`   Passed: ${this.results.passed}`);
    console.log(`   Failed: ${this.results.failed}`);
    console.log(`   Total: ${this.tests.length}`);
    
    if (this.results.failed > 0) {
      console.log(`\n❌ Failures:`);
      this.results.errors.forEach(({ description, error }) => {
        console.log(`   - ${description}: ${error}`);
      });
    }
    
    return this.results.failed === 0;
  }
}

/**
 * 测试辅助函数
 */
function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual(actual, expected, message = '') {
  if (actual !== expected) {
    throw new Error(`${message} Expected: ${expected}, Actual: ${actual}`);
  }
}

function assertExists(value, message = 'Value should exist') {
  if (value === undefined || value === null) {
    throw new Error(message);
  }
}

/**
 * 加载和验证manifest.json
 */
async function loadManifest() {
  try {
    const fs = require('fs');
    const path = require('path');
    
    const manifestPath = path.join(__dirname, '../manifest.json');
    const manifestContent = fs.readFileSync(manifestPath, 'utf8');
    return JSON.parse(manifestContent);
  } catch (error) {
    throw new Error(`Failed to load manifest.json: ${error.message}`);
  }
}

/**
 * Manifest基础验证测试
 */
const manifestTests = new SimpleTest('Manifest.json Validation');

// 测试基本结构
manifestTests.test('Manifest exists and is valid JSON', async () => {
  const manifest = await loadManifest();
  assertExists(manifest, 'Manifest should be loaded');
});

manifestTests.test('Has correct manifest version', async () => {
  const manifest = await loadManifest();
  assertEqual(manifest.manifest_version, 3, 'Should use Manifest V3');
});

manifestTests.test('Has required basic fields', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.name, 'Name field is required');
  assertExists(manifest.version, 'Version field is required');
  assertExists(manifest.description, 'Description field is required');
});

manifestTests.test('Has correct extension name', async () => {
  const manifest = await loadManifest();
  assertEqual(manifest.name, 'Web Translation Plugin', 'Extension name should match');
});

manifestTests.test('Has valid version format', async () => {
  const manifest = await loadManifest();
  const versionRegex = /^\d+\.\d+\.\d+$/;
  assert(versionRegex.test(manifest.version), 'Version should follow semver format');
});

// 测试权限配置
manifestTests.test('Has required permissions', async () => {
  const manifest = await loadManifest();
  const requiredPermissions = ['contextMenus', 'storage', 'activeTab', 'scripting'];
  
  assertExists(manifest.permissions, 'Permissions array should exist');
  
  for (const permission of requiredPermissions) {
    assert(
      manifest.permissions.includes(permission),
      `Should include ${permission} permission`
    );
  }
});

manifestTests.test('Has host permissions for OpenAI API', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.host_permissions, 'Host permissions should exist');
  assert(
    manifest.host_permissions.some(host => host.includes('openai.com')),
    'Should have OpenAI API host permission'
  );
});

// 测试后台脚本配置
manifestTests.test('Has valid service worker configuration', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.background, 'Background configuration should exist');
  assertExists(manifest.background.service_worker, 'Service worker path should be specified');
  assertEqual(
    manifest.background.service_worker,
    'src/background/background.js',
    'Service worker path should be correct'
  );
});

// 测试Action配置
manifestTests.test('Has valid action configuration', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.action, 'Action configuration should exist');
  assertExists(manifest.action.default_popup, 'Default popup should be specified');
  assertEqual(
    manifest.action.default_popup,
    'src/popup/popup.html',
    'Popup path should be correct'
  );
});

// 测试图标配置
manifestTests.test('Has icon configurations', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.icons, 'Icons configuration should exist');
  
  const requiredSizes = ['16', '48', '128'];
  for (const size of requiredSizes) {
    assertExists(manifest.icons[size], `Should have ${size}x${size} icon`);
  }
  
  // 检查Action图标
  assertExists(manifest.action.default_icon, 'Action should have default icons');
  for (const size of requiredSizes) {
    assertExists(manifest.action.default_icon[size], `Action should have ${size}x${size} icon`);
  }
});

// 测试内容脚本配置
manifestTests.test('Has valid content script configuration', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.content_scripts, 'Content scripts should be configured');
  assert(manifest.content_scripts.length > 0, 'Should have at least one content script');
  
  const contentScript = manifest.content_scripts[0];
  assertExists(contentScript.matches, 'Content script should have match patterns');
  assertExists(contentScript.js, 'Content script should specify JS files');
  assert(
    contentScript.js.includes('src/content/content.js'),
    'Should include content.js file'
  );
});

// 测试选项页面配置
manifestTests.test('Has options page configuration', async () => {
  const manifest = await loadManifest();
  assertExists(manifest.options_page, 'Options page should be configured');
  assertEqual(
    manifest.options_page,
    'src/options/options.html',
    'Options page path should be correct'
  );
});

/**
 * 文件存在性测试
 */
const fileTests = new SimpleTest('Required Files Existence');

fileTests.test('All referenced files exist', async () => {
  const fs = require('fs');
  const path = require('path');
  
  const requiredFiles = [
    'src/background/background.js',
    'src/popup/popup.html',
    'src/popup/popup.css',
    'src/popup/popup.js',
    'src/options/options.html',
    'src/options/options.css',
    'src/options/options.js',
    'src/content/content.js'
  ];
  
  const basePath = path.join(__dirname, '..');
  
  for (const file of requiredFiles) {
    const filePath = path.join(basePath, file);
    assert(fs.existsSync(filePath), `File ${file} should exist`);
  }
});

fileTests.test('Directory structure is correct', async () => {
  const fs = require('fs');
  const path = require('path');
  
  const requiredDirectories = [
    'src',
    'src/background',
    'src/content',
    'src/popup',
    'src/options',
    'assets',
    'assets/icons',
    'tests',
    'docs'
  ];
  
  const basePath = path.join(__dirname, '..');
  
  for (const dir of requiredDirectories) {
    const dirPath = path.join(basePath, dir);
    assert(fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory(), 
           `Directory ${dir} should exist`);
  }
});

/**
 * 运行所有测试
 */
async function runAllTests() {
  console.log('🚀 Starting Web Translation Plugin Tests\n');
  console.log('=' + '='.repeat(50));
  
  try {
    const manifestResult = await manifestTests.run();
    const fileResult = await fileTests.run();
    
    console.log('\n' + '=' + '='.repeat(50));
    console.log(`\n🏁 Overall Test Results:`);
    
    if (manifestResult && fileResult) {
      console.log('✅ All tests passed! Extension basic structure is valid.');
      process.exit(0);
    } else {
      console.log('❌ Some tests failed. Please check the errors above.');
      process.exit(1);
    }
    
  } catch (error) {
    console.log(`\n💥 Test runner error: ${error.message}`);
    process.exit(1);
  }
}

// 如果直接运行此文件，执行测试
if (require.main === module) {
  runAllTests();
}

// 导出测试以便其他文件使用
module.exports = {
  SimpleTest,
  assert,
  assertEqual,
  assertExists,
  loadManifest,
  manifestTests,
  fileTests,
  runAllTests
};