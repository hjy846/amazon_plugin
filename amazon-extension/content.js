// Content Script - Amazon商品数据提取
// 在Amazon搜索结果页面运行，负责DOM操作和数据提取

// 选择器配置已在selectors.js中定义，直接使用

// 全局变量
let isExtracting = false;
let extractionData = {
  products: [],
  currentPage: 1,
  totalPages: 1,
  keyword: ''
};

// 监听来自background script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received message:', request.action);

  switch (request.action) {
    case 'extractProducts':
      extractProducts(request.config)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({
          success: false,
          message: `数据提取失败: ${error.message}`
        }));
      return true; // 保持消息通道开放

    case 'navigateToPage':
      navigateToPage(request.pageNumber)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({
          success: false,
          message: `页面导航失败: ${error.message}`
        }));
      return true;

    case 'getPagination':
      const pagination = detectPagination();
      sendResponse({ success: true, pagination: pagination });
      break;

    case 'navigateToNextPage':
      navigateToNextPage()
        .then(result => sendResponse(result))
        .catch(error => sendResponse({
          success: false,
          message: `导航下一页失败: ${error.message}`
        }));
      return true;

    case 'cancelExtraction':
      isExtracting = false;
      sendResponse({ success: true });
      break;

    default:
      sendResponse({ success: false, message: '未知操作' });
  }
});

// 提取当前页面的商品数据
async function extractProducts(config) {
  try {
    isExtracting = true;
    updateProgress('正在分析页面...');

    // 验证当前页面
    if (!isAmazonSearchPage()) {
      throw new Error('当前页面不是Amazon搜索页面');
    }

    // 等待页面加载完成
    await waitForPageLoad();

    // 提取页面信息
    const pageInfo = extractPageInfo();
    extractionData.keyword = pageInfo.keyword;
    extractionData.currentPage = pageInfo.currentPage;
    extractionData.totalPages = pageInfo.totalPages;

    updateProgress('正在提取商品数据...');

    // 提取商品数据
    const products = extractProductData(config);
    extractionData.products = products;

    updateProgress('数据提取完成');

    isExtracting = false;
    return {
      success: true,
      data: {
        url: window.location.href,
        keyword: extractionData.keyword,
        currentPage: extractionData.currentPage,
        totalPages: extractionData.totalPages,
        products: products,
        timestamp: new Date().toISOString()
      },
      message: `成功提取${products.length}个商品数据`
    };

  } catch (error) {
    isExtracting = false;
    console.error('Extraction error:', error);
    throw error;
  }
}

// 检查是否为Amazon搜索页面
function isAmazonSearchPage() {
  return window.location.hostname === 'www.amazon.com' &&
         (window.location.pathname === '/s' || window.location.pathname.startsWith('/s/'));
}

// 等待页面加载完成
async function waitForPageLoad() {
  // 等待商品容器出现
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    const containers = document.querySelectorAll(AMAZON_SELECTORS.productContainer);
    if (containers.length > 0) {
      return;
    }

    attempts++;
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  throw new Error('页面加载超时，未找到商品数据');
}

// 提取页面信息
function extractPageInfo() {
  // 从URL获取搜索关键词
  const urlParams = new URLSearchParams(window.location.search);
  const keyword = urlParams.get('k') || '';

  // 获取当前页码
  let currentPage = 1;
  const currentPageElement = document.querySelector(AMAZON_SELECTORS.page.currentPage);
  if (currentPageElement) {
    currentPage = parseInt(currentPageElement.textContent) || 1;
  }

  // 获取总页数（估算）
  const totalContainers = document.querySelectorAll(AMAZON_SELECTORS.productContainer).length;
  const estimatedTotalPages = Math.ceil(totalContainers / 24); // Amazon通常每页显示24个商品

  return {
    keyword,
    currentPage,
    totalPages: estimatedTotalPages
  };
}

