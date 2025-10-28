const https = require('https');
const http = require('http');

class OCRMenuExtractor {
  constructor() {
    // OCR.space free API key (get your own at ocr.space/ocrapi)
    this.ocrApiKey = 'K87232287688957'; // Demo key - replace with your own
    this.ocrApiUrl = 'https://api.ocr.space/parse/imageurl';
  }

  /**
   * Extract menu from Google Places photos
   */
  async extractMenuFromPhotos(photos, googleApiKey) {
    console.log(`🔍 Processing ${photos.length} photos for menu extraction`);
    
    const menuItems = [];
    const processedTexts = [];
    
    // Process up to 3 photos that might be menus
    const menuPhotos = this.identifyMenuPhotos(photos).slice(0, 3);
    
    for (const photo of menuPhotos) {
      try {
        // Get photo URL from Google Places
        const photoUrl = this.getGooglePhotoUrl(photo, googleApiKey);
        console.log(`📸 Processing photo: ${photoUrl.substring(0, 100)}...`);
        
        // Extract text using OCR
        const ocrText = await this.performOCR(photoUrl);
        
        if (ocrText) {
          processedTexts.push(ocrText);
          
          // Parse menu items from OCR text
          const items = this.parseMenuFromText(ocrText);
          console.log(`✅ Extracted ${items.length} items from photo`);
          
          // Add unique items
          items.forEach(item => {
            if (!menuItems.find(existing => 
              existing.name.toLowerCase() === item.name.toLowerCase())) {
              menuItems.push(item);
            }
          });
        }
      } catch (error) {
        console.error(`❌ Error processing photo: ${error.message}`);
      }
    }
    
    console.log(`📋 Total unique menu items extracted: ${menuItems.length}`);
    return {
      items: menuItems,
      rawTexts: processedTexts,
      photosProcessed: menuPhotos.length
    };
  }
  
  /**
   * Identify photos that are likely menus
   */
  identifyMenuPhotos(photos) {
    if (!photos || photos.length === 0) return [];
    
    // Sort photos to prioritize likely menu images
    return photos.sort((a, b) => {
      let scoreA = 0, scoreB = 0;
      
      // Prefer portrait orientation (menus are often tall)
      if (a.height > a.width * 1.2) scoreA += 10;
      if (b.height > b.width * 1.2) scoreB += 10;
      
      // Prefer high resolution
      if (a.width > 1000) scoreA += 5;
      if (b.width > 1000) scoreB += 5;
      
      // Check if uploaded by owner (if metadata available)
      if (a.authorAttributions && a.authorAttributions[0]?.isBusinessOwner) scoreA += 20;
      if (b.authorAttributions && b.authorAttributions[0]?.isBusinessOwner) scoreB += 20;
      
      return scoreB - scoreA;
    });
  }
  
  /**
   * Get Google Places photo URL
   */
  getGooglePhotoUrl(photo, apiKey) {
    const photoReference = photo.photo_reference || photo.name;
    return `https://maps.googleapis.com/maps/api/place/photo?` +
           `maxwidth=1600&photo_reference=${photoReference}&key=${apiKey}`;
  }
  
