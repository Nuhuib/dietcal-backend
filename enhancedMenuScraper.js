const fetch = require('node-fetch');
const cheerio = require('cheerio');

class EnhancedMenuScraper {
  constructor() {
    this.menuPatterns = {
      // Enhanced patterns for menu items
      menuItem: [
        /([A-Z][^$]*?)\s*\$(\d+(?:\.\d{2})?)/g,  // Item name followed by price
        /\$(\d+(?:\.\d{2})?)\s*([A-Z][^$]+)/g,    // Price followed by item name
        /([A-Z][^$]*?)\s+(\d+(?:\.\d{2})?)/g,     // Item name followed by price without $
      ],
      // Menu section headers
      sectionHeaders: [
        /appetizer|starter|small plate/i,
        /entree|main|dinner|lunch/i,
        /dessert|sweet/i,
        /beverage|drink|cocktail/i,
        /side|add-on/i,
        /salad|soup/i,
        /sandwich|burger|wrap/i,
        /pizza|pasta/i,
        /breakfast|brunch/i
      ]
    };
    
    // Common restaurant platform patterns
    this.platformPatterns = {
      toast: {
        menuContainer: '.menu-container, .menu-list, .online-menu',
        menuSection: '.menu-section, .menu-category',
        menuItem: '.menu-item, .item-container',
        itemName: '.item-name, .menu-item-name, h3, h4',
        itemPrice: '.item-price, .menu-item-price, .price',
        itemDescription: '.item-description, .menu-item-description'
      },
      square: {
        menuContainer: '.menu, .menu-content, [data-menu]',
        menuSection: '.menu-section, .category, .menu-group',
        menuItem: '.menu-item, .item, .product',
        itemName: '.item-title, .product-name, .menu-item-name',
        itemPrice: '.item-price, .product-price, .price',
        itemDescription: '.item-desc, .product-description'
      },
      doordash: {
        menuContainer: '[data-anchor-id*="menu"], .menu-items',
        menuSection: '[data-anchor-id*="category"]',
        menuItem: '[data-testid*="MenuItem"]',
        itemName: 'h3, .item-name',
        itemPrice: '[data-testid*="Price"], .price',
        itemDescription: '.item-description, p'
      },
      ubereats: {
        menuContainer: '[role="main"] div',
        menuSection: 'h2, h3',
        menuItem: '[data-testid*="menu-item"]',
        itemName: 'h4, div[dir="auto"]',
        itemPrice: 'span[dir="auto"]',
        itemDescription: 'div[dir="auto"] + div'
      }
    };
  }

  /**
   * Main extraction method with multiple strategies
   */
  async extractMenu(websiteUrl, restaurantName, options = {}) {
    console.log(`🔍 Enhanced extraction for: ${restaurantName}`);
    console.log(`📍 URL: ${websiteUrl}`);
    
    let extractedItems = [];
    
    try {
      // Strategy 1: Try with a web scraping service (simulated - would need API key)
      if (options.useProxy) {
        extractedItems = await this.extractWithProxy(websiteUrl);
      }
      
      // Strategy 2: Direct extraction with redirect following
      if (extractedItems.length === 0) {
        extractedItems = await this.extractDirectly(websiteUrl, restaurantName);
      }
      
      // Strategy 3: Extract from Google cache/preview if available
      if (extractedItems.length === 0 && options.placeId) {
        extractedItems = await this.extractFromGoogleCache(options.placeId);
      }
      
      // Strategy 4: Enhanced review extraction
      if (extractedItems.length === 0 && options.reviews) {
        extractedItems = this.extractFromReviewsEnhanced(options.reviews);
      }
      
      console.log(`✅ Total items extracted: ${extractedItems.length}`);
      return extractedItems;
      
    } catch (error) {
      console.error('❌ Enhanced extraction failed:', error.message);
      return [];
    }
  }
  
  /**
   * Direct extraction with better redirect handling
   */
  async extractDirectly(url, restaurantName) {
    try {
      // Follow redirects up to 3 times
      let finalUrl = url;
      let redirectCount = 0;
      
      while (redirectCount < 3) {
        const response = await fetch(finalUrl, {
          redirect: 'manual',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Cache-Control': 'no-cache',
          }
        });
        
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (location) {
            finalUrl = new URL(location, finalUrl).href;
            console.log(`➡️ Following redirect to: ${finalUrl}`);
            redirectCount++;
          } else {
            break;
          }
        } else {
          // Process the final response
          if (response.ok) {
            const html = await response.text();
            return this.parseHTML(html, finalUrl);
          }
          break;
        }
      }
      
