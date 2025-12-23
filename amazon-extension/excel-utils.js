// Excel文件生成工具函数
// 使用ExcelJS库创建和处理Excel文件（支持图片嵌入）

class ExcelGenerator {
  constructor() {
    this.exceljs = null; // 将在需要时动态加载
  }

  // 初始化ExcelJS库
  async init() {
    if (this.exceljs) return this.exceljs;

    return new Promise((resolve, reject) => {
      // 动态加载ExcelJS库
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('lib/exceljs.min.js');
      script.onload = () => {
        this.exceljs = window.ExcelJS;
        resolve(this.exceljs);
      };
      script.onerror = () => reject(new Error('无法加载ExcelJS库'));
      document.head.appendChild(script);
    });
  }

  // 创建Excel工作簿
  async createWorkbook(products, config) {
    await this.init();

    try {
      const workbook = new this.exceljs.Workbook();
      const worksheet = workbook.addWorksheet('Amazon搜索结果');

      const { headers, fieldOrder } = this.getHeadersAndFields(config);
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

        const rowValues = this.buildRowValues(product, fieldOrder);
        const row = worksheet.addRow(rowValues);

        if (imageColumnIndex > 0 && product.imageUrl) {
          await this.addImageToWorksheet(workbook, worksheet, product.imageUrl, row.number, imageColumnIndex);
        }
      }

      const excelBuffer = await workbook.xlsx.writeBuffer();
      return excelBuffer;
    } catch (error) {
      throw new Error(`Excel生成失败: ${error.message}`);
    }
  }

  getHeadersAndFields(config) {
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

  buildRowValues(product, fieldOrder) {
    return fieldOrder.map((field) => {
      switch (field) {
        case 'asin':
          return product.asin || '';
        case 'title':
          return this.cleanText(product.title) || '';
        case 'price':
          return this.formatPrice(product.price) || '';
        case 'imageUrl':
          return '';
        case 'rating':
          return this.formatRating(product.rating) || '';
        case 'reviewCount':
          return this.formatReviewCount(product.reviewCount) || '';
        case 'isSponsored':
          return product.isSponsored ? '是' : '否';
        case 'position':
          return product.position || '';
        default:
          return '';
      }
    });
  }

  async addImageToWorksheet(workbook, worksheet, imageUrl, rowIndex, columnIndex) {
    const imageDataUrl = await this.fetchImageAsDataUrl(imageUrl);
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

  async fetchImageAsDataUrl(url) {
    try {
      const response = await fetch(url);
      if (!response.ok) return '';
      const blob = await response.blob();
      return await this.blobToDataUrl(blob);
    } catch (error) {
      return '';
    }
  }

  blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('图片读取失败'));
      reader.readAsDataURL(blob);
    });
  }

  // 清理文本（移除多余空白和特殊字符）
  cleanText(text) {
    if (!text) return '';
    return text.replace(/\s+/g, ' ').trim();
  }

  // 格式化价格
  formatPrice(price) {
    if (!price) return '';

    // 移除货币符号，保留数字和小数点
    let cleanPrice = price.replace(/[^\d.,]/g, '');

    // 转换为数字格式���方便Excel计算
    const numPrice = parseFloat(cleanPrice.replace(/,/g, ''));

    return isNaN(numPrice) ? cleanPrice : numPrice;
  }

  // 格式化评分
  formatRating(rating) {
    if (!rating) return '';
    // 提取数字部分
    const match = rating.match(/(\d+\.?\d*)/);
    return match ? match[1] : rating;
  }

  // 格式化评论数
  formatReviewCount(count) {
    if (!count) return '';
    // 移除逗号和其他字符，保留数字
    return count.replace(/[^\d]/g, '');
  }

  // 下载Excel文件
  downloadExcel(excelBuffer, fileName) {
    const blob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    // 创建下载链接
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';

    // 触发下载
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // 清理
    URL.revokeObjectURL(url);
  }
}

// 全局Excel生成器实例
window.excelGenerator = new ExcelGenerator();
