const fetch = require('node-fetch');
const cheerio = require('cheerio');

class MenuScraper {
  constructor() {
    // Common menu selectors for popular restaurant platforms
    this.menuSelectors = {
      // Square/Weebly
      square: {
        section: '.menu-section, .menu-category',
        item: '.menu-item',
        name: '.menu-item-name, .item-name',
        price: '.menu-item-price, .item-price',
        description: '.menu-item-description, .item-description'
      },
      // Toast POS
      toast: {
        section: '.menu-group, .menu-section',
        item: '.menu-item, .item',
        name: '.menu-item-name, .item-title',
        price: '.menu-item-price, .price',
        description: '.menu-item-description, .item-desc'
      },
      // ChowNow
      chownow: {
        section: '.menu-category, .category',
        item: '.menu-item, .item',
        name: '.item-name, .name',
        price: '.item-price, .price',
        description: '.item-description, .description'
      },
      // Generic patterns
      generic: {
        section: '[class*="menu-section"], [class*="menu-category"], .category, .section',
        item: '[class*="menu-item"], [class*="dish"], .item, .product',
        name: '[class*="item-name"], [class*="dish-name"], [class*="product-name"], h3, h4',
        price: '[class*="price"], [class*="cost"], .price, .cost',
        description: '[class*="description"], [class*="ingredients"], .desc, p'
      }
    };
  }

  /**
   * Extract menu from a restaurant website
   */
  async extractMenu(websiteUrl, restaurantName) {
    try {
      console.log(`🔍 Attempting to extract menu from: ${websiteUrl}`);
      
      // Add timeout to prevent hanging
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      
      // Fetch the website
      const response = await fetch(websiteUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        }
      });
      
      clearTimeout(timeout);
      
      if (!response.ok) {
        console.log(`❌ Failed to fetch website: ${response.status}`);
        return null;
      }
      
      const html = await response.text();
      const $ = cheerio.load(html);
      
      // Try multiple extraction strategies
      let menuData = null;
      
      // 1. Try to find structured data (JSON-LD)
      menuData = this.extractStructuredData($);
      if (menuData && menuData.length > 0) {
        console.log(`✅ Found menu in structured data: ${menuData.length} items`);
        return menuData;
      }
      
      // 2. Try to find menu links
      const menuUrl = this.findMenuLink($, websiteUrl);
      if (menuUrl && menuUrl !== websiteUrl) {
        console.log(`🔗 Found menu link: ${menuUrl}`);
        // Recursively fetch the menu page
        return await this.extractMenu(menuUrl, restaurantName);
      }
      
      // 3. Try platform-specific selectors
      menuData = this.extractWithSelectors($);
      if (menuData && menuData.length > 0) {
        console.log(`✅ Found menu with selectors: ${menuData.length} items`);
        return menuData;
      }
      
      // 4. Try to extract any price patterns
      menuData = this.extractPricePatterns($, restaurantName);
      if (menuData && menuData.length > 0) {
        console.log(`✅ Found menu with price patterns: ${menuData.length} items`);
        return menuData;
      }
      