      return [];
    } catch (error) {
      console.error('Direct extraction error:', error.message);
      return [];
    }
  }
  
  /**
   * Parse HTML with enhanced patterns
   */
  parseHTML(html, url) {
    const $ = cheerio.load(html);
    const items = [];
    
    // Try platform-specific selectors
    for (const [platform, selectors] of Object.entries(this.platformPatterns)) {
      const platformItems = this.extractWithPlatformSelectors($, selectors);
      if (platformItems.length > 0) {
        console.log(`✅ Found ${platformItems.length} items using ${platform} patterns`);
        return platformItems;
      }
    }
    
    // Try JSON-LD structured data
    const structuredItems = this.extractStructuredData($);
    if (structuredItems.length > 0) {
      console.log(`✅ Found ${structuredItems.length} items in structured data`);
      return structuredItems;
    }
    
    // Try generic patterns
    const genericItems = this.extractWithGenericPatterns($, html);
    if (genericItems.length > 0) {
      console.log(`✅ Found ${genericItems.length} items with generic patterns`);
      return genericItems;
    }
    
    return items;
  }
  
  /**
   * Extract with platform-specific selectors
   */
  extractWithPlatformSelectors($, selectors) {
    const items = [];
    
    $(selectors.menuItem).each((i, elem) => {
      const $item = $(elem);
      const name = $item.find(selectors.itemName).first().text().trim();
      const priceText = $item.find(selectors.itemPrice).first().text().trim();
      const description = $item.find(selectors.itemDescription).first().text().trim();
      
      if (name && priceText) {
        const price = this.parsePrice(priceText);
        if (price > 0 && price < 500) {
          items.push({
            name: this.cleanText(name),
            description: this.cleanText(description),
            price,
            category: this.guessCategory(name)
          });
        }
      }
    });
    
    return items;
  }
  
  /**
   * Extract structured data (JSON-LD)
   */
  extractStructuredData($) {
    const items = [];
    
    $('script[type="application/ld+json"]').each((i, elem) => {
      try {
        const data = JSON.parse($(elem).html());
        
        // Handle Menu schema
        if (data['@type'] === 'Menu' || data['@type'] === 'Restaurant') {
          const menu = data.hasMenu || data.menu || data;
          
          if (menu.hasMenuSection) {
            menu.hasMenuSection.forEach(section => {
              if (section.hasMenuItem) {
                section.hasMenuItem.forEach(item => {
                  const price = this.parsePrice(item.offers?.price || item.price);
                  if (price > 0) {
                    items.push({
                      name: item.name,
                      description: item.description || '',
                      price,
                      category: section.name || this.guessCategory(item.name)
                    });
                  }
                });
              }
            });
          }
        }
        
        // Handle MenuItem directly
        if (data['@type'] === 'MenuItem') {
          const price = this.parsePrice(data.offers?.price || data.price);
          if (price > 0) {
            items.push({
              name: data.name,
              description: data.description || '',
              price,
              category: this.guessCategory(data.name)
            });
          }
        }
        
        // Handle array of items
        if (Array.isArray(data)) {
          data.forEach(item => {
            if (item['@type'] === 'MenuItem') {
              const price = this.parsePrice(item.offers?.price || item.price);
              if (price > 0) {
                items.push({
                  name: item.name,
                  description: item.description || '',
                  price,
                  category: this.guessCategory(item.name)
                });
              }
            }
          });
        }
        
      } catch (e) {
        // Invalid JSON, skip
      }
    });
    
    return items;
  }
  
  /**
   * Extract with generic patterns
   */
  extractWithGenericPatterns($, html) {
    const items = [];
    const seenItems = new Set();
    
    // Look for price patterns in the HTML
    this.menuPatterns.menuItem.forEach(pattern => {
      let match;
      while ((match = pattern.exec(html)) !== null) {
        const name = match[1] || match[2];
        const price = parseFloat(match[2] || match[1]);
        
        if (name && price > 0 && price < 500) {
          const cleanName = this.cleanText(name);
          const key = cleanName.toLowerCase();
          
          if (!seenItems.has(key) && this.isLikelyMenuItem(cleanName)) {
            seenItems.add(key);
            items.push({
              name: cleanName,
              description: '',
              price,
              category: this.guessCategory(cleanName)
            });
          }
        }
      }
    });
    
    return items;
  }
  
  /**
   * Extract from Google cache (simulated)
   */
  async extractFromGoogleCache(placeId) {
    // This would use Google's cached version of the page
    // For now, return empty
    console.log('📋 Attempting Google cache extraction...');
    return [];
  }
  
  /**
   * Enhanced review extraction with better NLP
   */
  extractFromReviewsEnhanced(reviews) {
    const items = [];
    const dishMentions = new Map();
    
    // Enhanced patterns for finding dishes in reviews
    const patterns = [
      // "I had/tried/ordered the X"
      /(?:had|tried|ordered|got|ate|enjoyed|loved)\s+(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,3})/g,
      // "The X was/is amazing/great/delicious"
      /(?:The|Their)\s+([A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,3})\s+(?:was|is|were|are)\s+(?:amazing|great|delicious|good|excellent|fantastic|perfect|wonderful)/gi,
      // "X is a must try"
      /([A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,3})\s+is\s+(?:a\s+)?must/gi,
      // Direct food mentions
      /\b(burger|pizza|pasta|salad|sandwich|soup|steak|chicken|fish|taco|burrito|sushi|ramen|curry|noodles?|rice|wings?|ribs?|fries|shrimp|salmon|lobster|crab|beef|pork|lamb|duck|vegetable|veggie|tofu|tempeh)\b/gi
    ];
    
    reviews.forEach(review => {
      const text = review.text || review.description || '';
      
      patterns.forEach(pattern => {
        let match;
        while ((match = pattern.exec(text)) !== null) {
          const dish = this.cleanDishName(match[1]);
          if (dish && this.isLikelyMenuItem(dish)) {
            const key = dish.toLowerCase();
            if (!dishMentions.has(key)) {
              dishMentions.set(key, {
                name: dish,
                mentions: 1,
                rating: review.rating || 4,
                descriptions: []
              });
            } else {
              const item = dishMentions.get(key);
              item.mentions++;
              item.rating = (item.rating + (review.rating || 4)) / 2;
            }
          }
        }
      });
    });
    
    // Convert to menu items
    Array.from(dishMentions.values())
      .sort((a, b) => b.mentions - a.mentions)
      .slice(0, 30)
      .forEach(dish => {
        items.push({
          name: dish.name,
          description: `Popular dish (${dish.mentions} mentions, ${dish.rating.toFixed(1)}★)`,
          price: this.estimatePrice(dish.name),
          category: this.guessCategory(dish.name),
          fromReviews: true
        });
      });
    
    return items;
  }
  
  /**
   * Extract with proxy service (would need API key)
   */
  async extractWithProxy(url) {
    // This would use a service like ScrapingAnt or ScrapingBee
    // For demonstration, returning empty
    console.log('🌐 Proxy extraction not configured (needs API key)');
    return [];
  }
  
  /**
   * Helper methods
   */
  parsePrice(text) {
    if (!text) return 0;
    const cleaned = text.toString().replace(/[^0-9.]/g, '');
    const price = parseFloat(cleaned);
    return isNaN(price) ? 0 : price;
  }
  
  cleanText(text) {
    if (!text) return '';
    return text
      .replace(/\s+/g, ' ')
      .replace(/[^\w\s\-',()&.]/g, '')
      .trim()
      .slice(0, 100);
  }
  
  cleanDishName(name) {
    if (!name) return '';
    const stopWords = ['the', 'a', 'an', 'and', 'or', 'with', 'their', 'our'];
    let cleaned = name.trim();
    cleaned = cleaned.replace(/\b\w/g, l => l.toUpperCase());
    const words = cleaned.split(' ');
    if (stopWords.includes(words[0].toLowerCase())) {
      words.shift();
    }
    return words.join(' ');
  }
  
  isLikelyMenuItem(text) {
    if (!text || text.length < 3 || text.length > 50) return false;
    
    // Exclude common non-menu items
    const excludeWords = [
      'review', 'rating', 'service', 'staff', 'waiter', 'restaurant',
      'place', 'location', 'atmosphere', 'ambiance', 'experience',
      'visit', 'time', 'hour', 'minute', 'day', 'week', 'month',
      'price', 'cost', 'bill', 'tip', 'tax', 'total', 'charge'
    ];
    
    const textLower = text.toLowerCase();
    if (excludeWords.some(word => textLower.includes(word))) {
      return false;
    }
    
    // Check if it contains food-related words
    const foodWords = [
      'burger', 'pizza', 'pasta', 'salad', 'sandwich', 'soup', 'steak',
      'chicken', 'beef', 'pork', 'fish', 'seafood', 'vegetable', 'rice',
      'noodle', 'bread', 'cheese', 'egg', 'bacon', 'sausage', 'toast',
      'pancake', 'waffle', 'omelet', 'curry', 'taco', 'burrito', 'wrap',
      'roll', 'sushi', 'ramen', 'pho', 'bowl', 'plate', 'platter'
    ];
    
    return foodWords.some(word => textLower.includes(word)) || 
           /^[A-Z]/.test(text); // Starts with capital letter
  }
  
  guessCategory(name) {
    const nameLower = name.toLowerCase();
    
    if (/breakfast|pancake|waffle|omelet|egg|bacon/.test(nameLower)) {
      return 'Breakfast';
    }
    if (/appetizer|starter|wings|nachos|dip|bite/.test(nameLower)) {
      return 'Appetizers';
    }
    if (/salad|soup/.test(nameLower)) {
      return 'Salads & Soups';
    }
    if (/burger|sandwich|wrap|sub|club/.test(nameLower)) {
      return 'Sandwiches';
    }
    if (/pizza|calzone/.test(nameLower)) {
      return 'Pizza';
    }
    if (/pasta|spaghetti|lasagna|ravioli|fettuccine/.test(nameLower)) {
      return 'Pasta';
    }
    if (/steak|ribeye|sirloin|filet/.test(nameLower)) {
      return 'Steaks';
    }
    if (/seafood|fish|salmon|shrimp|lobster|crab/.test(nameLower)) {
      return 'Seafood';
    }
    if (/chicken|turkey|duck/.test(nameLower)) {
      return 'Poultry';
    }
    if (/dessert|cake|pie|ice cream|chocolate/.test(nameLower)) {
      return 'Desserts';
    }
    if (/coffee|tea|juice|soda|beer|wine|cocktail/.test(nameLower)) {
      return 'Beverages';
    }
    if (/side|fries|rice|vegetable/.test(nameLower)) {
      return 'Sides';
    }
    
    return 'Main Courses';
  }
  
  estimatePrice(name) {
    const nameLower = name.toLowerCase();
    
    // Breakfast: $8-12
    if (/breakfast|pancake|waffle|omelet/.test(nameLower)) return 10;
    
    // Appetizers: $8-14
    if (/appetizer|starter|wings|nachos/.test(nameLower)) return 11;
    
    // Salads/Soups: $9-13
    if (/salad|soup/.test(nameLower)) return 11;
    
    // Sandwiches/Burgers: $12-16
    if (/burger|sandwich|wrap/.test(nameLower)) return 14;
    
    // Pizza: $14-20
    if (/pizza/.test(nameLower)) return 17;
    
    // Pasta: $13-18
    if (/pasta|spaghetti|lasagna/.test(nameLower)) return 15;
    
    // Steaks: $25-45
    if (/steak|ribeye|sirloin|filet/.test(nameLower)) return 32;
    
    // Seafood: $18-28
    if (/seafood|fish|salmon|shrimp|lobster/.test(nameLower)) return 22;
    
    // Chicken: $14-20
    if (/chicken/.test(nameLower)) return 16;
    
    // Desserts: $7-10
    if (/dessert|cake|pie|ice cream/.test(nameLower)) return 8;
    
    // Beverages: $3-6
    if (/coffee|tea|juice|soda/.test(nameLower)) return 4;
    if (/beer|wine|cocktail/.test(nameLower)) return 8;
    
    // Sides: $5-8
    if (/side|fries|rice/.test(nameLower)) return 6;
    
    // Default
    return 15;
  }
  
  /**
   * Format extracted items for the app
   */
  formatForApp(items) {
    const categorized = {};
    
    items.forEach(item => {
      const category = item.category || 'Main Courses';
      if (!categorized[category]) {
        categorized[category] = [];
      }
      
      categorized[category].push({
        id: `menu-${Math.random().toString(36).substr(2, 9)}`,
        name: item.name,
        description: item.description || '',
        price: item.price,
        category: this.mapToAppCategory(category),
        dietaryTags: this.extractDietaryTags(item),
        allergens: this.extractAllergens(item),
        isPopular: item.fromReviews && item.mentions > 2,
        isVegetarian: this.isVegetarian(item),
        isVegan: this.isVegan(item),
        isGlutenFree: this.isGlutenFree(item),
      });
    });
    
    // Convert to sections
    const sections = [];
    const categoryOrder = [
      'Appetizers', 'Salads & Soups', 'Sandwiches', 'Pizza', 
      'Pasta', 'Main Courses', 'Steaks', 'Seafood', 'Poultry',
      'Sides', 'Desserts', 'Beverages'
    ];
    
    categoryOrder.forEach(category => {
      if (categorized[category] && categorized[category].length > 0) {
        sections.push({
          title: category,
          items: categorized[category]
        });
      }
    });
    
    // Add any remaining categories
    Object.keys(categorized).forEach(category => {
      if (!categoryOrder.includes(category)) {
        sections.push({
          title: category,
          items: categorized[category]
        });
      }
    });
    
    return sections;
  }
  
  mapToAppCategory(category) {
    const lower = category.toLowerCase();
    if (lower.includes('appetizer') || lower.includes('starter')) return 'appetizer';
    if (lower.includes('dessert')) return 'dessert';
    if (lower.includes('beverage') || lower.includes('drink')) return 'beverage';
    if (lower.includes('side')) return 'side';
    return 'main';
  }
  
  extractDietaryTags(item) {
    const tags = [];
    const text = (item.name + ' ' + item.description).toLowerCase();
    
    if (/vegan|plant.?based/.test(text)) tags.push('Vegan');
    if (/vegetarian|veggie/.test(text)) tags.push('Vegetarian');
    if (/gluten.?free|gf/.test(text)) tags.push('Gluten-Free');
    if (/dairy.?free|df/.test(text)) tags.push('Dairy-Free');
    if (/organic/.test(text)) tags.push('Organic');
    if (/halal/.test(text)) tags.push('Halal');
    if (/kosher/.test(text)) tags.push('Kosher');
    
    return tags;
  }
  
  extractAllergens(item) {
    const allergens = [];
    const text = (item.name + ' ' + item.description).toLowerCase();
    
    if (/peanut/.test(text)) allergens.push('Peanuts');
    if (/nut|almond|walnut|cashew/.test(text)) allergens.push('Tree Nuts');
    if (/dairy|milk|cheese|cream|butter/.test(text)) allergens.push('Dairy');
    if (/egg/.test(text)) allergens.push('Eggs');
    if (/soy/.test(text)) allergens.push('Soy');
    if (/wheat|gluten/.test(text)) allergens.push('Gluten');
    if (/fish|salmon|tuna|cod/.test(text)) allergens.push('Fish');
    if (/shellfish|shrimp|lobster|crab/.test(text)) allergens.push('Shellfish');
    
    return allergens;
  }
  
  isVegetarian(item) {
    const text = (item.name + ' ' + item.description).toLowerCase();
    return /vegetarian|veggie/.test(text) && 
           !/chicken|beef|pork|fish|meat|bacon/.test(text);
  }
  
  isVegan(item) {
    const text = (item.name + ' ' + item.description).toLowerCase();
    return /vegan|plant.?based/.test(text) && 
           !/chicken|beef|pork|fish|meat|dairy|cheese|egg/.test(text);
  }
  
  isGlutenFree(item) {
    const text = (item.name + ' ' + item.description).toLowerCase();
    return /gluten.?free|gf/.test(text);
  }
}

module.exports = new EnhancedMenuScraper();