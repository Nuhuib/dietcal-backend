// Uber Eats API integration for extracting real restaurant menus
// This module scrapes Uber Eats data to get restaurant info and menus

const https = require('https');

class UberEatsExtractor {
  constructor(apiKey) {
    this.apiKey = apiKey || process.env.RAPIDAPI_KEY || '';
    // Update these based on the actual API you have
    this.apiHost = 'uber-eats1.p.rapidapi.com'; // Update with actual host
  }

  // Search for a restaurant by name and location
  async searchRestaurant(restaurantName, address) {
    console.log('🔍 Searching Uber Eats for:', restaurantName, 'at', address);
    
    return new Promise((resolve) => {
      // This will need to be updated based on your actual API endpoint
      const params = new URLSearchParams({
        query: restaurantName,
        location: address,
        // Add other required parameters based on your API
      });

      const options = {
        hostname: this.apiHost,
        path: `/search?${params}`, // Update with actual endpoint
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': this.apiKey,
          'X-RapidAPI-Host': this.apiHost
        }
      };

      https.get(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            console.log('🍽️ Uber Eats API response received');
            
            if (result && result.restaurants && result.restaurants.length > 0) {
              console.log(`✅ Found ${result.restaurants.length} restaurants`);
              resolve(result.restaurants);
            } else if (result && result.data) {
              // Alternative response structure
              resolve(result.data);
            } else {
              console.log('❌ No restaurants found');
              resolve(null);
            }
          } catch (e) {
            console.error('Error parsing response:', e);
            console.log('Raw response:', data.substring(0, 500));
            resolve(null);
          }
        });
      }).on('error', (e) => {
        console.error('API request error:', e);
        resolve(null);
      });
    });
  }

  // Get restaurant menu by restaurant ID or slug
  async getRestaurantMenu(restaurantId) {
    console.log('📋 Getting menu from Uber Eats for restaurant:', restaurantId);
    
    return new Promise((resolve) => {
      const options = {
        hostname: this.apiHost,
        path: `/restaurant/${restaurantId}/menu`, // Update with actual endpoint
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': this.apiKey,
          'X-RapidAPI-Host': this.apiHost
        }
      };

      https.get(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            if (result && result.menu) {
              console.log('✅ Menu data retrieved');
              resolve(result.menu);
            } else if (result && result.sections) {
              resolve(result.sections);
            } else {
              console.log('❌ No menu found');
              resolve(null);
            }
          } catch (e) {
            console.error('Error parsing menu:', e);
            resolve(null);
          }
        });
      }).on('error', (e) => {
        console.error('Menu request error:', e);
        resolve(null);
      });
    });
  }

  // Parse Uber Eats menu format to our app format
  parseUberEatsMenu(menuData) {
    const menuSections = [];
    
    // This will need to be adapted based on actual Uber Eats response structure
    // Common structure includes categories/sections with items
    
    if (Array.isArray(menuData)) {
      menuData.forEach(section => {
        const sectionData = {
          title: section.title || section.name || 'Menu',
          items: []
        };

        const items = section.items || section.products || section.menuItems || [];
        items.forEach(item => {
          sectionData.items.push({
            id: `uber-${item.id || Math.random().toString(36).substr(2, 9)}`,
            name: item.name || item.title || '',
            description: item.description || '',
            price: this.extractPrice(item),
            category: this.mapCategory(section.title || section.name),
            dietaryTags: this.extractDietaryTags(item),
            allergens: this.extractAllergens(item),
            imageUrl: item.imageUrl || item.image || null
          });
        });

        if (sectionData.items.length > 0) {
          menuSections.push(sectionData);
        }
      });
    } else if (typeof menuData === 'object') {
      // Handle object structure with categories as keys
      Object.entries(menuData).forEach(([category, items]) => {
        if (Array.isArray(items) && items.length > 0) {
          const sectionData = {
            title: category,
            items: []
          };

          items.forEach(item => {
            sectionData.items.push({
              id: `uber-${item.id || Math.random().toString(36).substr(2, 9)}`,
              name: item.name || item.title || '',
              description: item.description || '',
              price: this.extractPrice(item),
              category: this.mapCategory(category),
              dietaryTags: this.extractDietaryTags(item),
              allergens: this.extractAllergens(item),
              imageUrl: item.imageUrl || item.image || null
            });
          });

          menuSections.push(sectionData);
        }
      });
    }

    return menuSections;
  }

  // Extract price from various formats
  extractPrice(item) {
    if (typeof item.price === 'number') {
      return item.price;
    }
    if (typeof item.price === 'string') {
      // Remove currency symbols and convert to number
      const price = parseFloat(item.price.replace(/[^0-9.]/g, ''));
      return isNaN(price) ? 0 : price;
    }
    if (item.priceInCents) {
      return item.priceInCents / 100;
    }
    if (item.displayPrice) {
      const price = parseFloat(item.displayPrice.replace(/[^0-9.]/g, ''));
      return isNaN(price) ? 0 : price;
    }
    return 0;
  }

  // Extract dietary information
  extractDietaryTags(item) {
    const tags = [];
    const text = ((item.name || '') + ' ' + (item.description || '')).toLowerCase();
    
    // Check item properties
    if (item.vegetarian || text.includes('vegetarian')) tags.push('vegetarian');
    if (item.vegan || text.includes('vegan')) tags.push('vegan');
    if (item.glutenFree || text.includes('gluten-free') || text.includes('gluten free')) tags.push('gluten-free');
    if (item.halal || text.includes('halal')) tags.push('halal');
    if (item.kosher || text.includes('kosher')) tags.push('kosher');
    
    // Check for dietary badges/tags if present
    if (item.badges) {
      item.badges.forEach(badge => {
        const badgeText = badge.toLowerCase();
        if (badgeText.includes('vegan')) tags.push('vegan');
        if (badgeText.includes('vegetarian')) tags.push('vegetarian');
        if (badgeText.includes('gluten')) tags.push('gluten-free');
      });
    }
    
    return [...new Set(tags)]; // Remove duplicates
  }

  // Extract allergen information
  extractAllergens(item) {
    const allergens = [];
    const text = (item.description || '').toLowerCase();
    
    // Common allergen keywords
    if (text.includes('peanut')) allergens.push('peanuts');
    if (text.includes('tree nut') || text.includes('almond') || text.includes('cashew')) allergens.push('tree-nuts');
    if (text.includes('dairy') || text.includes('milk') || text.includes('cheese')) allergens.push('dairy');
    if (text.includes('egg')) allergens.push('eggs');
    if (text.includes('soy')) allergens.push('soy');
    if (text.includes('wheat') || text.includes('gluten')) allergens.push('wheat');
    if (text.includes('shellfish') || text.includes('shrimp') || text.includes('lobster')) allergens.push('shellfish');
    if (text.includes('fish')) allergens.push('fish');
    
    return [...new Set(allergens)];
  }

  // Map category names
  mapCategory(categoryName) {
    const name = (categoryName || '').toLowerCase();
    
    if (name.includes('appetizer') || name.includes('starter')) return 'appetizer';
    if (name.includes('main') || name.includes('entree')) return 'main';
    if (name.includes('dessert') || name.includes('sweet')) return 'dessert';
    if (name.includes('drink') || name.includes('beverage')) return 'beverage';
    if (name.includes('side')) return 'side';
    if (name.includes('salad')) return 'salad';
    if (name.includes('soup')) return 'soup';
    
    return 'main'; // Default
  }

  // Main extraction function
  async extractMenuFromUberEats(restaurantName, address) {
    if (!this.apiKey) {
      console.log('⚠️ API key not configured');
      return { success: false, message: 'API key not configured' };
    }

    try {
      // Search for the restaurant
      const restaurants = await this.searchRestaurant(restaurantName, address);
      
      if (!restaurants || restaurants.length === 0) {
        return { success: false, message: 'Restaurant not found on Uber Eats' };
      }

      // Get the first matching restaurant
      const restaurant = restaurants[0];
      console.log(`📍 Found: ${restaurant.name || restaurantName}`);

      // Get the menu
      const menuData = await this.getRestaurantMenu(restaurant.id || restaurant.slug);
      
      if (!menuData) {
        return { success: false, message: 'No menu data available' };
      }

      // Parse the menu
      const parsedMenu = this.parseUberEatsMenu(menuData);
      
      if (parsedMenu.length > 0) {
        const itemCount = parsedMenu.reduce((sum, section) => sum + section.items.length, 0);
        
        return {
          success: true,
          menu: parsedMenu,
          source: 'ubereats',
          itemCount: itemCount,
          restaurantInfo: {
            name: restaurant.name || restaurantName,
            address: restaurant.address || address,
            rating: restaurant.rating,
            priceRange: restaurant.priceRange,
            imageUrl: restaurant.imageUrl,
            cuisineTypes: restaurant.cuisineTypes || []
          }
        };
      }

      return { 
        success: false, 
        message: 'No menu items found' 
      };

    } catch (error) {
      console.error('Uber Eats extraction error:', error);
      return { 
        success: false, 
        message: 'Failed to extract menu from Uber Eats',
        error: error.message 
      };
    }
  }
}

module.exports = UberEatsExtractor;