# 数据模型: Amazon 商品数据

## 商品数据实体 (Product)

```javascript
Product {
  asin: string          // Amazon Standard Identification Number (唯一标识)
  title: string         // 商品标题
  price: string         // 当前价格 (含货币符号)
  imageUrl: string      // 商品图片链接
  rating: string        // 评分 (如: "4.5 out of 5")
  reviewCount: string   // 评论数量
  isSponsored: boolean  // 是否为广告商品
  position: number      // 在搜索结果中的位置
}
```

## 搜索结果集合 (SearchResult)

```javascript
SearchResult {
  url: string           // 当前页面URL
  keyword: string       // 搜索关键词
  currentPage: number   // 当前页码
  totalPages: number    // 总页数
  products: Product[]   // 商品列表
  timestamp: Date       // 提取时间戳
}
```

## 导出配置 (ExportConfig)

```javascript
ExportConfig {
  fields: string[]      // 要导出的字段列表
  includeSponsored: boolean  // 是否包含广告商品
  maxPages: number      // 最大提取页数
  format: 'xlsx'        // 导出格式 (固定为xlsx)
}
```

## 数据验证规则

### Product 验证
- `asin`: 必填，10位字母数字组合
- `title`: 必填，非空字符串
- `price`: 可选，包含货币符号的价格字符串
- `imageUrl`: 必填，有效URL格式
- `rating`: 可选，格式如 "4.5 out of 5"
- `reviewCount`: 可选，数字字符串
- `isSponsored`: 布尔值，默认false
- `position`: 正整数，从1开始

### SearchResult 验证
- `url`: 必填，有效的amazon.com搜索URL
- `keyword`: 必填，从URL解析的搜索词
- `currentPage`: 正整数，>=1
- `totalPages`: 正整数，>=currentPage
- `products`: 数组，可包含0个或多个Product
- `timestamp`: 有效的日期对象

## 状态转换

### 数据提取流程
1. **初始化**: 创建空的SearchResult对象
2. **页面解析**: 遍历DOM元素，提取Product数据
3. **数据验证**: 对每个Product进行验证
4. **完成组装**: 将所有Product添加到SearchResult
5. **准备导出**: 根据ExportConfig筛选字段

### 错误处理
- 单个Product解析失败不影响其他Product
- 页面结构异常时提供错误信息
- 网络异常时允许重试机制