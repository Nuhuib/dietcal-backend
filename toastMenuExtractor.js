const https = require('https');
const http = require('http');

class ToastMenuExtractor {
  constructor() {
    this.toastDomains = [
      'order.toasttab.com',
      'www.toasttab.com',
      'toasttakeout.com'
    ];
  }

  /**
   * Check if a URL is a Toast ordering page
   */
  isToastUrl(url) {
    if (!url) return false;
    const lower = url.toLowerCase();
    return this.toastDomains.some(domain => lower.includes(domain));
  }

  /**
   * Extract Toast ordering URL from restaurant website
   */
  async findToastUrl(websiteUrl) {
    if (!websiteUrl) return null;
    
    return new Promise((resolve) => {
      this.fetchPage(websiteUrl, (err, html) => {
        if (err || !html) {
          resolve(null);
          return;
        }
        
        // Look for Toast ordering links in the HTML
        const patterns = [
          /href=["']([^"']*order\.toasttab\.com[^"']*)/gi,
          /href=["']([^"']*toasttakeout\.com[^"']*)/gi,
          /window\.location\s*=\s*["']([^"']*order\.toasttab\.com[^"']*)/gi,
          /data-glf-cuid=["']([^"']*)/gi, // Some Toast widgets use this
          /onclick=["'][^"']*window\.open\(['"](.*?order\.toasttab\.com.*?)['"]/gi
        ];
        
        for (const pattern of patterns) {
          const match = pattern.exec(html);
          if (match && match[1]) {
            let toastUrl = match[1];
            
            // Clean up the URL
            if (!toastUrl.startsWith('http')) {
              toastUrl = 'https://' + toastUrl.replace(/^\/\//, '');
            }
            
            console.log('Found Toast URL:', toastUrl);
            resolve(toastUrl);
            return;
          }
        }
        
        // Check for Toast ordering buttons or widgets
        if (html.includes('toasttab.com') || html.includes('Toast Online Ordering')) {
          console.log('Toast integration detected but no direct URL found');
        }
        
        resolve(null);
      });
    });
  }

  /**
   * Extract menu from Toast ordering page
   */
  async extractMenuFromToast(toastUrl) {
    console.log('Extracting menu from Toast URL:', toastUrl);
    
    return new Promise((resolve) => {
      this.fetchPage(toastUrl, (err, html) => {
        if (err || !html) {
          console.error('Failed to fetch Toast page:', err);
          resolve({ items: [], success: false });
          return;
        }
        
        const menuItems = this.parseToastMenu(html);
        
        resolve({
          items: menuItems,
          success: menuItems.length > 0,
          source: 'toast'
        });
      });
    });
  }

  /**
   * Parse Toast menu HTML
   */
  parseToastMenu(html) {
    const items = [];
    
    // Toast uses React/Next.js, menu data might be in JSON-LD or data attributes
    // Look for structured data first
    const jsonLdMatch = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
    let match;
    
    while ((match = jsonLdMatch.exec(html)) !== null) {
      try {
        const data = JSON.parse(match[1]);
        
        // Check if it's menu data
        if (data['@type'] === 'Menu' || data['@type'] === 'Restaurant') {
          if (data.hasMenuSection) {
            this.extractFromStructuredData(data.hasMenuSection, items);
          }
          if (data.menu) {
            this.extractFromStructuredData(data.menu, items);
          }
        }
      } catch (e) {
        // Invalid JSON, skip
      }
    }
    
    // If no structured data, try to extract from HTML patterns
    if (items.length === 0) {
      items.push(...this.extractFromToastHTML(html));
    }
    
    // Also try to extract from any embedded JSON data
    const dataPatterns = [
      /window\.__INITIAL_STATE__\s*=\s*({.*?});/s,
      /window\.__NEXT_DATA__\s*=\s*({.*?})<\/script>/s,
      /"menu":\s*(\[.*?\])/s,
      /"items":\s*(\[.*?\])/s
    ];
    
    for (const pattern of dataPatterns) {
      const dataMatch = pattern.exec(html);
      if (dataMatch) {
        try {
          const jsonStr = dataMatch[1];
          const data = JSON.parse(jsonStr);
          items.push(...this.extractItemsFromJSON(data));
        } catch (e) {
          // Invalid JSON, continue
        }
      }
    }
    
    return this.deduplicateItems(items);
  }

  /**
   * Extract items from structured data
   */
  extractFromStructuredData(sections, items) {
    if (Array.isArray(sections)) {
      sections.forEach(section => {
        if (section.hasMenuItem) {
          section.hasMenuItem.forEach(item => {
            items.push({
              name: item.name,
              description: item.description || '',
              price: this.extractPrice(item.offers),
              category: section.name || 'Main'
            });
          });
        }
      });
    }
  }

  /**
   * Extract price from offers object
   */
  extractPrice(offers) {
    if (!offers) return 0;
    
    if (typeof offers === 'object') {
      if (offers.price) return parseFloat(offers.price);
      if (offers.lowPrice) return parseFloat(offers.lowPrice);
      if (offers.highPrice) return parseFloat(offers.highPrice);
    }
    
    if (Array.isArray(offers) && offers.length > 0) {
      return this.extractPrice(offers[0]);
    }
    
    return 0;
  }

  /**
   * Extract items from Toast HTML patterns
   */
  extractFromToastHTML(html) {
    const items = [];
    
    // Common Toast HTML patterns for menu items
    const patterns = [
      // Pattern: <div class="menu-item">...<span class="item-name">NAME</span>...<span class="price">$XX.XX</span>
      /<div[^>]*class="[^"]*menu-item[^"]*"[^>]*>[\s\S]*?<[^>]*class="[^"]*item-name[^"]*"[^>]*>([^<]+)<[\s\S]*?<[^>]*class="[^"]*price[^"]*"[^>]*>\$?([\d.]+)/gi,
      
      // Pattern: data-menu-item-name="NAME" data-menu-item-price="XX.XX"
      /data-menu-item-name="([^"]+)"[^>]*data-menu-item-price="([\d.]+)"/gi,
      
      // Pattern: <h3>NAME</h3>...<span>$XX.XX</span>
      /<h[23][^>]*>([^<]+)<\/h[23]>[\s\S]{0,200}?\$?([\d.]+)/gi,
      
      // Pattern for Toast's common item structure
      /<div[^>]*data-testid="menu-item"[^>]*>[\s\S]*?<h\d[^>]*>([^<]+)<[\s\S]*?\$([\d.]+)/gi
    ];
    
    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(html)) !== null) {
        const name = this.cleanText(match[1]);
        const price = parseFloat(match[2]);
        
        if (name && price > 0 && price < 500) {
          items.push({
            name,
            price,
            description: '',
            category: this.guessCategory(name)
          });
        }
      }
    });
    
    // Extract descriptions if available
    const descPattern = /<div[^>]*class="[^"]*item-description[^"]*"[^>]*>([^<]+)</gi;
    let descMatch;
    const descriptions = [];
    
    while ((descMatch = descPattern.exec(html)) !== null) {
      descriptions.push(this.cleanText(descMatch[1]));
    }
    
    // Try to match descriptions to items
    items.forEach((item, index) => {
      if (index < descriptions.length) {
        item.description = descriptions[index];
      }
    });
    
    return items;
  }

  /**
   * Extract items from embedded JSON data
   */
  extractItemsFromJSON(data, items = []) {
    if (!data) return items;
    
    // Recursively search for menu items in the JSON structure
    if (Array.isArray(data)) {
      data.forEach(item => this.extractItemsFromJSON(item, items));
    } else if (typeof data === 'object') {
      // Check if this object looks like a menu item
      if (data.name && (data.price || data.basePrice || data.amount)) {
        const price = data.price || data.basePrice || data.amount;
        
        items.push({
          name: data.name,
          description: data.description || data.details || '',
          price: typeof price === 'number' ? price : parseFloat(price),
          category: data.category || data.groupName || this.guessCategory(data.name)
        });
      }
      
      // Continue searching in nested objects
      Object.values(data).forEach(value => {
        if (typeof value === 'object') {
          this.extractItemsFromJSON(value, items);
        }
      });
    }
    
    return items;
  }

  /**
   * Clean extracted text
   */
  cleanText(text) {
    if (!text) return '';
    
    return text
      .replace(/\s+/g, ' ')
      .replace(/[^\w\s'-]/g, '')
      .trim();
  }

  /**
   * Guess category from item name
   */
  guessCategory(name) {
    const lower = name.toLowerCase();
    
    if (/breakfast|egg|pancake|waffle/.test(lower)) return 'Breakfast';
    if (/appetizer|starter|wings|nachos/.test(lower)) return 'Appetizers';
    if (/salad/.test(lower)) return 'Salads';
    if (/soup/.test(lower)) return 'Soups';
    if (/burger|sandwich|wrap/.test(lower)) return 'Sandwiches';
    if (/pizza/.test(lower)) return 'Pizza';
    if (/pasta|spaghetti/.test(lower)) return 'Pasta';
    if (/steak/.test(lower)) return 'Steaks';
    if (/seafood|fish|salmon|shrimp/.test(lower)) return 'Seafood';
    if (/chicken/.test(lower)) return 'Poultry';
    if (/dessert|cake|ice cream/.test(lower)) return 'Desserts';
    if (/drink|soda|juice|coffee|tea/.test(lower)) return 'Beverages';
    if (/side|fries/.test(lower)) return 'Sides';
    
    return 'Main Courses';
  }

  /**
   * Remove duplicate items
   */
  deduplicateItems(items) {
    const seen = new Map();
    
    items.forEach(item => {
      const key = item.name.toLowerCase();
      if (!seen.has(key) || !seen.get(key).description) {
        seen.set(key, item);
      }
    });
    
    return Array.from(seen.values());
  }

  /**
   * Fetch a web page
   */
  fetchPage(urlStr, callback) {
    try {
      const parsedUrl = new URL(urlStr);
      const protocol = parsedUrl.protocol === 'https:' ? https : http;
      
      const options = {
        hostname: parsedUrl.hostname,
        path: parsedUrl.pathname + parsedUrl.search,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5'
        }
      };
      
      protocol.get(options, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          // Follow redirect
          const newUrl = new URL(res.headers.location, urlStr);
          this.fetchPage(newUrl.href, callback);
          return;
        }
        
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => callback(null, data));
      }).on('error', callback);
    } catch (error) {
      callback(error);
    }
  }

  /**
   * Format menu for app
   */
  formatForApp(items) {
    const categorized = {};
    
    items.forEach(item => {
      const category = item.category || 'Main Courses';
      if (!categorized[category]) {
        categorized[category] = [];
      }
      
      categorized[category].push({
        id: `toast-${Math.random().toString(36).substr(2, 9)}`,
        name: item.name,
        description: item.description || '',
        price: item.price,
        category: this.mapToAppCategory(category),
        dietaryTags: this.extractDietaryTags(item),
        allergens: [],
        fromToast: true
      });
    });
    
    const sections = [];
    const categoryOrder = [
      'Breakfast', 'Appetizers', 'Salads', 'Soups', 
      'Sandwiches', 'Pizza', 'Pasta', 'Main Courses',
      'Steaks', 'Seafood', 'Poultry', 'Sides',
      'Desserts', 'Beverages'
    ];
    
    categoryOrder.forEach(category => {
      if (categorized[category] && categorized[category].length > 0) {
        sections.push({
          title: category,
          items: categorized[category]
        });
      }
    });
    
    return sections;
  }

  mapToAppCategory(category) {
    const map = {
      'Appetizers': 'appetizer',
      'Desserts': 'dessert',
      'Beverages': 'beverage',
      'Sides': 'side'
    };
    return map[category] || 'main';
  }

  extractDietaryTags(item) {
    const tags = [];
    const text = (item.name + ' ' + item.description).toLowerCase();
    
    if (/\bvegan\b/.test(text)) tags.push('Vegan');
    if (/\bvegetarian\b/.test(text)) tags.push('Vegetarian');
    if (/\bgluten[- ]?free\b|\bgf\b/.test(text)) tags.push('Gluten-Free');
    
    return tags;
  }
}

module.exports = new ToastMenuExtractor();