// Chrome扩展后台脚本
// 处理来自content script和popup的消息

// 监听来自popup和content script的消息
try {
  importScripts('lib/exceljs.min.js');
} catch (error) {
  console.error('无法加载ExcelJS库:', error);
}
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request.action);

  switch (request.action) {
    case 'extractData':
      handleExtractData(request.data, sendResponse);
      break;

    case 'exportToExcel':
      handleExportToExcel(request.data, request.config, sendResponse);
      break;

    case 'extractionProgress':
      handleExtractionProgress(request, sendResponse);
      break;

    case 'startMultiPageExtraction':
      startMultiPageExtraction(request.config, sendResponse);
      break;

    case 'cancelMultiPageExtraction':
      multiPageState.isExtracting = false;
      sendResponse({ success: true, message: '多页面提取已取消' });
      break;

    default:
      sendResponse({ success: false, message: '未知操作' });
  }

  return true; // 保持消息通道开放
});

// 处理数据提取请求
function handleExtractData(config, sendResponse) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) {
      sendResponse({
        success: false,
        message: '未找到活动标签页'
      });
      return;
    }

    const tab = tabs[0];

    // 检查是否为Amazon页面
    if (!tab.url.includes('amazon.com')) {
      sendResponse({
        success: false,
        message: '请在Amazon搜索页面使用此功能'
      });
      return;
    }

    // 尝试发送消息到content script
    chrome.tabs.sendMessage(tab.id, {
      action: 'extractProducts',
      config: config
    }, (response) => {
      if (chrome.runtime.lastError) {
        // content script可能未注入，尝试注入
        console.log('Content script未找到，尝试注入:', chrome.runtime.lastError.message);

        // 使用scripting API注入content script
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['selectors.js', 'content.js']
        }, () => {
          if (chrome.runtime.lastError) {
            sendResponse({
              success: false,
              message: '无法注入脚本: ' + chrome.runtime.lastError.message
            });
            return;
          }

          // 等待一下让脚本初始化，然后重试
          setTimeout(() => {
            chrome.tabs.sendMessage(tab.id, {
              action: 'extractProducts',
              config: config
            }, (response) => {
              if (chrome.runtime.lastError) {
                sendResponse({
                  success: false,
                  message: '无法与页面通信: ' + chrome.runtime.lastError.message
                });
              } else {
                sendResponse(response);
              }
            });
          }, 1000);
        });
      } else {
        sendResponse(response);
      }
    });
  });
}

// 处理Excel导出请求
function handleExportToExcel(products, config, sendResponse) {
  // 将Excel生成任务转发到popup
  chrome.runtime.sendMessage({
    action: 'generateExcelInPopup',
    data: products,
    config: config
  }, (response) => {
    if (chrome.runtime.lastError) {
      sendResponse({
        success: false,
        message: '无法与popup通信: ' + chrome.runtime.lastError.message
      });
    } else {
      sendResponse(response);
    }
  });
}

// 处理提取进度更新
function handleExtractionProgress(request, sendResponse) {
  // 向popup发送进度更新
  chrome.runtime.sendMessage({
    action: 'updateProgress',
    currentPage: request.currentPage,
    totalPages: request.totalPages,
    status: request.status
  });
  sendResponse({ success: true });
}

// 多页面提取状态管理
const multiPageState = {
  isExtracting: false,
  currentPage: 1,
  totalPages: 1,
  maxPages: 5,
  allProducts: [],
  config: null,
  tabId: null
};

// 开始多页面提取
async function startMultiPageExtraction(config, sendResponse) {
  try {
    multiPageState.isExtracting = true;
    multiPageState.currentPage = 1;
    multiPageState.allProducts = [];
    multiPageState.config = config;
    multiPageState.maxPages = config.maxPages || 5;

    // 获取当前活动标签页
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]) {
      throw new Error('未找到活动标签页');
    }
    multiPageState.tabId = tabs[0].id;

    // 开始第一页提取
    await extractCurrentPage();

    sendResponse({
      success: true,
      message: '多页面提取已开始',
      currentPage: multiPageState.currentPage,
      totalPages: multiPageState.totalPages
    });

  } catch (error) {
    multiPageState.isExtracting = false;
    sendResponse({
      success: false,
      message: `多页面提取失败: ${error.message}`
    });
  }
}