  /**
   * Perform OCR using OCR.space API (using GET method)
   */
  async performOCR(imageUrl) {
    return new Promise((resolve, reject) => {
      const params = new URLSearchParams({
        apikey: this.ocrApiKey,
        url: imageUrl,
        language: 'eng',
        isOverlayRequired: 'false',
        filetype: 'JPG',
        detectOrientation: 'true',
        isCreateSearchablePdf: 'false',
        isSearchablePdfHideTextLayer: 'false',
        scale: 'true',
        isTable: 'true', // Better for menu formatting
        OCREngine: '2' // Engine 2 is better for photos
      });
      
      const fullUrl = `https://api.ocr.space/parse/imageurl?${params.toString()}`;
      
      https.get(fullUrl, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            
            if (result.OCRExitCode === 1 && result.ParsedResults && result.ParsedResults.length > 0) {
              const text = result.ParsedResults[0].ParsedText;
              console.log(`📝 OCR extracted ${text.length} characters`);
              resolve(text);
            } else {
              console.log('❌ OCR failed:', result.ErrorMessage || result.ErrorDetails || 'Unknown error');
              console.log('OCR Response:', JSON.stringify(result).substring(0, 200));
              resolve(null);
            }
          } catch (error) {
            console.error('❌ OCR parse error:', error);
            console.error('Raw response:', data.substring(0, 500));
            resolve(null);
          }
        });
      }).on('error', (error) => {
        console.error('❌ OCR request error:', error);
        resolve(null);
      });
    });
  }
  
  /**
   * Parse menu items from OCR text
   */
  parseMenuFromText(text) {
    const items = [];
    const lines = text.split(/\n|\r\n|\r/);
    
    // Menu item patterns
    const patterns = {
      // Item with price at end: "Chicken Burger $12.99"
      itemPriceEnd: /^(.+?)\s+\$?(\d+\.?\d*)\s*$/,
      // Item with price separated by dots: "Chicken Burger......12.99"
      itemPriceDots: /^(.+?)\.{2,}\s*\$?(\d+\.?\d*)\s*$/,
      // Item with price on next line
      itemOnly: /^([A-Z][^$\d]{3,})\s*$/,
      priceOnly: /^\s*\$?(\d+\.?\d*)\s*$/,
      // Item with description and price
      itemDescPrice: /^(.+?)\s*[-–—]\s*(.+?)\s+\$?(\d+\.?\d*)\s*$/
    };
    
    let lastItem = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      // Try to match item with price on same line
      let match = line.match(patterns.itemPriceEnd) || 
                  line.match(patterns.itemPriceDots);
      
      if (match) {
        const name = this.cleanItemName(match[1]);
        const price = parseFloat(match[2]);
        
        if (name && price > 0 && price < 500) {
          items.push({
            name,
            price,
            description: '',
            category: this.guessCategory(name)
          });
          lastItem = null;
        }
        continue;
      }
      
      // Try to match item with description and price
      match = line.match(patterns.itemDescPrice);
      if (match) {
        const name = this.cleanItemName(match[1]);
        const description = match[2].trim();
        const price = parseFloat(match[3]);
        
        if (name && price > 0 && price < 500) {
          items.push({
            name,
            price,
            description,
            category: this.guessCategory(name)
          });
          lastItem = null;
        }
        continue;
      }
      
      // Check if line is just an item name
      match = line.match(patterns.itemOnly);
      if (match) {
        lastItem = {
          name: this.cleanItemName(match[1]),
          description: '',
          category: this.guessCategory(match[1])
        };
        
        // Check if next line is price
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1].trim();
          const priceMatch = nextLine.match(patterns.priceOnly);
          if (priceMatch) {
            const price = parseFloat(priceMatch[1]);
            if (price > 0 && price < 500) {
              items.push({
                ...lastItem,
                price
              });
              i++; // Skip next line
              lastItem = null;
            }
          }
        }
        continue;
      }
      
      // If we have a lastItem and this line might be a description
      if (lastItem && line.length > 10 && !patterns.priceOnly.test(line)) {
        // This might be a description for the last item
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1].trim();
          const priceMatch = nextLine.match(patterns.priceOnly);
          if (priceMatch) {
            const price = parseFloat(priceMatch[1]);
            if (price > 0 && price < 500) {
              items.push({
                ...lastItem,
                description: line,
                price
              });
              i++; // Skip next line
              lastItem = null;
            }
          }
        }
      }
    }
    
    // Additional pattern: Find all price occurrences and try to match with nearby text
    const pricePattern = /\$(\d+\.?\d*)/g;
    let priceMatch;
    
    while ((priceMatch = pricePattern.exec(text)) !== null) {
      const price = parseFloat(priceMatch[1]);
      if (price > 0 && price < 500) {
        // Look for item name before this price
        const beforeIndex = Math.max(0, priceMatch.index - 100);
        const beforeText = text.substring(beforeIndex, priceMatch.index).trim();
        const lines = beforeText.split(/\n/).filter(l => l.trim());
        
        if (lines.length > 0) {
          const potentialName = lines[lines.length - 1].trim();
          if (potentialName.length > 3 && potentialName.length < 50) {
            const cleanName = this.cleanItemName(potentialName);
            
            // Check if we already have this item
            if (!items.find(item => item.name.toLowerCase() === cleanName.toLowerCase())) {
              items.push({
                name: cleanName,
                price,
                description: '',
                category: this.guessCategory(cleanName)
              });
            }
          }
        }
      }
    }
    
    // Remove duplicates and sort by category
    const uniqueItems = this.deduplicateItems(items);
    return uniqueItems;
  }
  
  /**
   * Clean item name
   */
  cleanItemName(name) {
    if (!name) return '';
    
    // Remove common non-menu words and symbols
    let cleaned = name
      .replace(/^[•·▪▫◦‣⁃]\s*/, '') // Remove bullet points
      .replace(/\.{2,}/, '') // Remove dots used as separators
      .replace(/\s{2,}/g, ' ') // Remove multiple spaces
      .trim();
    
    // Capitalize properly
    cleaned = cleaned.replace(/\b\w/g, l => l.toUpperCase());
    
    // Remove if too short or too long
    if (cleaned.length < 3 || cleaned.length > 60) return '';
    
    // Remove if it's likely not a menu item
    const excludePatterns = [
      /^(mon|tue|wed|thu|fri|sat|sun)/i,
      /^(open|close|hours|phone|address|delivery)/i,
      /^(visa|master|amex|cash|credit)/i,
      /^(copyright|all rights|website)/i
    ];
    
    if (excludePatterns.some(pattern => pattern.test(cleaned))) {
      return '';
    }
    
    return cleaned;
  }
  
  /**
   * Guess category from item name
   */
  guessCategory(name) {
    const lower = name.toLowerCase();
    
    if (/breakfast|egg|bacon|pancake|waffle|toast|cereal|omelette/.test(lower)) {
      return 'Breakfast';
    }
    if (/appetizer|starter|wings|nachos|dip|spring roll|bruschetta/.test(lower)) {
      return 'Appetizers';
    }
    if (/salad|soup|bisque|chowder/.test(lower)) {
      return 'Salads & Soups';
    }
    if (/burger|sandwich|wrap|sub|club|panini|hoagie/.test(lower)) {
      return 'Sandwiches';
    }
    if (/pizza|calzone|flatbread/.test(lower)) {
      return 'Pizza';
    }
    if (/pasta|spaghetti|lasagna|ravioli|linguine|penne|fettuccine/.test(lower)) {
      return 'Pasta';
    }
    if (/steak|ribeye|sirloin|filet|t-bone|porterhouse/.test(lower)) {
      return 'Steaks';
    }
    if (/seafood|fish|salmon|shrimp|lobster|crab|tuna|mahi|cod|tilapia/.test(lower)) {
      return 'Seafood';
    }
    if (/chicken|turkey|duck|poultry/.test(lower)) {
      return 'Poultry';
    }
    if (/dessert|cake|pie|ice cream|cheesecake|brownie|cookie|pudding/.test(lower)) {
      return 'Desserts';
    }
    if (/coffee|tea|juice|soda|lemonade|milk|smoothie|shake|beer|wine|cocktail|martini/.test(lower)) {
      return 'Beverages';
    }
    if (/side|fries|rice|mashed|vegetable|coleslaw|beans/.test(lower)) {
      return 'Sides';
    }
    if (/kid|child|junior/.test(lower)) {
      return 'Kids Menu';
    }
    
    return 'Main Courses';
  }
  
  /**
   * Remove duplicate items
   */
  deduplicateItems(items) {
    const seen = new Map();
    
    items.forEach(item => {
      const key = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      
      if (!seen.has(key)) {
        seen.set(key, item);
      } else {
        // Keep the one with more information
        const existing = seen.get(key);
        if (item.description && !existing.description) {
          seen.set(key, item);
        } else if (item.price && !existing.price) {
          seen.set(key, item);
        }
      }
    });
    
    return Array.from(seen.values());
  }
  
  /**
   * Format items for app
   */
  formatForApp(items) {
    const categorized = {};
    
    items.forEach(item => {
      const category = item.category || 'Main Courses';
      if (!categorized[category]) {
        categorized[category] = [];
      }
      
      categorized[category].push({
        id: `ocr-${Math.random().toString(36).substr(2, 9)}`,
        name: item.name,
        description: item.description || '',
        price: item.price || this.estimatePrice(item.name),
        category: this.mapToAppCategory(category),
        dietaryTags: this.extractDietaryTags(item),
        allergens: this.extractAllergens(item),
        fromOCR: true
      });
    });
    
    // Convert to sections with proper ordering
    const sections = [];
    const categoryOrder = [
      'Breakfast', 'Appetizers', 'Salads & Soups', 'Sandwiches', 
      'Pizza', 'Pasta', 'Main Courses', 'Steaks', 'Seafood', 
      'Poultry', 'Sides', 'Kids Menu', 'Desserts', 'Beverages'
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
    
    if (/\b(vegan|plant.?based)\b/.test(text)) tags.push('Vegan');
    if (/\b(vegetarian|veggie)\b/.test(text)) tags.push('Vegetarian');
    if (/\b(gluten.?free|gf)\b/.test(text)) tags.push('Gluten-Free');
    if (/\b(dairy.?free|df)\b/.test(text)) tags.push('Dairy-Free');
    
    return tags;
  }
  
  extractAllergens(item) {
    const allergens = [];
    const text = (item.name + ' ' + item.description).toLowerCase();
    
    if (/\bpeanuts?\b/.test(text)) allergens.push('Peanuts');
    if (/\b(nuts?|almonds?|walnuts?|cashews?)\b/.test(text)) allergens.push('Tree Nuts');
    if (/\b(dairy|milk|cheese|cream|butter)\b/.test(text)) allergens.push('Dairy');
    if (/\beggs?\b/.test(text)) allergens.push('Eggs');
    if (/\bsoy\b/.test(text)) allergens.push('Soy');
    if (/\b(wheat|gluten)\b/.test(text)) allergens.push('Gluten');
    if (/\b(fish|salmon|tuna|cod)\b/.test(text)) allergens.push('Fish');
    if (/\b(shellfish|shrimp|lobster|crab)\b/.test(text)) allergens.push('Shellfish');
    
    return allergens;
  }
  
  estimatePrice(name) {
    const lower = name.toLowerCase();
    
    if (/breakfast|egg|pancake/.test(lower)) return 9;
    if (/appetizer|starter|wings/.test(lower)) return 10;
    if (/salad|soup/.test(lower)) return 11;
    if (/burger|sandwich|wrap/.test(lower)) return 13;
    if (/pizza/.test(lower)) return 16;
    if (/pasta/.test(lower)) return 14;
    if (/steak|ribeye/.test(lower)) return 28;
    if (/seafood|salmon|lobster/.test(lower)) return 22;
    if (/chicken/.test(lower)) return 15;
    if (/dessert|cake/.test(lower)) return 8;
    if (/coffee|tea|soda/.test(lower)) return 4;
    if (/beer|wine|cocktail/.test(lower)) return 8;
    if (/side|fries/.test(lower)) return 6;
    if (/kid/.test(lower)) return 8;
    
    return 14;
  }
}

module.exports = new OCRMenuExtractor();