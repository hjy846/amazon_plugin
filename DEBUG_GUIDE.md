# Amazon扩展数据提取调试指南

## 问题诊断

如果数据提取不完整（如标题、评分、评论数缺失），请按以下步骤调试：

## 1. 检查控制台日志

### 查看Content Script日志
1. 在Amazon搜索页面按F12
2. 切换到Console标签
3. 点击扩展并尝试导出
4. 查看以下日志信息：
   - `使用选择器 "xxx" 找到X个商品容器`
   - `商品 B09LCJPZ1P - 标题: "xxx"`
   - `成功提取X个商品数据`

### 查看Popup日志
1. 右键点击扩展图标 → "检查弹出内容"
2. 查看Console标签中的错误信息

## 2. 手动验证选择器

在Amazon页面的Console中运行以下代码来测试选择器：

```javascript
// 测试商品容器
const containers = document.querySelectorAll('[data-component-type="s-search-result"]');
console.log('容器数量:', containers.length);

// 测试标题选择器
if (containers.length > 0) {
  const first = containers[0];
  const title = first.querySelector('h2 a span');
  console.log('标题:', title ? title.textContent : '未找到');

  const rating = first.querySelector('i.a-icon-alt');
  console.log('评分:', rating ? rating.textContent : '未找到');

  const reviews = first.querySelector('[href*="#customerReviews"] span');
  console.log('评论数:', reviews ? reviews.textContent : '未找到');
}
```

## 3. 常见Amazon页面结构变化

### Amazon可能使用的不同选择器：

**标题选择器**:
- `h2 a span`
- `h2 .a-size-medium`
- `[data-cy="title-recipe-title"] a`
- `.s-size-mini .a-link-normal`
- `a h2 span`

**评分选择器**:
- `i.a-icon-alt`
- `.a-icon-alt`
- `[data-cy="reviews-block"] .a-icon-alt`
- `.a-size-base .a-color-base`

**评论数选择器**:
- `[href*="#customerReviews"] span`
- `.a-size-base .a-color-secondary`
- `[data-cy="reviews-block"] .a-size-base`
- `.s-link-style .a-size-base`

## 4. 实时调试扩展

如果需要实时调试和修改：

1. **重新加载扩展**: 在chrome://extensions/点击重新加载
2. **刷新Amazon页面**: 重新加载页面以获得最新的content script
3. **逐步测试**: 每次修改一个选择器后测试

## 5. 临时修复方法

如果某些字段仍然无法提取，可以临时修改popup.js中的默认导出字段：

```javascript
// 在popup.js的getExtractionConfig函数中
return {
  includeSponsored: elements.includeSponsored.checked,
  exportSinglePage: elements.exportSinglePage.checked,
  maxPages: parseInt(elements.maxPages.value) || 5,
  fields: ['asin', 'price', 'position'] // 临时只导出能成功提取的字段
};
```

## 6. 报告问题

如果问题持续存在，请提供以下信息：

1. Amazon页面URL
2. 控制台错误信息
3. 扩展版本
4. Chrome版本
5. 是否使用VPN或其他工具

这将帮助快速定位和修复问题。