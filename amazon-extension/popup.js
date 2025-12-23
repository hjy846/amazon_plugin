// Popup Script - Amazon扩展弹窗逻辑
// 处理用户界面交互和与background script的通信

// DOM元素
const elements = {
  extractBtn: null,
  cancelBtn: null,
  statusMessage: null,
  successMessage: null,
  includeSponsored: null,
  exportSinglePage: null,
  multiPageOption: null,
  maxPages: null,
  progressBar: null,
  progressText: null,
  progressContainer: null
};

// 状态
let isExtracting = false;

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  initializeElements();
  setupEventListeners();
  loadSettings();
});

// 初始化DOM元素
function initializeElements() {
  elements.extractBtn = document.getElementById('extractBtn');
  elements.cancelBtn = document.getElementById('cancelBtn');
  elements.statusMessage = document.getElementById('statusMessage');
  elements.successMessage = document.getElementById('successMessage');
  elements.includeSponsored = document.getElementById('includeSponsored');
  elements.exportSinglePage = document.getElementById('exportSinglePage');
  elements.multiPageOption = document.getElementById('multiPageOption');
  elements.maxPages = document.getElementById('maxPages');
  elements.progressBar = document.getElementById('progressBar');
  elements.progressText = document.getElementById('progressText');
  elements.progressContainer = document.getElementById('progressContainer');
}

// 设置事件监听器
function setupEventListeners() {
  // 导出按钮
  elements.extractBtn.addEventListener('click', startExtraction);

  // 取消按钮
  elements.cancelBtn.addEventListener('click', cancelExtraction);

  // 单页/多页切换
  elements.exportSinglePage.addEventListener('change', (e) => {
    elements.multiPageOption.style.display = e.target.checked ? 'none' : 'block';
  });

  // 字段选择变化时保存设置
  document.querySelectorAll('input[type="checkbox"][id^="field"]').forEach(checkbox => {
    checkbox.addEventListener('change', saveSettings);
  });

  // 监听background script的消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'generateExcelInPopup') {
      // 在popup中处理Excel生成
      generateExcelFileInPopup(message.data, message.config)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({
          success: false,
          message: `Excel生成失败: ${error.message}`
        }));
      return true; // 保持消息通道开放
    } else if (message.action === 'updateProgress') {
      // 处理多页面提取进度更新
      updateProgress(message.message || `提取进度: ${message.currentPage}/${message.totalPages}`, message.currentPage, message.totalPages);
      sendResponse({ success: true });
    } else if (message.action === 'extractionError') {
      // 处理多页面提取错误
      showError(message.message);
      updateUIState('error');
      sendResponse({ success: true });
    } else if (message.action === 'extractionComplete') {
      // 处理多页面提取完成
      showSuccess(message.message);
      updateUIState('completed');
      sendResponse({ success: true });
    } else {
      handleBackgroundMessage(message);
    }
  });
}

// 加载设置
async function loadSettings() {
  try {
    const settings = await chrome.storage.sync.get({
      includeSponsored: true,
      exportSinglePage: true,
      maxPages: 5,
      fields: ['asin', 'title', 'price', 'imageUrl', 'rating', 'reviewCount', 'isSponsored', 'position']
    });

    // 应用设置
    elements.includeSponsored.checked = settings.includeSponsored;
    elements.exportSinglePage.checked = settings.exportSinglePage;
    elements.maxPages.value = settings.maxPages;
    elements.multiPageOption.style.display = settings.exportSinglePage ? 'none' : 'block';

    // 设置字段选择
    const allFields = ['asin', 'title', 'price', 'imageUrl', 'rating', 'reviewCount', 'isSponsored', 'position'];
    allFields.forEach(field => {
      const checkbox = document.getElementById(`field${capitalize(field)}`);
      if (checkbox) {
        checkbox.checked = settings.fields.includes(field);
      }
    });
  } catch (error) {
    console.error('加载设置失败:', error);
  }
}

// 保存设置
async function saveSettings() {
  try {
    const fields = [];
    document.querySelectorAll('input[type="checkbox"][id^="field"]:checked').forEach(checkbox => {
      const field = normalizeFieldKey(checkbox.id.replace('field', ''));
      fields.push(field);
    });

    await chrome.storage.sync.set({
      includeSponsored: elements.includeSponsored.checked,
      exportSinglePage: elements.exportSinglePage.checked,
      maxPages: parseInt(elements.maxPages.value) || 5,
      fields: fields
    });
  } catch (error) {
    console.error('保存设置失败:', error);
  }
}

// 开始数据提取
async function startExtraction() {
  if (isExtracting) return;

  try {
    isExtracting = true;
    updateUIState('extracting');
    hideMessages();
    updateProgress('准备提取数据...');

    // 获取配置
    const config = getExtractionConfig();

    // 检查是否为多页面模式
    if (!config.exportSinglePage) {
      // 多页面提取模式
      updateProgress('开始多页面数据提取...');

      const response = await sendMessageToBackground({
        action: 'startMultiPageExtraction',
        config: config
      });

      if (response.success) {
        // 多页面提取已开始，等待完成
        console.log('多页面提取已启动:', response.message);
        // 不直接显示成功，等待实际完成
      } else {
        throw new Error(response.message || '多页面提取启动失败');
      }
    } else {
      // 单页面提取模式
      updateProgress('提取当前页面数据...');

      const response = await sendMessageToBackground({
        action: 'extractData',
        config: config
      });

      if (response.success) {
        // 数据提取成功，在popup中直接生成Excel
        updateProgress('正在生成Excel文件...');
        await generateExcelFile(response.data.products, config);

        showSuccess(`成功导出${response.data.products.length}个商品数据`);
        updateUIState('completed');
      } else {
        throw new Error(response.message || '数据提取失败');
      }
    }
  } catch (error) {
    showError(`提取失败: ${error.message}`);
    updateUIState('error');
  } finally {
    isExtracting = false;
    hideProgress();
  }
}