// 提取商品数据
function extractProductData(config) {
  const products = [];
  let containers = [];

  // 尝试多个容器选择器
  const containerSelectors = AMAZON_SELECTORS.productContainer;
  for (const selector of containerSelectors) {
    try {
      const found = document.querySelectorAll(selector);
      if (found.length > 0) {
        containers = normalizeProductContainers(Array.from(found));
        console.log(`使用选择器 "${selector}" 找到${containers.length}个商品容器`);
        break;
      }
    } catch (e) {
      // 忽略无效选择器
    }
  }

  // 如果还是没找到，尝试更广泛的搜索
  if (containers.length === 0) {
    // 查找所有有data-asin属性的元素
    const asinElements = document.querySelectorAll('[data-asin]');
    containers = normalizeProductContainers(Array.from(asinElements));
    console.log(`通过data-asin属性找到${containers.length}个商品容器`);
  }

  containers.forEach((container, index) => {
    if (!isExtracting) return; // 检查是否被取消

    try {
      const product = extractSingleProduct(container, index + 1, config);
      if (product.asin) { // 只添加有效商品
        products.push(product);
      }
    } catch (error) {
      console.warn(`提取第${index + 1}个商品时出错:`, error);
    }
  });

  console.log(`成功提取${products.length}个商品数据`);
  return products;
}

// 标准化商品容器并过滤无效节点
function normalizeProductContainers(elements) {
  const containers = new Set();

  elements.forEach((element) => {
    const container = element.closest('[data-cy="asin-faceout-container"]') ||
      element.closest('.s-card-container') ||
      element.closest('[data-component-type="s-search-result"]') ||
      element.closest('.s-result-item') ||
      element;

    const asin = getAsinFromContainer(container, element);

    if (!asin) return;

    const hasTitle = container.querySelector('h2') || container.querySelector('a[href*="/dp/"]');
    const hasImage = container.querySelector('img');
    if (!hasTitle && !hasImage) return;

    containers.add(container);
  });

  return Array.from(containers);
}

// 从容器或相关元素提取ASIN
function getAsinFromContainer(container, element) {
  if (!container) return '';

  const directAsin = container.getAttribute('data-asin') ||
    element?.getAttribute?.('data-asin') ||
    container.querySelector?.('[data-asin]')?.getAttribute('data-asin');

  if (directAsin) return directAsin;

  const analyticsAsin = container.getAttribute('data-csa-c-asin') ||
    element?.getAttribute?.('data-csa-c-asin');
  if (analyticsAsin) return analyticsAsin;

  const itemId = container.getAttribute('data-csa-c-item-id') ||
    element?.getAttribute?.('data-csa-c-item-id');
  if (itemId) {
    const match = itemId.match(/[A-Z0-9]{10}/);
    if (match) return match[0];
  }

  return '';
}

