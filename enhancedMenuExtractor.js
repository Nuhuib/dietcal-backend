const axios = require('axios');
const sharp = require('sharp');
const cheerio = require('cheerio');

class EnhancedMenuExtractor {
  constructor(googlePlacesApiKey, googleCloudVisionApiKey) {
    this.placesApiKey = googlePlacesApiKey;
    this.visionApiKey = googleCloudVisionApiKey;
    this.placesBaseUrl = 'https://maps.googleapis.com/maps/api/place';
    this.visionBaseUrl = 'https://vision.googleapis.com/v1/images:annotate';
  }

  /**
   * Main extraction method with multiple fallback strategies
   */
  async extractMenu(placeId, options = {}) {
    const strategies = options.strategies || ['ocr', 'website', 'search'];
    const results = {
      success: false,
      placeId,
      menu: {},
      sources: [],
      metadata: {}
    };

    console.log(`🍽️ Starting enhanced menu extraction for ${placeId}`);
    
    // Get restaurant details first
    const restaurantInfo = await this.getRestaurantInfo(placeId);
    if (!restaurantInfo.success) {
      return { ...results, error: 'Failed to get restaurant information' };
    }
    
    results.metadata = restaurantInfo;

    // Strategy 1: OCR from Google Maps photos
    if (strategies.includes('ocr')) {
      console.log('📸 Attempting OCR extraction...');
      const ocrResult = await this.extractFromPhotosOCR(placeId);
      if (ocrResult.success && ocrResult.itemCount > 0) {
        results.menu = this.mergeMenus(results.menu, ocrResult.menu);
        results.sources.push('google_maps_photos');
        results.ocrData = ocrResult;
      }
    }

    // Strategy 2: Restaurant website scraping
    if (strategies.includes('website') && restaurantInfo.website) {
      console.log('🌐 Attempting website extraction...');
      const websiteResult = await this.extractFromWebsite(restaurantInfo.website);
      if (websiteResult.success) {
        results.menu = this.mergeMenus(results.menu, websiteResult.menu);
        results.sources.push('restaurant_website');
        results.websiteData = websiteResult;
      }
    }

    // Strategy 3: Google Image Search for menu
    if (strategies.includes('search')) {
      console.log('🔍 Attempting Google Image search...');
      const searchResult = await this.searchForMenuImages(
        restaurantInfo.name, 
        restaurantInfo.address
      );
      if (searchResult.success) {
        results.menu = this.mergeMenus(results.menu, searchResult.menu);
        results.sources.push('google_image_search');
        results.searchData = searchResult;
      }
    }

    // Strategy 4: Third-party APIs (placeholder for future integration)
    if (strategies.includes('third_party')) {
      console.log('🤝 Checking third-party sources...');
      const thirdPartyResult = await this.extractFromThirdParty(restaurantInfo);
      if (thirdPartyResult.success) {
        results.menu = this.mergeMenus(results.menu, thirdPartyResult.menu);
        results.sources.push(thirdPartyResult.source);
      }
    }

    // Determine overall success
    results.success = Object.keys(results.menu).length > 0;
    results.totalItems = this.countMenuItems(results.menu);
    
    return results;
  }

  /**
   * Get restaurant information from Google Places
   */
  async getRestaurantInfo(placeId) {
    try {
      const detailsUrl = `${this.placesBaseUrl}/details/json`;
      const response = await axios.get(detailsUrl, {
        params: {
          place_id: placeId,
          fields: 'name,formatted_address,website,formatted_phone_number,opening_hours,price_level,rating,user_ratings_total',
          key: this.placesApiKey
        }
      });

      if (response.data.status !== 'OK') {
        return { success: false };
      }

      const result = response.data.result;
      return {
        success: true,
        name: result.name,
        address: result.formatted_address,
        website: result.website,
        phone: result.formatted_phone_number,
        hours: result.opening_hours,
        priceLevel: result.price_level,
        rating: result.rating,
        reviewCount: result.user_ratings_total
      };
    } catch (error) {
      console.error('Error fetching restaurant info:', error.message);
      return { success: false };
    }
  }