// 提取当前页面数据
async function extractCurrentPage() {
  if (!multiPageState.isExtracting) return;

  try {
    // 发送提取消息到content script
    const response = await chrome.tabs.sendMessage(multiPageState.tabId, {
      action: 'extractProducts',
      config: multiPageState.config
    });

    if (response.success) {
      // 添加到总数据
      multiPageState.allProducts.push(...response.data.products);

      // 发送进度更新
      chrome.runtime.sendMessage({
        action: 'updateProgress',
        currentPage: multiPageState.currentPage,
        totalPages: response.data.totalPages || '未知',
        status: `已提取第${multiPageState.currentPage}页数据，共${response.data.products.length}个商品`
      });

      // 检查是否需要继续下一页
      const paginationInfo = await getPaginationInfo();
      multiPageState.totalPages = Math.min(paginationInfo.totalPages, multiPageState.maxPages);

      if (multiPageState.currentPage < multiPageState.totalPages && paginationInfo.hasNext) {
        multiPageState.currentPage++;

        // 添加延迟避免被检测
        await delay(2000 + Math.random() * 2000); // 2-4秒随机延迟

        // 导航到下一页
        await navigateToNextPage();

        // 等待页面加载并继续提取
        setTimeout(() => extractCurrentPage(), 3000);
      } else {
        // 提取完成，生成Excel
        completeMultiPageExtraction();
      }
    } else {
      throw new Error(response.message);
    }
  } catch (error) {
    multiPageState.isExtracting = false;
    chrome.runtime.sendMessage({
      action: 'extractionError',
      message: `第${multiPageState.currentPage}页提取失败: ${error.message}`
    });
  }
}

// 完成多页面提取
async function completeMultiPageExtraction() {
  if (!multiPageState.isExtracting) return;

  try {
    await generateExcelAndDownload(multiPageState.allProducts, multiPageState.config);

    chrome.runtime.sendMessage({
      action: 'extractionComplete',
      message: `多页面提取完成，共${multiPageState.allProducts.length}个商品`,
      totalProducts: multiPageState.allProducts.length
    });
  } catch (error) {
    chrome.runtime.sendMessage({
      action: 'extractionError',
      message: `完成多页面提取失败: ${error.message}`
    });
  } finally {
    multiPageState.isExtracting = false;
  }
}

// 获取分页信息
async function getPaginationInfo() {
  const response = await chrome.tabs.sendMessage(multiPageState.tabId, {
    action: 'getPagination'
  });
  return response.pagination || { currentPage: 1, totalPages: 1, hasNext: false };
}

// 导航到下一页
async function navigateToNextPage() {
  const response = await chrome.tabs.sendMessage(multiPageState.tabId, {
    action: 'navigateToNextPage'
  });
  return response;
}

// 延迟函数
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// 生成Excel并下载（后台执行，避免popup关闭导致失败）
async function generateExcelAndDownload(products, config) {
  if (!products || products.length === 0) {
    throw new Error('没有找到商品数据');
  }
  const exceljs = self.ExcelJS || ExcelJS;
  if (!exceljs) {
    throw new Error('ExcelJS库未加载');
  }

  const workbook = new exceljs.Workbook();
  const worksheet = workbook.addWorksheet('Amazon搜索结果');

  const { headers, fieldOrder } = getHeadersAndFields(config);
  worksheet.columns = headers.map((header, index) => ({
    header,
    key: fieldOrder[index],
    width: fieldOrder[index] === 'imageUrl' ? 32 : 20
  }));

  const imageColumnIndex = fieldOrder.indexOf('imageUrl') + 1;

  for (const product of products) {
    if (!config.includeSponsored && product.isSponsored) {
      continue;
    }

    const rowValues = buildRowValues(product, fieldOrder);
    const row = worksheet.addRow(rowValues);

    if (imageColumnIndex > 0 && product.imageUrl) {
      await addImageToWorksheet(workbook, worksheet, product.imageUrl, row.number, imageColumnIndex);
    }
  }

  const excelBuffer = await workbook.xlsx.writeBuffer();
  const excelBase64 = arrayBufferToBase64(excelBuffer);
  const fileName = `amazon_export_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.xlsx`;
  await downloadExcelBase64(excelBase64, fileName);
}

