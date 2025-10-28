// Documenu API integration for extracting real restaurant menus
// API Documentation: https://rapidapi.com/restaurantmenus/api/documenu

const https = require('https');

class DocumenuExtractor {
  constructor(apiKey) {
    this.apiKey = apiKey || process.env.RAPIDAPI_KEY || '';
    this.apiHost = 'documenu.p.rapidapi.com';
  }

  // Search for a restaurant by name and location
  async searchRestaurant(restaurantName, address) {
    console.log('🔍 Searching Documenu for:', restaurantName, 'at', address);
    
    return new Promise((resolve) => {
      const postData = JSON.stringify({
        restaurant_name: restaurantName,
        address: address,
        exact: false,
        size: 5 // Get top 5 matches
      });

      const options = {
        hostname: this.apiHost,
        path: '/restaurants/search/fields',
        method: 'POST',
        headers: {
          'X-RapidAPI-Key': this.apiKey,
          'X-RapidAPI-Host': this.apiHost,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            if (result.data && result.data.length > 0) {
              console.log(`✅ Found ${result.data.length} restaurants in Documenu`);
              resolve(result.data);
            } else {
              console.log('❌ No restaurants found in Documenu');
              resolve(null);
            }
          } catch (e) {
            console.error('Error parsing Documenu response:', e);
            resolve(null);
          }
        });
      });

      req.on('error', (e) => {
        console.error('Documenu search error:', e);
        resolve(null);
      });

      req.write(postData);
      req.end();
    });
  }

  // Get restaurant details by Documenu ID
  async getRestaurantDetails(restaurantId) {
    console.log('📋 Getting restaurant details from Documenu:', restaurantId);
    
    return new Promise((resolve) => {
      const options = {
        hostname: this.apiHost,
        path: `/restaurant/${restaurantId}`,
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
            if (result.result) {
              console.log('✅ Got restaurant details from Documenu');
              resolve(result.result);
            } else {
              console.log('❌ No details found in Documenu');
              resolve(null);
            }
          } catch (e) {
            console.error('Error parsing Documenu details:', e);
            resolve(null);
          }
        });
      }).on('error', (e) => {
        console.error('Documenu details error:', e);
        resolve(null);
      });
    });
  }

  // Parse Documenu menu format to our app format
  parseDocumenuMenu(menus) {
    if (!menus || menus.length === 0) {
      return [];
    }

    const menuSections = [];
    
    // Documenu menus are structured with menu_sections
    menus.forEach(menu => {
      if (menu.menu_sections && menu.menu_sections.length > 0) {
        menu.menu_sections.forEach(section => {
          const sectionData = {
            title: section.section_name || 'Menu',
            items: []
          };

          if (section.menu_items && section.menu_items.length > 0) {
            section.menu_items.forEach(item => {
              sectionData.items.push({
                name: item.name || '',
                description: item.description || '',
                price: item.price ? parseFloat(item.price) : 0,
                dietary: this.extractDietaryInfo(item),
                calories: item.calories || null
              });
            });
          }

          if (sectionData.items.length > 0) {
            menuSections.push(sectionData);
          }
        });
      }
    });

    return menuSections;
  }

  // Extract dietary information from item data
  extractDietaryInfo(item) {
    const dietary = [];
    const description = (item.description || '').toLowerCase();
    const name = (item.name || '').toLowerCase();
    const combined = name + ' ' + description;

    if (combined.includes('vegan')) dietary.push('vegan');
    if (combined.includes('vegetarian')) dietary.push('vegetarian');
    if (combined.includes('gluten-free') || combined.includes('gluten free')) dietary.push('gluten-free');
    if (combined.includes('dairy-free') || combined.includes('dairy free')) dietary.push('dairy-free');
    if (combined.includes('halal')) dietary.push('halal');
    if (combined.includes('kosher')) dietary.push('kosher');

    return dietary;
  }

  // Main extraction function
  async extractMenuFromDocumenu(restaurantName, address) {
    if (!this.apiKey) {
      console.log('⚠️ Documenu API key not configured');
      return { success: false, message: 'API key not configured' };
    }

    try {
      // Search for the restaurant
      const restaurants = await this.searchRestaurant(restaurantName, address);
      
      if (!restaurants || restaurants.length === 0) {
        return { success: false, message: 'Restaurant not found in Documenu' };
      }

      // Get the first matching restaurant
      const restaurant = restaurants[0];
      console.log(`📍 Found: ${restaurant.restaurant_name} at ${restaurant.address.formatted}`);

      // Check if menus are already included in search results
      let menuData = null;
      if (restaurant.menus && restaurant.menus.length > 0) {
        console.log('📋 Menu data included in search results');
        menuData = restaurant.menus;
      } else if (restaurant.restaurant_id) {
        // Fetch detailed restaurant data if menus not included
        console.log('📋 Fetching detailed menu data...');
        const details = await this.getRestaurantDetails(restaurant.restaurant_id);
        if (details && details.menus) {
          menuData = details.menus;
        }
      }

      if (menuData && menuData.length > 0) {
        const parsedMenu = this.parseDocumenuMenu(menuData);
        
        if (parsedMenu.length > 0) {
          const itemCount = parsedMenu.reduce((sum, section) => sum + section.items.length, 0);
          
          return {
            success: true,
            menu: parsedMenu,
            source: 'documenu',
            itemCount: itemCount,
            restaurantInfo: {
              name: restaurant.restaurant_name,
              address: restaurant.address.formatted,
              cuisines: restaurant.cuisines || [],
              price_range: restaurant.price_range,
              phone: restaurant.restaurant_phone
            }
          };
        }
      }

      return { 
        success: false, 
        message: 'No menu data available in Documenu' 
      };

    } catch (error) {
      console.error('Documenu extraction error:', error);
      return { 
        success: false, 
        message: 'Failed to extract menu from Documenu',
        error: error.message 
      };
    }
  }

  // Alternative: Search by location (lat/lng)
  async searchByLocation(lat, lng, restaurantName, radius = 1) {
    console.log(`🌍 Searching Documenu near ${lat}, ${lng} for ${restaurantName}`);
    
    return new Promise((resolve) => {
      const params = new URLSearchParams({
        lat: lat,
        lon: lng,
        distance: radius,
        restaurant_name: restaurantName,
        size: 10
      });

      const options = {
        hostname: this.apiHost,
        path: `/restaurants/search/geo?${params}`,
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
            if (result.data && result.data.length > 0) {
              console.log(`✅ Found ${result.data.length} restaurants near location`);
              resolve(result.data);
            } else {
              console.log('❌ No restaurants found near location');
              resolve(null);
            }
          } catch (e) {
            console.error('Error parsing location search:', e);
            resolve(null);
          }
        });
      }).on('error', (e) => {
        console.error('Location search error:', e);
        resolve(null);
      });
    });
  }
}

module.exports = DocumenuExtractor;