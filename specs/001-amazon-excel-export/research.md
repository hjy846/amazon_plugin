# Phase 0 Research: Amazon Search Results Excel Export

## 研究决策

### Chrome Extension 架构选择

**决策**: 使用Chrome Extension Manifest V3 + Content Script + Background Script
**理由**:
- Manifest V3是当前Google推荐的标准
- Content Script可以直接访问页面DOM进行数据提取
- Background Script处理跨页面通信和文件下载
- 符合简约原则，无需额外框架

### Excel文件生成

**决策**: 使用SheetJS (xlsx.js)库
**理由**:
- 轻量级且功能完整
- 支持纯浏览器端Excel生成
- 无需服务器端处理
- 社区广泛使用，稳定性好

**考虑的其他选择**:
- 原生JavaScript CSV (仅支持CSV格式)
- 其他Excel库 (功能过多，违背简约原则)

### 数据提取策略

**决策**: 直接DOM解析 + CSS选择器
**理由**:
- Amazon页面结构相对稳定
- 无需复杂的外部API调用
- 直接、可靠、性能好
- 避免网络请求延迟

### 反爬虫应对

**策略**:
- 添加合理的延迟(每页1-2秒)
- 使用浏览器原生用户代理
- 避免过快的连续请求
- 在遇到验证时暂停等待用户操作

### 测试策略

**手动测试为主**:
- Chrome开发者工具调试
- 不同Amazon搜索页面测试
- 不同商品类别测试
- 边界情况测试

## 技术约束确认

1. **无后端依赖**: 完全前端实现
2. **最小依赖**: 仅xlsx.js外部库
3. **原生优先**: 最大化使用Chrome Extension API
4. **文件大小控制**: 整个扩展<5MB