  /**
   * Enhanced OCR extraction with better photo selection
   */
  async extractFromPhotosOCR(placeId) {
    try {
      // Get photos with enhanced scoring
      const photosUrl = `${this.placesBaseUrl}/details/json`;
      const response = await axios.get(photosUrl, {
        params: {
          place_id: placeId,
          fields: 'photos',
          key: this.placesApiKey
        }
      });

      if (!response.data.result?.photos) {
        return { success: false, message: 'No photos found' };
      }

      const photos = response.data.result.photos;
      
      // Enhanced photo scoring algorithm
      const scoredPhotos = photos.map(photo => {
        let score = 0;
        const aspectRatio = photo.width / photo.height;
        
        // Strongly prefer portrait orientation (menus are usually vertical)
        if (aspectRatio < 0.7) score += 100;
        else if (aspectRatio < 0.85) score += 70;
        else if (aspectRatio <= 1.0) score += 40;
        
        // Prefer high resolution
        if (photo.height > 3000) score += 30;
        else if (photo.height > 2000) score += 20;
        
        // Check attributions for menu keywords
        if (photo.html_attributions) {
          const attrs = photo.html_attributions.join(' ').toLowerCase();
          if (attrs.includes('menu')) score += 200;
          if (attrs.includes('food')) score += 50;
        }
        
        return { photo, score };
      });

      // Sort by score and take top candidates
      scoredPhotos.sort((a, b) => b.score - a.score);
      const topPhotos = scoredPhotos.slice(0, 5).filter(p => p.score > 30);

      if (topPhotos.length === 0) {
        return { success: false, message: 'No suitable menu photos found' };
      }

      // Process each photo with OCR
      const extractedItems = [];
      for (const { photo } of topPhotos) {
        const photoUrl = `${this.placesBaseUrl}/photo?maxwidth=1600&photo_reference=${photo.photo_reference}&key=${this.placesApiKey}`;
        
        try {
          // Download and process image
          const imageResponse = await axios.get(photoUrl, { responseType: 'arraybuffer' });
          const optimizedImage = await sharp(imageResponse.data)
            .resize(1600, null, { withoutEnlargement: true })
            .normalize()
            .sharpen()
            .toBuffer();

          // OCR with Vision API
          const ocrResult = await this.performOCR(optimizedImage);
          if (ocrResult.success && ocrResult.text) {
            const items = this.parseMenuText(ocrResult.text);
            extractedItems.push(...items);
          }
        } catch (err) {
          console.error('Error processing photo:', err.message);
        }
      }

      // Organize and deduplicate items
      const menu = this.organizeMenuItems(extractedItems);
      
      return {
        success: true,
        menu,
        itemCount: extractedItems.length,
        photosProcessed: topPhotos.length
      };
    } catch (error) {
      console.error('OCR extraction error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Perform OCR using Google Cloud Vision
   */
  async performOCR(imageBuffer) {
    try {
      const base64Image = imageBuffer.toString('base64');
      
      const requestBody = {
        requests: [{
          image: { content: base64Image },
          features: [{ type: 'DOCUMENT_TEXT_DETECTION', maxResults: 1 }],
          imageContext: { languageHints: ['en'] }
        }]
      };

      const response = await axios.post(
        `${this.visionBaseUrl}?key=${this.visionApiKey}`,
        requestBody,
        { headers: { 'Content-Type': 'application/json' } }
      );

      if (response.data.responses?.[0]?.fullTextAnnotation) {
        return {
          success: true,
          text: response.data.responses[0].fullTextAnnotation.text
        };
      }

      return { success: false };
    } catch (error) {
      console.error('OCR error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Extract menu from restaurant website
   */
  async extractFromWebsite(websiteUrl) {
    try {
      // Common menu URL patterns
      const menuPatterns = [
        '/menu',
        '/menus',
        '/food-menu',
        '/dinner-menu',
        '/lunch-menu',
        '#menu',
        '/our-menu'
      ];

      // Try to find menu page
      let menuUrl = websiteUrl;
      let menuFound = false;

      // First, try common menu URLs
      for (const pattern of menuPatterns) {
        const testUrl = websiteUrl.replace(/\/$/, '') + pattern;
        try {
          const response = await axios.head(testUrl, { timeout: 3000 });
          if (response.status === 200) {
            menuUrl = testUrl;
            menuFound = true;
            break;
          }
        } catch (err) {
          // Continue trying other patterns
        }
      }

      // Fetch the page
      const response = await axios.get(menuUrl, { timeout: 10000 });
      const $ = cheerio.load(response.data);

      // Look for menu content
      const menuItems = [];
      
      // Common menu item selectors
      const selectors = [
        '.menu-item',
        '.food-item',
        '[class*="menu-item"]',
        '[class*="dish"]',
        '.item-name',
        '.menu-content div',
        'article.menu'
      ];

      for (const selector of selectors) {
        $(selector).each((i, elem) => {
          const text = $(elem).text().trim();
          if (text && text.length > 3 && text.length < 500) {
            // Look for price patterns
            const priceMatch = text.match(/\$[\d.]+|\d+\.\d{2}/);
            if (priceMatch || text.split(' ').length > 2) {
              menuItems.push(text);
            }
          }
        });
      }

      if (menuItems.length > 0) {
        const menu = this.organizeMenuItems(
          menuItems.map(text => this.parseMenuText(text)).flat()
        );
        
        return {
          success: true,
          menu,
          itemCount: menuItems.length,
          source: menuUrl
        };
      }

      return { success: false, message: 'No menu found on website' };
    } catch (error) {
      console.error('Website extraction error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Search for menu images using Google Custom Search (requires setup)
   */
  async searchForMenuImages(restaurantName, address) {
    // This is a placeholder - requires Google Custom Search API setup
    // For now, return a structured response format
    return {
      success: false,
      message: 'Google Custom Search not configured',
      requiresSetup: {
        steps: [
          'Enable Custom Search API in Google Cloud Console',
          'Create a Custom Search Engine at https://cse.google.com',
          'Configure search engine ID and API key'
        ]
      }
    };
  }

  /**
   * Extract from third-party sources (placeholder)
   */
  async extractFromThirdParty(restaurantInfo) {
    // Placeholder for integrations with:
    // - Yelp API
    // - Zomato API
    // - OpenTable
    // - DoorDash/Uber Eats (if available)
    
    return {
      success: false,
      message: 'Third-party integrations not yet implemented'
    };
  }

  /**
   * Parse menu text into structured items
   */
  parseMenuText(text) {
    const lines = text.split('\n').filter(line => line.trim());
    const items = [];
    
    const pricePattern = /\$?\d+\.?\d*|\d+\s*(USD|usd)/gi;
    const categoryPatterns = [
      /^(APPETIZERS?|STARTERS?|SMALL PLATES?)/i,
      /^(SOUPS?|SALADS?)/i,
      /^(ENTREES?|MAINS?|MAIN COURSES?)/i,
      /^(DESSERTS?|SWEETS?)/i,
      /^(BEVERAGES?|DRINKS?)/i
    ];
    
    let currentCategory = 'General';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Check for category
      for (const pattern of categoryPatterns) {
        if (pattern.test(line)) {
          currentCategory = line;
          break;
        }
      }
      
      // Extract price
      const priceMatch = line.match(pricePattern);
      const price = priceMatch ? parseFloat(priceMatch[0].replace(/[^\d.]/g, '')) : null;
      
      // Parse as menu item if it has text and possibly a price
      if (line.length > 3 && line.length < 200) {
        const name = price ? line.replace(priceMatch[0], '').trim() : line;
        
        if (name.length > 2) {
          items.push({
            category: currentCategory,
            name: name.substring(0, 100),
            price: price,
            rawText: line
          });
        }
      }
    }
    
    return items;
  }

  /**
   * Organize menu items by category
   */
  organizeMenuItems(items) {
    const menu = {};
    
    items.forEach(item => {
      const category = item.category || 'General';
      if (!menu[category]) {
        menu[category] = [];
      }
      
      // Avoid duplicates
      const exists = menu[category].some(
        existing => existing.name.toLowerCase() === item.name.toLowerCase()
      );
      
      if (!exists) {
        menu[category].push({
          name: item.name,
          price: item.price,
          description: item.description || ''
        });
      }
    });
    
    return menu;
  }

  /**
   * Merge multiple menu sources
   */
  mergeMenus(menu1, menu2) {
    const merged = { ...menu1 };
    
    Object.entries(menu2).forEach(([category, items]) => {
      if (!merged[category]) {
        merged[category] = [];
      }
      
      items.forEach(item => {
        const exists = merged[category].some(
          existing => existing.name.toLowerCase() === item.name.toLowerCase()
        );
        
        if (!exists) {
          merged[category].push(item);
        }
      });
    });
    
    return merged;
  }

  /**
   * Count total menu items
   */
  countMenuItems(menu) {
    return Object.values(menu).reduce((sum, items) => sum + items.length, 0);
  }
}

module.exports = EnhancedMenuExtractor;