// 提取单个商品数据
function extractSingleProduct(container, position, config) {
  const product = { position };

  // ASIN (商品唯一标识)
  product.asin = getAsinFromContainer(container);

  // 商品标题 - 尝试多个选择器
  product.title = extractTextFromSelectors(container, AMAZON_SELECTORS.product.title);

  // 如果没有标题，尝试从链接获取
  if (!product.title) {
    const titleLinkSelectors = AMAZON_SELECTORS.product.titleLink;
    for (const selector of titleLinkSelectors) {
      const element = container.querySelector(selector);
      if (element) {
        product.title = cleanText(element.textContent) || element.getAttribute('title') || '';
        if (product.title) break;
      }
    }
  }

  // 如果还是没有标题，尝试更广泛的搜索
  if (!product.title) {
    // 在容器中查找任何包含文本的链接
    const links = container.querySelectorAll('a[href*="/dp/"]');
    for (const link of links) {
      const text = cleanText(link.textContent);
      if (text && text.length > 5) { // 至少5个字符
        product.title = text;
        break;
      }
    }
  }

  // 价格 - 尝试多个选择器
  product.price = extractTextFromSelectors(container, AMAZON_SELECTORS.product.price);

  // 如果没有价格，尝试组合价格
  if (!product.price) {
    const priceWhole = container.querySelector(AMAZON_SELECTORS.product.priceWhole);
    const priceFraction = container.querySelector(AMAZON_SELECTORS.product.priceFraction);
    if (priceWhole && priceFraction) {
      product.price = `$${priceWhole.textContent}.${priceFraction.textContent}`;
    } else if (priceWhole) {
      product.price = `$${priceWhole.textContent}`;
    }
  }

  // 图片链接 - 尝试多个选择器
  product.imageUrl = extractImageFromSelectors(container, AMAZON_SELECTORS.product.image);
  if (!product.imageUrl) {
    // 兜底：尝试抓取容器内任意图片元素
    const fallbackImage = container.querySelector('img');
    if (fallbackImage) {
      product.imageUrl = extractImageFromElement(fallbackImage);
    }
  }

  // 评分 - 尝试多个选择器
  product.rating = extractRatingFromSelectors(container, AMAZON_SELECTORS.product.rating);

  // 评论数 - 尝试多个选择器
  product.reviewCount = extractReviewCountFromSelectors(container, AMAZON_SELECTORS.product.reviewCount);

  // 是否为广告商品 - 尝试多个选择器
  product.isSponsored = false;
  const sponsoredSelectors = AMAZON_SELECTORS.product.sponsoredBadge;
  for (const selector of sponsoredSelectors) {
    const element = container.querySelector(selector);
    if (element) {
      product.isSponsored = true;
      break;
    }
  }

  // 调试信息（完整字段）
  if (product.asin) {
    console.log(`商品 ${product.asin} - 标题: "${product.title}"`);
  }
  console.log('商品提取详情:', {
    asin: product.asin,
    title: product.title,
    price: product.price,
    imageUrl: product.imageUrl,
    rating: product.rating,
    reviewCount: product.reviewCount,
    isSponsored: product.isSponsored,
    position: product.position
  });

  return product;
}

// 从多个选择器中提取文本
function extractTextFromSelectors(container, selectors) {
  for (const selector of selectors) {
    try {
      const element = container.querySelector(selector);
      if (element) {
        const text = cleanText(element.textContent);
        if (text && text.length > 0) {
          return text;
        }
      }
    } catch (e) {
      // 忽略无效选择器
    }
  }
  return '';
}

// 从多个选择器中提取图片
function extractImageFromSelectors(container, selectors) {
  for (const selector of selectors) {
    try {
      const element = container.querySelector(selector);
      if (element) {
        const src = extractImageFromElement(element);
        if (src) return src;
      }
    } catch (e) {
      // 忽略无效选择器
    }
  }
  return '';
}

// 从图片元素提取可用的图片URL
function extractImageFromElement(element) {
  if (!element) return '';

  const src = element.src || element.getAttribute('data-src') || element.getAttribute('src');
  if (src) return src;

  const srcset = element.getAttribute('data-srcset') || element.getAttribute('srcset');
  if (srcset) {
    const first = srcset.split(',')[0];
    if (first) {
      const url = first.trim().split(' ')[0];
      if (url) return url;
    }
  }

  const dynamicImage = element.getAttribute('data-a-dynamic-image');
  if (dynamicImage) {
    try {
      const parsed = JSON.parse(dynamicImage);
      const urls = Object.keys(parsed);
      if (urls.length > 0) return urls[0];
    } catch (error) {
      // 忽略解析失败
    }
  }

  return '';
}

// 从多个选择器中提取评分
function extractRatingFromSelectors(container, selectors) {
  for (const selector of selectors) {
    try {
      const element = container.querySelector(selector);
      if (element) {
        const text = cleanText(element.textContent);
        // 检查是否包含评分信息 (如 "4.5 out of 5")
        if (text && (text.includes('out of') || /\d+\.\d+/.test(text))) {
          return text;
        }
      }
    } catch (e) {
      // 忽略无效选择器
    }
  }
  return '';
}