      console.log('❌ No menu data found on website');
      return null;
      
    } catch (error) {
      if (error.name === 'AbortError') {
        console.error('⏱️ Menu extraction timeout');
      } else {
        console.error('❌ Error extracting menu:', error.message);
      }
      return null;
    }
  }
  
  /**
   * Extract structured data (JSON-LD) from the page
   */
  extractStructuredData($) {
    const menuItems = [];
    
    try {
      $('script[type="application/ld+json"]').each((i, elem) => {
        try {
          const data = JSON.parse($(elem).html());
          
          // Look for Menu or Restaurant schema
          if (data['@type'] === 'Menu' || data.hasMenu || data.menu) {
            const menu = data.hasMenu || data.menu || data;
            if (menu.hasMenuSection) {
              menu.hasMenuSection.forEach(section => {
                if (section.hasMenuItem) {
                  section.hasMenuItem.forEach(item => {
                    menuItems.push({
                      name: item.name,
                      description: item.description || '',
                      price: this.parsePrice(item.offers?.price || item.price),
                      category: section.name || 'Main',
                      dietary: item.suitableForDiet || []
                    });
                  });
                }
              });
            }
          }
          
          // Look for Product schema (some restaurants use this)
          if (data['@type'] === 'Product' && data.offers) {
            menuItems.push({
              name: data.name,
              description: data.description || '',
              price: this.parsePrice(data.offers.price),
              category: data.category || 'Main'
            });
          }
          
        } catch (e) {
          // Invalid JSON, skip
        }
      });
    } catch (error) {
      console.log('Error parsing structured data:', error.message);
    }
    
    return menuItems;
  }
  
  /**
   * Find menu links on the page
   */
  findMenuLink($, baseUrl) {
    const menuPatterns = [
      'a[href*="menu"]',
      'a[href*="Menu"]',
      'a:contains("Menu")',
      'a:contains("menu")',
      'a:contains("Order")',
      'a:contains("order")',
      'a[href*="food"]',
      'a[href*="dining"]'
    ];
    
    for (const pattern of menuPatterns) {
      const link = $(pattern).first();
      if (link.length) {
        let href = link.attr('href');
        if (href && !href.startsWith('#')) {
          // Convert relative URLs to absolute
          if (!href.startsWith('http')) {
            const url = new URL(baseUrl);
            href = url.origin + (href.startsWith('/') ? href : '/' + href);
          }
          return href;
        }
      }
    }
    
    return null;
  }
  
  /**
   * Extract menu using platform-specific selectors
   */
  extractWithSelectors($) {
    const menuItems = [];
    
    // Try each platform's selectors
    Object.values(this.menuSelectors).forEach(selectors => {
      $(selectors.section).each((i, section) => {
        const sectionName = $(section).find('h2, h3, .section-title').first().text().trim() || 'Main';
        
        $(section).find(selectors.item).each((j, item) => {
          const name = $(item).find(selectors.name).first().text().trim();
          const priceText = $(item).find(selectors.price).first().text().trim();
          const description = $(item).find(selectors.description).first().text().trim();
          
          if (name && priceText) {
            const price = this.parsePrice(priceText);
            if (price > 0) {
              menuItems.push({
                name: this.cleanText(name),
                description: this.cleanText(description),
                price,
                category: sectionName
              });
            }
          }
        });
      });
    });
    
    // Remove duplicates
    const uniqueItems = [];
    const seen = new Set();
    menuItems.forEach(item => {
      const key = item.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueItems.push(item);
      }
    });
    
    return uniqueItems;
  }
  
  /**
   * Extract items by finding price patterns
   */
  extractPricePatterns($, restaurantName) {
    const menuItems = [];
    const pricePattern = /\$\s*(\d+\.?\d*)/g;
    
    // Find all elements containing prices
    $('*').each((i, elem) => {
      const text = $(elem).text();
      if (pricePattern.test(text) && text.length < 200) {
        // Reset regex
        pricePattern.lastIndex = 0;
        
        // Check if this element contains menu-like content
        const parent = $(elem).parent();
        const context = parent.text();
        
        // Look for food-related keywords
        const foodKeywords = ['chicken', 'beef', 'pork', 'fish', 'salad', 'soup', 'pasta', 
                             'pizza', 'burger', 'sandwich', 'rice', 'noodle', 'vegetable',
                             'appetizer', 'entree', 'dessert', 'drink', 'side'];
        
        const hasFood = foodKeywords.some(keyword => 
          context.toLowerCase().includes(keyword)
        );
        
        if (hasFood) {
          // Try to extract item name and price
          const lines = text.split(/\n|\r|\|/).filter(line => line.trim());
          lines.forEach(line => {
            const matches = line.match(/(.+?)\s*\$\s*(\d+\.?\d*)/);
            if (matches) {
              const name = this.cleanText(matches[1]);
              const price = parseFloat(matches[2]);
              
              if (name && price > 0 && price < 200) {
                menuItems.push({
                  name,
                  description: '',
                  price,
                  category: this.guessCategory(name)
                });
              }
            }
          });
        }
      }
    });
    
    // Remove duplicates and suspicious items
    const uniqueItems = [];
    const seen = new Set();
    menuItems.forEach(item => {
      const key = item.name.toLowerCase();
      if (!seen.has(key) && !this.isSuspiciousItem(item.name)) {
        seen.add(key);
        uniqueItems.push(item);
      }
    });
    
    return uniqueItems.slice(0, 50); // Limit to 50 items
  }
  
  /**
   * Parse price from text
   */
  parsePrice(priceText) {
    if (!priceText) return 0;
    
    const cleaned = priceText.toString().replace(/[^0-9.]/g, '');
    const price = parseFloat(cleaned);
    
    return isNaN(price) ? 0 : price;
  }
  
  /**
   * Clean text by removing extra whitespace and special characters
   */
  cleanText(text) {
    if (!text) return '';
    
    return text
      .replace(/\s+/g, ' ')
      .replace(/[^\w\s\-',()&]/g, '')
      .trim()
      .slice(0, 100); // Limit length
  }
  
  /**
   * Guess category based on item name
   */
  guessCategory(name) {
    const nameLower = name.toLowerCase();
    
    if (nameLower.includes('salad') || nameLower.includes('soup') || 
        nameLower.includes('appetizer') || nameLower.includes('starter')) {
      return 'Appetizers';
    }
    
    if (nameLower.includes('dessert') || nameLower.includes('cake') || 
        nameLower.includes('ice cream') || nameLower.includes('pie')) {
      return 'Desserts';
    }
    
    if (nameLower.includes('drink') || nameLower.includes('beverage') || 
        nameLower.includes('coffee') || nameLower.includes('tea') || 
        nameLower.includes('juice') || nameLower.includes('soda')) {
      return 'Beverages';
    }
    
    if (nameLower.includes('side') || nameLower.includes('fries') || 
        nameLower.includes('chips')) {
      return 'Sides';
    }
    
    return 'Main Courses';
  }
  
  /**
   * Check if item name is suspicious (not food)
   */
  isSuspiciousItem(name) {
    const suspicious = [
      'tax', 'tip', 'gratuity', 'delivery', 'fee', 'charge',
      'copyright', 'reserved', 'rights', 'privacy', 'terms',
      'follow', 'facebook', 'instagram', 'twitter', 'email',
      'phone', 'address', 'hours', 'location', 'contact'
    ];
    
    const nameLower = name.toLowerCase();
    return suspicious.some(word => nameLower.includes(word));
  }
  
  /**
   * Convert scraped menu to app format
   */
  formatMenuForApp(scrapedItems) {
    const categorized = {};
    
    // Group by category
    scrapedItems.forEach(item => {
      const category = item.category || 'Main Courses';
      if (!categorized[category]) {
        categorized[category] = [];
      }
      
      categorized[category].push({
        id: `scraped-${Math.random().toString(36).substr(2, 9)}`,
        name: item.name,
        description: item.description || '',
        price: item.price,
        category: this.mapToAppCategory(category),
        dietaryTags: this.extractDietaryTags(item),
        allergens: this.extractAllergens(item),
        isPopular: false,
        isVegetarian: this.isVegetarian(item),
        isVegan: this.isVegan(item),
        isGlutenFree: this.isGlutenFree(item),
      });
    });
    
    // Convert to sections
    const sections = [];
    const categoryIcons = {
      'Appetizers': '🥗',
      'Main Courses': '🍽️',
      'Sides': '🍟',
      'Desserts': '🍰',
      'Beverages': '🥤'
    };
    
    Object.entries(categorized).forEach(([category, items]) => {
      const icon = categoryIcons[category] || '🍴';
      sections.push({
        title: `${icon} ${category}`,
        items
      });
    });
    
    return sections;
  }
  
  /**
   * Map category to app category type
   */
  mapToAppCategory(category) {
    const categoryLower = category.toLowerCase();
    
    if (categoryLower.includes('appetizer') || categoryLower.includes('starter')) {
      return 'appetizer';
    }
    if (categoryLower.includes('dessert') || categoryLower.includes('sweet')) {
      return 'dessert';
    }
    if (categoryLower.includes('beverage') || categoryLower.includes('drink')) {
      return 'beverage';
    }
    if (categoryLower.includes('side')) {
      return 'side';
    }
    
    return 'main';
  }
  
  /**
   * Extract dietary tags from item
   */
  extractDietaryTags(item) {
    const tags = [];
    const text = (item.name + ' ' + item.description).toLowerCase();
    
    if (text.includes('vegan') || text.includes('plant-based')) tags.push('Vegan');
    if (text.includes('vegetarian') || text.includes('veggie')) tags.push('Vegetarian');
    if (text.includes('gluten-free') || text.includes('gf')) tags.push('Gluten-Free');
    if (text.includes('dairy-free') || text.includes('df')) tags.push('Dairy-Free');
    if (text.includes('organic')) tags.push('Organic');
    if (text.includes('halal')) tags.push('Halal');
    if (text.includes('kosher')) tags.push('Kosher');
    
    return tags;
  }
  
  /**
   * Extract allergens from item
   */
  extractAllergens(item) {
    const allergens = [];
    const text = (item.name + ' ' + item.description).toLowerCase();
    
    if (text.includes('peanut')) allergens.push('Peanuts');
    if (text.includes('tree nut') || text.includes('almond') || text.includes('walnut')) {
      allergens.push('Tree Nuts');
    }
    if (text.includes('dairy') || text.includes('milk') || text.includes('cheese')) {
      allergens.push('Dairy');
    }
    if (text.includes('egg')) allergens.push('Eggs');
    if (text.includes('soy')) allergens.push('Soy');
    if (text.includes('wheat') || text.includes('gluten')) allergens.push('Gluten');
    if (text.includes('fish')) allergens.push('Fish');
    if (text.includes('shellfish') || text.includes('shrimp') || text.includes('lobster')) {
      allergens.push('Shellfish');
    }
    
    return allergens;
  }
  
  /**
   * Check if item is vegetarian
   */
  isVegetarian(item) {
    const text = (item.name + ' ' + item.description).toLowerCase();
    return text.includes('vegetarian') || text.includes('veggie');
  }
  
  /**
   * Check if item is vegan
   */
  isVegan(item) {
    const text = (item.name + ' ' + item.description).toLowerCase();
    return text.includes('vegan') || text.includes('plant-based');
  }
  
  /**
   * Check if item is gluten-free
   */
  isGlutenFree(item) {
    const text = (item.name + ' ' + item.description).toLowerCase();
    return text.includes('gluten-free') || text.includes('gf') || text.includes('gluten free');
  }
  
  /**
   * Extract menu items from Google reviews
   */
  extractMenuFromReviews(reviews) {
    const menuItems = [];
    const dishPatterns = [
      // Common patterns in reviews
      /(?:tried?|had?|ordered?|recommend|loved?|enjoyed?|delicious)\s+(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,3})/g,
      /(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,3})\s+(?:was|were|is|are)\s+(?:great|amazing|delicious|good|excellent|fantastic)/gi,
      /(?:best|great|amazing|delicious|excellent)\s+([A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,3})/gi,
      // Specific food items
      /\b(burger|pizza|pasta|salad|sandwich|soup|steak|chicken|fish|tacos?|burrito|sushi|ramen|curry|rice|noodles?|wings?|ribs?|fries|bread|dessert|cake|ice\s*cream)\b/gi
    ];
    
    const pricePatterns = [
      /\$(\d+(?:\.\d{2})?)/g,
      /(\d+(?:\.\d{2})?)\s*(?:dollars?|bucks?)/gi
    ];
    
    const foundDishes = new Map();
    
    reviews.forEach(review => {
      const text = review.text || review.description || '';
      
      // Extract dish names
      dishPatterns.forEach(pattern => {
        let match;
        while ((match = pattern.exec(text)) !== null) {
          const dishName = match[1];
          if (dishName && dishName.length > 2 && dishName.length < 50) {
            const cleanName = this.cleanDishName(dishName);
            if (cleanName && this.isLikelyFood(cleanName)) {
              const key = cleanName.toLowerCase();
              if (!foundDishes.has(key)) {
                foundDishes.set(key, {
                  name: cleanName,
                  mentions: 1,
                  description: '',
                  price: null,
                  rating: review.rating
                });
              } else {
                const dish = foundDishes.get(key);
                dish.mentions++;
                dish.rating = (dish.rating + review.rating) / 2;
              }
            }
          }
        }
      });
      
      // Try to extract prices
      pricePatterns.forEach(pattern => {
        let match;
        while ((match = pattern.exec(text)) !== null) {
          const price = parseFloat(match[1]);
          if (price > 0 && price < 200) {
            // Try to associate with nearest dish
            const beforePrice = text.substring(Math.max(0, match.index - 50), match.index);
            foundDishes.forEach((dish, key) => {
              if (beforePrice.toLowerCase().includes(key) && !dish.price) {
                dish.price = price;
              }
            });
          }
        }
      });
    });
    
    // Convert to menu items, prioritize by mentions
    const sortedDishes = Array.from(foundDishes.values())
      .sort((a, b) => b.mentions - a.mentions)
      .slice(0, 30); // Limit to top 30 items
    
    sortedDishes.forEach(dish => {
      menuItems.push({
        name: dish.name,
        description: dish.description || `Popular dish (mentioned ${dish.mentions} times in reviews)`,
        price: dish.price || this.estimatePrice(dish.name),
        category: this.guessCategory(dish.name),
        fromReviews: true,
        mentions: dish.mentions,
        avgRating: dish.rating
      });
    });
    
    return menuItems;
  }
  
  /**
   * Clean dish name extracted from reviews
   */
  cleanDishName(name) {
    // Remove common non-food words
    const stopWords = ['the', 'a', 'an', 'and', 'or', 'with', 'their', 'our', 'my', 'your'];
    
    let cleaned = name.trim();
    
    // Capitalize first letter of each word
    cleaned = cleaned.replace(/\b\w/g, l => l.toUpperCase());
    
    // Remove stop words at the beginning
    const words = cleaned.split(' ');
    if (stopWords.includes(words[0].toLowerCase())) {
      words.shift();
      cleaned = words.join(' ');
    }
    
    return cleaned;
  }
  
  /**
   * Check if extracted text is likely a food item
   */
  isLikelyFood(text) {
    const foodKeywords = [
      'burger', 'pizza', 'pasta', 'salad', 'sandwich', 'soup', 'steak', 
      'chicken', 'beef', 'pork', 'fish', 'seafood', 'shrimp', 'salmon',
      'taco', 'burrito', 'quesadilla', 'enchilada', 'nachos',
      'sushi', 'ramen', 'tempura', 'teriyaki', 'curry',
      'rice', 'noodle', 'bread', 'fries', 'wings', 'ribs',
      'dessert', 'cake', 'pie', 'ice cream', 'cookie', 'brownie',
      'coffee', 'tea', 'juice', 'smoothie', 'shake',
      'appetizer', 'entree', 'plate', 'bowl', 'wrap', 'roll'
    ];
    
    const textLower = text.toLowerCase();
    return foodKeywords.some(keyword => textLower.includes(keyword));
  }
  
  /**
   * Estimate price based on dish name
   */
  estimatePrice(dishName) {
    const nameLower = dishName.toLowerCase();
    
    // Appetizers: $8-12
    if (nameLower.includes('appetizer') || nameLower.includes('starter') ||
        nameLower.includes('wings') || nameLower.includes('nachos')) {
      return 10;
    }
    
    // Premium items: $25-35
    if (nameLower.includes('steak') || nameLower.includes('lobster') ||
        nameLower.includes('ribeye') || nameLower.includes('filet')) {
      return 30;
    }
    
    // Seafood: $18-25
    if (nameLower.includes('fish') || nameLower.includes('salmon') ||
        nameLower.includes('shrimp') || nameLower.includes('seafood')) {
      return 22;
    }
    
    // Burgers/Sandwiches: $12-16
    if (nameLower.includes('burger') || nameLower.includes('sandwich') ||
        nameLower.includes('wrap')) {
      return 14;
    }
    
    // Pasta/Pizza: $14-18
    if (nameLower.includes('pasta') || nameLower.includes('pizza') ||
        nameLower.includes('spaghetti') || nameLower.includes('lasagna')) {
      return 16;
    }
    
    // Salads: $10-14
    if (nameLower.includes('salad')) {
      return 12;
    }
    
    // Desserts: $6-10
    if (nameLower.includes('dessert') || nameLower.includes('cake') ||
        nameLower.includes('ice cream') || nameLower.includes('pie')) {
      return 8;
    }
    
    // Beverages: $3-6
    if (nameLower.includes('coffee') || nameLower.includes('tea') ||
        nameLower.includes('juice') || nameLower.includes('soda')) {
      return 4;
    }
    
    // Default main course: $15-20
    return 18;
  }
}

module.exports = new MenuScraper();