function getHeadersAndFields(config) {
  const headers = [];
  const fieldOrder = [];

  if (config.fields.includes('asin')) {
    headers.push('ASIN');
    fieldOrder.push('asin');
  }
  if (config.fields.includes('title')) {
    headers.push('商品标题');
    fieldOrder.push('title');
  }
  if (config.fields.includes('price')) {
    headers.push('价格');
    fieldOrder.push('price');
  }
  if (config.fields.includes('imageUrl')) {
    headers.push('图片链接');
    fieldOrder.push('imageUrl');
  }
  if (config.fields.includes('rating')) {
    headers.push('评分');
    fieldOrder.push('rating');
  }
  if (config.fields.includes('reviewCount')) {
    headers.push('评论数');
    fieldOrder.push('reviewCount');
  }
  if (config.fields.includes('isSponsored')) {
    headers.push('是否广告');
    fieldOrder.push('isSponsored');
  }
  if (config.fields.includes('position')) {
    headers.push('位置');
    fieldOrder.push('position');
  }

  return { headers, fieldOrder };
}

function buildRowValues(product, fieldOrder) {
  return fieldOrder.map((field) => {
    switch (field) {
      case 'asin':
        return product.asin || '';
      case 'title':
        return cleanExcelText(product.title) || '';
      case 'price':
        return formatExcelPrice(product.price) || '';
      case 'imageUrl':
        return '';
      case 'rating':
        return formatExcelRating(product.rating) || '';
      case 'reviewCount':
        return formatExcelReviewCount(product.reviewCount) || '';
      case 'isSponsored':
        return product.isSponsored ? '是' : '否';
      case 'position':
        return product.position || '';
      default:
        return '';
    }
  });
}

async function addImageToWorksheet(workbook, worksheet, imageUrl, rowIndex, columnIndex) {
  const imageDataUrl = await fetchImageAsDataUrl(imageUrl);
  if (!imageDataUrl) return;

  const extension = imageDataUrl.startsWith('data:image/png') ? 'png' : 'jpeg';
  const imageId = workbook.addImage({
    base64: imageDataUrl,
    extension
  });

  worksheet.addImage(imageId, {
    tl: { col: columnIndex - 1, row: rowIndex - 1 },
    ext: { width: 80, height: 80 }
  });

  worksheet.getRow(rowIndex).height = 60;
}

async function fetchImageAsDataUrl(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) return '';
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const buffer = await response.arrayBuffer();
    const base64 = arrayBufferToBase64(buffer);
    return `data:${contentType};base64,${base64}`;
  } catch (error) {
    return '';
  }
}

function cleanExcelText(text) {
  if (!text) return '';
  return text.replace(/\s+/g, ' ').trim();
}

function formatExcelPrice(price) {
  if (!price) return '';
  const cleanPrice = price.replace(/[^\d.,]/g, '');
  const numPrice = parseFloat(cleanPrice.replace(/,/g, ''));
  return Number.isNaN(numPrice) ? cleanPrice : numPrice;
}

function formatExcelRating(rating) {
  if (!rating) return '';
  const match = rating.match(/(\d+\.?\d*)/);
  return match ? match[1] : rating;
}

function formatExcelReviewCount(count) {
  if (!count) return '';
  return count.replace(/[^\d]/g, '');
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

function downloadExcelBase64(excelBase64, fileName) {
  return new Promise((resolve, reject) => {
    const url = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${excelBase64}`;

    chrome.downloads.download({ url, filename: fileName, saveAs: false }, (downloadId) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!downloadId) {
        reject(new Error('下载失败'));
        return;
      }
      resolve(downloadId);
    });
  });
}