// 取消提取
function cancelExtraction() {
  isExtracting = false;
  sendMessageToBackground({ action: 'cancelExtraction' });
  updateUIState('idle');
  hideProgress();
}

// 获取提取配置
function getExtractionConfig() {
  const fields = [];
  document.querySelectorAll('input[type="checkbox"][id^="field"]:checked').forEach(checkbox => {
    const field = normalizeFieldKey(checkbox.id.replace('field', ''));
    fields.push(field);
  });

  return {
    includeSponsored: elements.includeSponsored.checked,
    exportSinglePage: elements.exportSinglePage.checked,
    maxPages: parseInt(elements.maxPages.value) || 5,
    fields: fields.length > 0 ? fields : ['asin', 'title', 'price'] // 至少包含基本字段
  };
}

// 生成Excel文件
async function generateExcelFile(products, config) {
  try {
    // 确保有数据
    if (!products || products.length === 0) {
      throw new Error('没有找到商品数据');
    }

    // 直接在popup中生成Excel文件
    const result = await generateExcelFileInPopup(products, config);
    return result;
  } catch (error) {
    throw new Error(`Excel生成失败: ${error.message}`);
  }
}

// 在popup中生成Excel文件
async function generateExcelFileInPopup(products, config) {
  try {
    // 确保有数据
    if (!products || products.length === 0) {
      throw new Error('没有找到商品数据');
    }

    updateProgress('正在生成Excel文件...');

    // 使用popup.js中的Excel生成工具
    const workbook = await window.excelGenerator.createWorkbook(products, config);
    const fileName = `amazon_export_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.xlsx`;

    // 下载Excel文件
    window.excelGenerator.downloadExcel(workbook, fileName);

    return {
      success: true,
      message: `成功导出${products.length}个商品数据`
    };
  } catch (error) {
    throw new Error(`Excel生成失败: ${error.message}`);
  }
}

// 发送消息到background script
function sendMessageToBackground(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// 处理来自background script的消息
function handleBackgroundMessage(message) {
  switch (message.action) {
    case 'updateProgress':
      updateProgress(message.message, message.currentPage, message.totalPages);
      break;
  }
}

// 更新UI状态
function updateUIState(state) {
  switch (state) {
    case 'idle':
      elements.extractBtn.disabled = false;
      elements.extractBtn.textContent = '开始导出';
      elements.cancelBtn.style.display = 'none';
      break;
    case 'extracting':
      elements.extractBtn.disabled = true;
      elements.extractBtn.textContent = '正在导出...';
      elements.cancelBtn.style.display = 'block';
      break;
    case 'completed':
      elements.extractBtn.disabled = false;
      elements.extractBtn.textContent = '导出完成';
      elements.cancelBtn.style.display = 'none';
      setTimeout(() => {
        elements.extractBtn.textContent = '开始导出';
      }, 2000);
      break;
    case 'error':
      elements.extractBtn.disabled = false;
      elements.extractBtn.textContent = '重新导出';
      elements.cancelBtn.style.display = 'none';
      break;
  }
}

// 更新进度显示
function updateProgress(message, currentPage, totalPages) {
  if (elements.progressContainer) {
    elements.progressContainer.style.display = 'block';
    elements.progressText.textContent = message;

    // 如果有页码信息，更新进度条
    if (currentPage && totalPages && elements.progressBar) {
      const percentage = Math.round((currentPage / totalPages) * 100);
      elements.progressBar.style.width = `${percentage}%`;

      if (typeof totalPages === 'number' && totalPages > 0) {
        elements.progressText.textContent = `${message} (${currentPage}/${totalPages})`;
      }
    }
  }
}

// 隐藏进度
function hideProgress() {
  if (elements.progressContainer) {
    elements.progressContainer.style.display = 'none';
  }
  if (elements.progressBar) {
    elements.progressBar.style.width = '0%';
  }
}

// 显示错误消息
function showError(message) {
  if (elements.statusMessage) {
    elements.statusMessage.textContent = message;
    elements.statusMessage.style.display = 'block';
  }
}

// 显示成功消息
function showSuccess(message) {
  if (elements.successMessage) {
    elements.successMessage.textContent = message;
    elements.successMessage.style.display = 'block';
  }
}

// 隐藏所有消息
function hideMessages() {
  if (elements.statusMessage) {
    elements.statusMessage.style.display = 'none';
  }
  if (elements.successMessage) {
    elements.successMessage.style.display = 'none';
  }
}

// 工具函数：首字母大写
function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// 将字段勾选ID转换为数据字段名
function normalizeFieldKey(rawKey) {
  const key = rawKey.toLowerCase();
  if (key === 'imageurl') return 'imageUrl';
  if (key === 'reviewcount') return 'reviewCount';
  if (key === 'issponsored') return 'isSponsored';
  return key;
}
