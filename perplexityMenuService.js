const fetch = require('node-fetch');
const AbortController = require('abort-controller');

class PerplexityMenuService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.apiUrl = 'https://api.perplexity.ai/chat/completions';
  }

  /**
   * Fetch menu data from Perplexity API
   * @param {Object} restaurantData - Restaurant information
   * @returns {Promise<Object>} - Structured menu data
   */
  async fetchMenu(restaurantData) {
    const { name, location, website, cuisineType, placeId } = restaurantData;
    
    console.log(`🤖 Fetching menu via Perplexity for: ${name}`);
    
    try {
      // Build the optimal query based on available data
      const query = this.buildQuery(name, location, website, cuisineType);
      
      // Call Perplexity API
      const response = await this.callPerplexityAPI(query);
      
      if (!response.success) {
        console.error('❌ Perplexity API call failed:', response.error);
        return this.getEmptyResponse();
      }
      
      // Parse the AI response
      const parsedMenu = this.parseMenuResponse(response.content);
      
      // Calculate confidence score
      const confidence = this.calculateConfidence(parsedMenu);
      
      return {
        success: true,
        source: 'perplexity',
        confidence,
        menu: parsedMenu.menu,
        totalItems: parsedMenu.itemCount,
        metadata: {
          restaurantName: name,
          placeId,
          fetchedAt: new Date().toISOString(),
          queryUsed: query
        }
      };
      
    } catch (error) {
      console.error('❌ Error fetching menu from Perplexity:', error);
      return this.getEmptyResponse();
    }
  }

  /**
   * Build an optimized query for Perplexity based on available data
   */
  buildQuery(name, location, website, cuisineType) {
    let query = '';
    
    // If we have a website, prioritize that
    if (website) {
      query = `Visit the website ${website} and extract the complete current menu for ${name}. `;
    } else {
      query = `Search online for the current menu of "${name}" `;
      
      if (location) {
        if (location.address) {
          query += `located at ${location.address}. `;
        } else if (location.city && location.state) {
          query += `in ${location.city}, ${location.state}. `;
        }
      }
    }
    
    // Add specific instructions for data extraction
    query += `
    Please provide the menu in the following JSON format:
    {
      "menu": {
        "category_name": [
          {
            "name": "Item Name",
            "description": "Item description",
            "price": 12.99,
            "dietary": ["vegetarian", "gluten-free"],
            "allergens": ["nuts", "dairy"]
          }
        ]
      }
    }
    
    Important instructions:
    1. Include ALL menu categories (appetizers, mains, desserts, drinks, etc.)
    2. Include accurate current prices in USD
    3. Include item descriptions when available
    4. Identify dietary restrictions (vegetarian, vegan, gluten-free, etc.)
    5. Identify common allergens (nuts, dairy, shellfish, etc.)
    6. If menu is not found, return {"menu": {}, "error": "Menu not found"}
    7. Check multiple sources including the restaurant's website, Uber Eats, DoorDash, Grubhub, and Yelp
    `;
    
    if (cuisineType && cuisineType.length > 0) {
      query += `\nThis is a ${cuisineType.join(', ')} restaurant, so expect menu items typical of that cuisine.`;
    }
    
    return query;
  }

  /**
   * Call the Perplexity API
   */
  async callPerplexityAPI(query) {
    try {
      console.log('📡 Calling Perplexity API...');
      const requestBody = {
        model: 'sonar-pro', // Latest model with web access
        messages: [
          {
            role: 'system',
            content: 'You are a helpful assistant that extracts restaurant menu data from the internet. Always return valid JSON format as requested. Be accurate with prices and menu items.'
          },
          {
            role: 'user',
            content: query
          }
        ],
        temperature: 0.1, // Low temperature for factual accuracy
        max_tokens: 4000,
        stream: false
      };
      
      console.log('📤 Sending request to:', this.apiUrl);
      
      // Add timeout to prevent hanging (Perplexity needs time to search the web)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout for thorough web search
      
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      }).finally(() => clearTimeout(timeoutId));
      
      if (!response.ok) {
        const error = await response.text();
        console.error('Perplexity API error:', error);
        return { success: false, error };
      }
      
      const data = await response.json();
      
      if (data.choices && data.choices[0] && data.choices[0].message) {
        return {
          success: true,
          content: data.choices[0].message.content
        };
      }
      
      return { success: false, error: 'Invalid response format' };
      
    } catch (error) {
      console.error('Network error calling Perplexity:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Parse the AI response into structured menu data
   */
  parseMenuResponse(content) {
    try {
      // Try to extract JSON from the response
      let jsonStr = content;
      
      // Look for JSON block in the response
      const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1];
      } else {
        // Try to find JSON object directly
        const startIdx = content.indexOf('{');
        const endIdx = content.lastIndexOf('}');
        if (startIdx !== -1 && endIdx !== -1) {
          jsonStr = content.substring(startIdx, endIdx + 1);
        }
      }
      
      // Parse the JSON
      const parsed = JSON.parse(jsonStr);
      
      if (!parsed.menu) {
        console.log('⚠️ No menu property in parsed response');
        return { menu: {}, itemCount: 0 };
      }
      
      // Count total items and validate structure
      let itemCount = 0;
      const validatedMenu = {};
      
      for (const [category, items] of Object.entries(parsed.menu)) {
        if (Array.isArray(items) && items.length > 0) {
          validatedMenu[category] = items.map(item => {
            itemCount++;
            return {
              name: item.name || 'Unknown Item',
              description: item.description || '',
              price: this.parsePrice(item.price),
              dietary: Array.isArray(item.dietary) ? item.dietary : [],
              allergens: Array.isArray(item.allergens) ? item.allergens : []
            };
          });
        }
      }
      
      console.log(`✅ Parsed ${itemCount} menu items across ${Object.keys(validatedMenu).length} categories`);
      
      return {
        menu: validatedMenu,
        itemCount
      };
      
    } catch (error) {
      console.error('Error parsing menu response:', error);
      console.log('Raw content:', content.substring(0, 500));
      
      // Try to extract some menu information even if JSON parsing fails
      return this.fallbackParsing(content);
    }
  }

  /**
   * Fallback parsing when JSON extraction fails
   */
  fallbackParsing(content) {
    const menu = {};
    let itemCount = 0;
    
    // Try to identify menu sections and items using patterns
    const lines = content.split('\n');
    let currentCategory = 'Menu Items';
    
    for (const line of lines) {
      // Look for category headers (e.g., "Appetizers:", "Main Courses:", etc.)
      if (line.match(/^(Appetizers?|Starters?|Mains?|Main Courses?|Entrees?|Desserts?|Beverages?|Drinks?|Sides?):/i)) {
        currentCategory = line.replace(':', '').trim();
        if (!menu[currentCategory]) {
          menu[currentCategory] = [];
        }
      }
      // Look for items with prices (e.g., "Burger - $12.99" or "Burger $12.99")
      else if (line.match(/\$\d+\.?\d*/)) {
        const priceMatch = line.match(/\$(\d+\.?\d*)/);
        const nameMatch = line.match(/^([^$\-]+)/);
        
        if (priceMatch && nameMatch) {
          if (!menu[currentCategory]) {
            menu[currentCategory] = [];
          }
          
          menu[currentCategory].push({
            name: nameMatch[1].trim(),
            description: '',
            price: parseFloat(priceMatch[1]),
            dietary: [],
            allergens: []
          });
          itemCount++;
        }
      }
    }
    
    console.log(`⚠️ Fallback parsing extracted ${itemCount} items`);
    return { menu, itemCount };
  }

  /**
   * Parse price from various formats
   */
  parsePrice(price) {
    if (typeof price === 'number') return price;
    if (typeof price === 'string') {
      const cleaned = price.replace(/[$,]/g, '');
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  }

  /**
   * Calculate confidence score for the menu data
   */
  calculateConfidence(parsedMenu) {
    let score = 0;
    const { menu, itemCount } = parsedMenu;
    
    // Base score from item count
    if (itemCount > 20) score += 0.3;
    else if (itemCount > 10) score += 0.2;
    else if (itemCount > 5) score += 0.1;
    
    // Category diversity
    const categoryCount = Object.keys(menu).length;
    if (categoryCount >= 4) score += 0.2;
    else if (categoryCount >= 2) score += 0.1;
    
    // Check for prices
    let itemsWithPrices = 0;
    let itemsWithDescriptions = 0;
    
    for (const items of Object.values(menu)) {
      for (const item of items) {
        if (item.price && item.price > 0) itemsWithPrices++;
        if (item.description && item.description.length > 10) itemsWithDescriptions++;
      }
    }
    
    // Price completeness
    if (itemCount > 0) {
      const priceRatio = itemsWithPrices / itemCount;
      score += priceRatio * 0.3;
      
      // Description completeness
      const descRatio = itemsWithDescriptions / itemCount;
      score += descRatio * 0.2;
    }
    
    return Math.min(score, 1.0); // Cap at 1.0
  }

  /**
   * Return empty response structure
   */
  getEmptyResponse() {
    return {
      success: false,
      source: 'perplexity',
      confidence: 0,
      menu: {},
      totalItems: 0,
      error: 'Failed to fetch menu from Perplexity'
    };
  }

  /**
   * Get menu with caching support
   */
  async getMenuWithCache(restaurantData, cacheService) {
    const cacheKey = `perplexity_menu_${restaurantData.placeId || restaurantData.name}`;
    
    // Check cache first
    const cached = cacheService.get(cacheKey);
    if (cached) {
      console.log('📦 Using cached Perplexity menu');
      return cached;
    }
    
    // Fetch fresh data
    const menuData = await this.fetchMenu(restaurantData);
    
    // Cache successful responses with high confidence
    if (menuData.success && menuData.confidence > 0.5) {
      const ttl = 7 * 24 * 60 * 60 * 1000; // 7 days
      cacheService.set(cacheKey, menuData, ttl);
    }
    
    return menuData;
  }
}

module.exports = PerplexityMenuService;