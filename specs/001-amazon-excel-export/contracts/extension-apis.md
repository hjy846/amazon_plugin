# Chrome Extension API 合约

## Content Script 接口

### 数据提取接口
```javascript
// 提取当前页面商品数据
AmazonExtractor.extractCurrentPage(): Promise<SearchResult>

// 提取指定页数的数据
AmazonExtractor.extractMultiplePages(maxPages: number): Promise<SearchResult[]>

// 检查当前是否为Amazon搜索页面
AmazonExtractor.isAmazonSearchPage(): boolean
```

### CSS选择器配置
```javascript
const SELECTORS = {
  // 商品容器
  productContainer: '[data-component-type="s-search-result"]',

  // 商品字段选择器
  asin: '[data-asin]',
  title: 'h2 a span',
  price: '.a-price .a-offscreen',
  image: '.s-image',
  rating: 'i.a-icon-alt',
  reviewCount: '[href*="#customerReviews"] span',
  sponsoredBadge: '.puis-sponsored-label-text'
}
```

## Background Script 接口

### 消息处理
```javascript
// 处理来自content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch(request.action) {
    case 'extractData':
      // 处理数据提取请求
      break
    case 'exportToExcel':
      // 处理Excel导出请求
      break
  }
})
```

## Popup UI 接口

### 用户操作事件
```javascript
// 用户点击导出按钮
document.getElementById('exportBtn').addEventListener('click', () => {
  // 触发数据提取和导出
})

// 显示进度
function showProgress(current: number, total: number): void

// 显示错误
function showError(message: string): void

// 显示完成
function showSuccess(data: SearchResult): void
```

## 数据传递格式

### Content Script → Background Script
```javascript
{
  action: 'exportToExcel',
  data: SearchResult,
  config: ExportConfig
}
```

### Background Script → Content Script
```javascript
{
  action: 'extractionProgress',
  currentPage: number,
  totalPages: number,
  status: 'progress' | 'completed' | 'error'
}
```

### 错误响应格式
```javascript
{
  action: 'error',
  message: string,
  code: 'PAGE_NOT_FOUND' | 'EXTRACTION_FAILED' | 'EXPORT_FAILED'
}
```

## 权限需求

### manifest.json 权限
```json
{
  "permissions": [
    "activeTab",        // 访问当前活动标签页
    "scripting",        // 执行content script
    "downloads"         // 下载生成的Excel文件
  ],
  "host_permissions": [
    "https://www.amazon.com/*"  // 仅限Amazon美国站点
  ]
}
```