// 从多个选择器中提取评论数
function extractReviewCountFromSelectors(container, selectors) {
  for (const selector of selectors) {
    try {
      const element = container.querySelector(selector);
      if (element) {
        const text = cleanText(element.textContent);
        // 检查是否包含数字 (可能是评论数)
        if (text && /\d+/.test(text)) {
          return text;
        }
      }
    } catch (e) {
      // 忽略无效选择器
    }
  }
  return '';
}

// 清理文本
function cleanText(text) {
  if (!text) return '';
  return text.replace(/\s+/g, ' ').trim();
}

// 更新进度（发送到background script）
function updateProgress(message) {
  chrome.runtime.sendMessage({
    action: 'extractionProgress',
    status: 'progress',
    message: message
  });
}

// 导航到指定页面
async function navigateToPage(pageNumber) {
  try {
    // 构建新页面URL
    const url = new URL(window.location.href);
    url.searchParams.set('page', pageNumber);

    // 导航到新页面
    window.location.href = url.toString();

    return { success: true, message: '导航中...' };
  } catch (error) {
    throw new Error(`导航失败: ${error.message}`);
  }
}

// 导航到下一页
async function navigateToNextPage() {
  try {
    // 查找下一页链接
    const nextLink = document.querySelector('.s-pagination-next:not(.a-disabled), .a-pagination-next:not(.a-disabled)');

    if (nextLink && nextLink.href) {
      // 检查是否有验证码或机器人检测
      const captchaPresent = document.querySelector('.a-box-group .a-box') &&
                            document.querySelector('.a-box-group .a-box').textContent.includes('robot') ||
                            document.querySelector('img[src*="captcha"]') ||
                            document.querySelector('[alt*="captcha"]');

      if (captchaPresent) {
        throw new Error('检测到验证码，请手动完成验证后重试');
      }

      // 点击下一页链接
      window.location.href = nextLink.href;
      return { success: true, message: '导航到下一页...' };
    } else {
      throw new Error('没有找到下一页链接或已到达最后一页');
    }
  } catch (error) {
    throw new Error(`导航下一页失败: ${error.message}`);
  }
}

// 检测页面分页信息
function detectPagination() {
  const pagination = {
    currentPage: 1,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
    nextPageUrl: null,
    previousPageUrl: null
  };

  try {
    // 检测当前页码
    const currentPageElement = document.querySelector('.s-pagination-selected, .a-pagination-selected');
    if (currentPageElement) {
      pagination.currentPage = parseInt(currentPageElement.textContent) || 1;
    }

    // 检测下一页
    const nextLink = document.querySelector('.s-pagination-next, .a-pagination-next');
    if (nextLink && !nextLink.classList.contains('a-disabled')) {
      pagination.hasNext = true;
      pagination.nextPageUrl = nextLink.href;
    }

    // 检测上一页
    const prevLink = document.querySelector('.s-pagination-previous, .a-pagination-previous');
    if (prevLink && !prevLink.classList.contains('a-disabled')) {
      pagination.hasPrevious = true;
      pagination.previousPageUrl = prevLink.href;
    }

    // 尝试从分页导航中获取总页数
    const pageLinks = document.querySelectorAll('.s-pagination-item, .a-pagination');
    let maxPage = 0;
    pageLinks.forEach(link => {
      const pageNum = parseInt(link.textContent);
      if (pageNum && pageNum > maxPage) {
        maxPage = pageNum;
      }
    });
    if (maxPage > 0) {
      pagination.totalPages = maxPage;
    }

    // 如果没有找到总页数，根据商品数量估算
    if (pagination.totalPages === 1) {
      const containers = document.querySelectorAll('[data-component-type="s-search-result"], .s-result-item');
      pagination.totalPages = Math.ceil(containers.length / 24); // Amazon通常每页24个商品
    }

    console.log('分页信息:', pagination);
    return pagination;

  } catch (error) {
    console.error('分页检测失败:', error);
    return pagination;
  }
}
