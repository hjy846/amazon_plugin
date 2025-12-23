# Amazon Excel Export 插件快速开始

## 安装说明

### 开发者安装 (Chrome开发者模式)
1. 打开Chrome浏览器
2. 访问 `chrome://extensions/`
3. 开启"开发者模式"
4. 点击"加载已解压的扩展程序"
5. 选择 `amazon-extension` 文件夹

## 使用方法

### 基本使用
1. 访问Amazon搜索结果页面 (如: https://www.amazon.com/s?k=usb+c+cable)
2. 点击Chrome工具栏中的插件图标
3. 在弹出的窗口中点击"导出数据"
4. 等待数据提取完成
5. 自动下载Excel文件到本地

### 多页面导出
1. 在Amazon搜索页面打开插件
2. 选择"导出多页数据"
3. 设置要提取的页数 (1-100页)
4. 点击开始导出
5. 系统会自动翻页提取数据
6. 完成后下载合并的Excel文件

### 自定义导出字段
1. 点击插件设置
2. 勾选需要导出的字段：
   - ASIN (必需)
   - 商品标题
   - 价格
   - 图片链接
   - 评分
   - 评论数量
   - 是否为广告商品
3. 保存设置

## 支持的Amazon页面

- 搜索结果页面: `https://www.amazon.com/s?k=*`
- 分类浏览页面: `https://www.amazon.com/s?*`
- 品牌页面: `https://www.amazon.com/s?k=brand:*`

## 输出格式

### Excel文件结构
- 文件名: `amazon_export_YYYYMMDD_HHMMSS.xlsx`
- 工作表名: "Amazon搜索结果"
- 列头: 根据用户选择的字段显示

### 字段说明
| 字段名 | 说明 | 格式 |
|--------|------|------|
| ASIN | Amazon商品ID | B0XXXXX123 |
| 标题 | 商品名称 | 字符串 |
| 价格 | 当前售价 | $19.99 |
| 图片链接 | 商品图片URL | 完整URL |
| 评分 | 用户评分 | 4.5 out of 5 |
| 评论数 | 评论数量 | 1,234 |
| 是否广告 | 是否为付费广告 | true/false |
| 页面位置 | 搜索结果位置 | 1, 2, 3... |

## 常见问题

### Q: 插件无法工作？
A: 确保在amazon.com的搜索结果页面使用插件，不是其他页面。

### Q: 数据提取不完整？
A: Amazon可能更新了页面结构，请检查是否有错误提示，或等待插件更新。

### Q: 遇到验证页面？
A: Amazon会检测异常行为，遇到验证时请手动完成验证，然后重试。

### Q: Excel文件打不开？
A: 确保使用较新版本的Excel或兼容软件打开.xlsx文件。

## 开发调试

### 查看日志
1. 右键点击插件图标 → "检查弹出内容"
2. 在开发者工具中查看Console日志
3. Background script日志: `chrome://extensions/` → 插件详情 → "背景页"

### 测试页面
- ���础搜索: https://www.amazon.com/s?k=usb+c+cable
- 复杂商品: https://www.amazon.com/s?k=laptop
- 广告页面: 包含Sponsored商品的结果页面