// Amazon产品页面DOM选择器配置
// 用于从Amazon搜索结果页面提取商品数据

const AMAZON_SELECTORS = {
  // 主要容器选择器 - 多个可能的容器
  productContainer: [
    '[data-component-type="s-search-result"]',
    '.s-result-item',
    '[data-asin]',
    '.sg-col-inner',
    '.s-main-slot .s-result-item'
  ],

  // 产品元素选择器
  product: {
    asin: '[data-asin]',
    title: [
      'h2 a span',
      'h2 .a-size-medium',
      '[data-cy="title-recipe-title"] a',
      '.s-size-mini .a-link-normal',
      'a h2 span',
      '.s-title-instructions-style span'
    ],
    titleLink: [
      'h2 a',
      '[data-cy="title-recipe-title"] a',
      '.s-size-mini .a-link-normal',
      'a[title]'
    ],
    price: [
      '.a-price .a-offscreen',
      '.a-price .a-price-range',
      '.s-price-instructions-style .a-offscreen',
      '.a-price-whole'
    ],
    priceWhole: '.a-price-whole',
    priceFraction: '.a-price-fraction',
    image: [
      '.s-image',
      '.s-image-square img',
      'img[data-image-index]'
    ],
    imageContainer: '.s-image-container img',
    rating: [
      'i.a-icon-alt',
      '.a-icon-alt',
      '[data-cy="reviews-block"] .a-icon-alt',
      '.a-size-base .a-color-base'
    ],
    reviewCount: [
      '[href*="#customerReviews"] span',
      '.a-size-base .a-color-secondary',
      '[data-cy="reviews-block"] .a-size-base',
      '.s-link-style .a-size-base'
    ],
    sponsoredBadge: [
      '.puis-sponsored-label-text',
      '.s-sponsored-label-text',
      '.puis-sponsored-label-info'
    ],
    sponsoredLabel: '.puis-label-popover',
    primeBadge: '.a-icon-prime'
  },

  // 页面元素选择器
  page: {
    searchKeyword: 'input[name="field-keywords"]',
    currentPage: '.s-pagination-selected',
    nextPage: '.s-pagination-next',
    totalResults: '[data-component-type="s-search-result"]',
    searchResults: '[data-component-type="s-search-result"]'
  },

  // 验证选择器
  validation: {
    isSearchPage: '[data-component-type="s-search-result"]',
    hasProducts: '.s-result-item',
    hasPagination: '.s-pagination-container'
  }
};

// 数据提取配置
const EXTRACTION_CONFIG = {
  // 等待时间 (毫秒)
  waitTime: 1000,

  // 最大重试次数
  maxRetries: 3,

  // 数据字段映射
  fieldMapping: {
    asin: 'asin',
    title: 'title',
    price: 'price',
    imageUrl: 'imageUrl',
    rating: 'rating',
    reviewCount: 'reviewCount',
    isSponsored: 'isSponsored',
    position: 'position'
  },

  // 默认导出字段
  defaultFields: [
    'asin',
    'title',
    'price',
    'imageUrl',
    'rating',
    'reviewCount',
    'isSponsored',
    'position'
  ]
};