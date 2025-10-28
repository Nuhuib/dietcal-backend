const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const menuScraper = require('./menuScraper');
const enhancedMenuScraper = require('./enhancedMenuScraper');
const MenuImageExtractor = require('./menuImageExtractor');
const EnhancedMenuExtractor = require('./enhancedMenuExtractor');
const ReliableMenuService = require('./reliableMenuService');
const GoogleMapsMenuExtractor = require('./googleMapsMenuExtractor');
const PerplexityMenuService = require('./perplexityMenuService');
const { getCacheInstance } = require('./menuCacheService');
const { MongoClient } = require('mongodb');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Google Places API configuration
const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || 'AIzaSyArTvMd7itRA2mTpd568DtRLfaDxo0jlEo';
const GOOGLE_PLACES_API_BASE = 'https://maps.googleapis.com/maps/api/place';

// MongoDB configuration
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = 'dietcal';
const MENU_COLLECTION = 'menus';

let db = null;
let menuCollection = null;

// Initialize MongoDB connection
async function initMongoDB() {
  try {
    const client = new MongoClient(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    await client.connect();
    console.log('✅ Connected to MongoDB');
    
    db = client.db(DB_NAME);
    menuCollection = db.collection(MENU_COLLECTION);
    
    // Create indexes for better query performance
    await menuCollection.createIndex({ placeId: 1 });
    await menuCollection.createIndex({ restaurantName: 1 });
    await menuCollection.createIndex({ source: 1 });
    await menuCollection.createIndex({ confidence: -1 });
    await menuCollection.createIndex({ lastUpdated: -1 });
    
    console.log('📊 MongoDB indexes created');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    console.log('⚠️ Running without database persistence');
  }
}

// Helper function to store menu in database
async function storeMenuInDB(menuData) {
  if (!menuCollection) return;
  
  try {
    const document = {
      ...menuData,
      lastUpdated: new Date(),
      createdAt: new Date()
    };
    
    // Upsert menu (update if exists, insert if not)
    await menuCollection.updateOne(
      { placeId: menuData.placeId },
      { 
        $set: document,
        $setOnInsert: { createdAt: new Date() }
      },
      { upsert: true }
    );
    
    console.log('💾 Menu stored in database');
  } catch (error) {
    console.error('❌ Error storing menu in DB:', error);
  }
}

// Helper function to get menu from database
async function getMenuFromDB(placeId) {
  if (!menuCollection) return null;
  
  try {
    const menu = await menuCollection.findOne(
      { placeId },
      { sort: { confidence: -1 } }
    );
    
    if (menu) {
      console.log('📦 Menu retrieved from database');
      // Check if menu is stale (older than 30 days)
      const lastUpdated = new Date(menu.lastUpdated);
      const daysSinceUpdate = (Date.now() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24);
      
      if (daysSinceUpdate > 30) {
        console.log('⚠️ Menu is stale, will fetch fresh data');
        return null;
      }
    }
    
    return menu;
  } catch (error) {
    console.error('❌ Error getting menu from DB:', error);
    return null;
  }
}

// Helper function to parse address components from Google Places
function parseAddressComponents(addressComponents) {
  if (!addressComponents) {
    return { street: '', city: '', state: '', zipCode: '', country: '' };
  }
  
  const parsed = {
    street: '',
    city: '',
    state: '',
    zipCode: '',
    country: ''
  };
  
  for (const component of addressComponents) {
    const types = component.types || [];
    
    if (types.includes('street_number')) {
      parsed.street = component.long_name + ' ' + parsed.street;
    } else if (types.includes('route')) {
      parsed.street = parsed.street + component.long_name;
    } else if (types.includes('locality')) {
      parsed.city = component.long_name;
    } else if (types.includes('administrative_area_level_1')) {
      parsed.state = component.short_name;
    } else if (types.includes('postal_code')) {
      parsed.zipCode = component.long_name;
    } else if (types.includes('country')) {
      parsed.country = component.short_name;
    }
  }
  
  parsed.street = parsed.street.trim();
  
  return parsed;
}

// Initialize MongoDB on startup
initMongoDB();

// Initialize Menu Services
const GOOGLE_CLOUD_VISION_API_KEY = process.env.GOOGLE_CLOUD_VISION_API_KEY || GOOGLE_PLACES_API_KEY;
const PERPLEXITY_API_KEY = process.env.PERPLEXITY_API_KEY;
const menuExtractor = new MenuImageExtractor(GOOGLE_PLACES_API_KEY, GOOGLE_CLOUD_VISION_API_KEY);
const enhancedExtractor = new EnhancedMenuExtractor(GOOGLE_PLACES_API_KEY, GOOGLE_CLOUD_VISION_API_KEY);
const reliableMenuService = new ReliableMenuService();
const googleMapsMenuExtractor = new GoogleMapsMenuExtractor(GOOGLE_PLACES_API_KEY, GOOGLE_CLOUD_VISION_API_KEY);
const perplexityMenuService = new PerplexityMenuService(PERPLEXITY_API_KEY);
const cacheService = getCacheInstance();

// Enable CORS for all origins
app.use(cors());
app.use(express.json());

// Add request logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', apiKeyConfigured: !!GOOGLE_PLACES_API_KEY });
});

// Geocoding endpoint
app.post('/api/geocode', async (req, res) => {
  console.log('Geocoding request received');
  
  try {
    const { address } = req.body;
    
    if (!address) {
      return res.status(400).json({
        success: false,
        error: 'Address is required'
      });
    }
    
    console.log('Geocoding address:', address);
    
    // Use Google Geocoding API
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.append('address', address);
    url.searchParams.append('key', GOOGLE_PLACES_API_KEY);
    
    const response = await fetch(url.toString());
    const data = await response.json();
    
    console.log('Geocoding API status:', data.status);
    
    if (data.status === 'OK' && data.results && data.results.length > 0) {
      const result = data.results[0];
      console.log('Found location:', result.formatted_address);
      
      res.json({
        success: true,
        location: result.geometry.location,
        formatted_address: result.formatted_address,
        place_id: result.place_id
      });
    } else {
      console.log('No results found for address');
      res.json({
        success: false,
        error: 'Location not found'
      });
    }
  } catch (error) {
    console.error('Geocoding error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Autocomplete endpoint - for both restaurants and locations
app.post('/api/autocomplete', async (req, res) => {
  console.log('Autocomplete request received');
  
  try {
    const { input, location, searchType = 'all' } = req.body;
    
    if (!input) {
      return res.status(400).json({
        success: false,
        error: 'Input is required',
        predictions: []
      });
    }
    
    console.log('Autocomplete input:', input);
    console.log('Search type:', searchType);
    
    const predictions = [];
    
    // Search for restaurants if searchType is 'all' or 'restaurant'
    if (searchType === 'all' || searchType === 'restaurant') {
      try {
        // First, try restaurant autocomplete
        const restaurantUrl = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
        restaurantUrl.searchParams.append('input', input);
        restaurantUrl.searchParams.append('types', 'establishment');
        restaurantUrl.searchParams.append('key', GOOGLE_PLACES_API_KEY);
        
        if (location && location.latitude && location.longitude) {
          restaurantUrl.searchParams.append('location', `${location.latitude},${location.longitude}`);
          restaurantUrl.searchParams.append('radius', '10000'); // 10km radius for restaurants
        }
        
        const restaurantResponse = await fetch(restaurantUrl.toString());
        const restaurantData = await restaurantResponse.json();
        
        if (restaurantData.status === 'OK' && restaurantData.predictions) {
          // Filter and mark restaurant predictions
          restaurantData.predictions.forEach(pred => {
            // Check if it's likely a restaurant based on types
            const isRestaurant = pred.types?.some(type => 
              ['restaurant', 'food', 'cafe', 'meal_delivery', 'meal_takeaway', 'bakery', 'bar'].includes(type)
            );
            
            if (isRestaurant || pred.description.toLowerCase().includes('restaurant')) {
              predictions.push({
                ...pred,
                isRestaurant: true,
                type: 'restaurant',
                icon: '🍽️'
              });
            }
          });
        }
      } catch (error) {
        console.log('Restaurant autocomplete error:', error.message);
      }
    }
    
    // Search for locations if searchType is 'all' or 'location'
    if (searchType === 'all' || searchType === 'location') {
      try {
        const locationUrl = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
        locationUrl.searchParams.append('input', input);
        locationUrl.searchParams.append('types', '(regions)'); // Cities and regions
        locationUrl.searchParams.append('key', GOOGLE_PLACES_API_KEY);
        
        if (location && location.latitude && location.longitude) {
          locationUrl.searchParams.append('location', `${location.latitude},${location.longitude}`);
          locationUrl.searchParams.append('radius', '50000'); // 50km radius for locations
        }
        
        const locationResponse = await fetch(locationUrl.toString());
        const locationData = await locationResponse.json();
        
        if (locationData.status === 'OK' && locationData.predictions) {
          // Add location predictions (avoid duplicates)
          locationData.predictions.forEach(pred => {
            if (!predictions.some(p => p.place_id === pred.place_id)) {
              predictions.push({
                ...pred,
                isRestaurant: false,
                type: 'location',
                icon: '📍'
              });
            }
          });
        }
      } catch (error) {
        console.log('Location autocomplete error:', error.message);
      }
    }
    
    // Sort predictions: restaurants first, then by relevance
    predictions.sort((a, b) => {
      if (a.isRestaurant && !b.isRestaurant) return -1;
      if (!a.isRestaurant && b.isRestaurant) return 1;
      return 0;
    });
    
    console.log(`Found ${predictions.length} predictions (${predictions.filter(p => p.isRestaurant).length} restaurants)`);
    
    res.json({
      success: true,
      predictions: predictions.slice(0, 8) // Return top 8 suggestions
    });
  } catch (error) {
    console.error('Autocomplete error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      predictions: []
    });
  }
});

// Search restaurants endpoint
app.post('/api/search-restaurants', async (req, res) => {
  console.log('Search restaurants request received');
  
  try {
    const {
      location,
      radius = 5000,
      keywords = ['restaurant'],
      type = 'restaurant',
      openNow = false
    } = req.body;

    console.log('Request params:', { location, radius, keywords: keywords.length });

    if (!location || !location.latitude || !location.longitude) {
      console.log('Invalid location provided');
      return res.status(400).json({
        success: false,
        error: 'Location is required',
        results: []
      });
    }

    // Search for restaurants with each keyword
    const allResults = [];
    const seenPlaceIds = new Set();

    // Limit keywords to prevent too many API calls
    const limitedKeywords = keywords.slice(0, 3);
    console.log(`Searching for ${limitedKeywords.length} keywords:`, limitedKeywords);

    for (const keyword of limitedKeywords) {
      try {
        console.log(`Searching for: "${keyword}"`);
        
        const url = new URL(`${GOOGLE_PLACES_API_BASE}/nearbysearch/json`);
        url.searchParams.append('location', `${location.latitude},${location.longitude}`);
        url.searchParams.append('radius', radius.toString());
        url.searchParams.append('type', type);
        url.searchParams.append('keyword', keyword);
        url.searchParams.append('key', GOOGLE_PLACES_API_KEY);
        
        if (openNow) {
          url.searchParams.append('opennow', 'true');
        }

        // Add timeout to prevent hanging
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000); // 8 second timeout
        
        const response = await fetch(url.toString(), {
          signal: controller.signal
        });
        clearTimeout(timeout);
        
        const data = await response.json();
        console.log(`Google Places API status for "${keyword}": ${data.status}`);

        if (data.status === 'OK' && data.results) {
          console.log(`Found ${data.results.length} results for "${keyword}"`);
          
          // Add unique results
          data.results.forEach(place => {
            if (!seenPlaceIds.has(place.place_id)) {
              seenPlaceIds.add(place.place_id);
              allResults.push({
                place_id: place.place_id,
                name: place.name,
                formatted_address: place.vicinity || place.formatted_address,
                geometry: place.geometry,
                rating: place.rating,
                user_ratings_total: place.user_ratings_total,
                price_level: place.price_level,
                opening_hours: place.opening_hours,
                photos: place.photos,
                types: place.types
              });
            }
          });
        } else if (data.status === 'ZERO_RESULTS') {
          console.log(`No results found for "${keyword}"`);
        } else {
          console.error(`Google Places API error for "${keyword}": ${data.status}`);
          if (data.error_message) {
            console.error('Error message:', data.error_message);
          }
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          console.error(`Request timeout for keyword "${keyword}"`);
        } else {
          console.error(`Error searching for keyword "${keyword}":`, error.message);
        }
      }
    }

    // Sort by rating and limit results
    const sortedResults = allResults
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 20);

    console.log(`Returning ${sortedResults.length} total unique restaurants`);

    res.json({
      success: true,
      results: sortedResults,
      totalFound: allResults.length
    });

  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      results: []
    });
  }
});

// Search for restaurants by name/query
app.post('/api/search-restaurant', async (req, res) => {
  console.log('Restaurant search request received');
  
  try {
    const { query, location } = req.body;
    
    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Query is required'
      });
    }
    
    console.log('Searching for restaurants matching:', query);
    
    // Build the text search URL
    const url = new URL(`${GOOGLE_PLACES_API_BASE}/textsearch/json`);
    url.searchParams.append('query', `${query} restaurant`);
    url.searchParams.append('type', 'restaurant');
    
    // If location is provided, bias results to that area
    if (location && location.latitude && location.longitude) {
      url.searchParams.append('location', `${location.latitude},${location.longitude}`);
      url.searchParams.append('radius', '10000'); // 10km radius
    }
    
    url.searchParams.append('key', GOOGLE_PLACES_API_KEY);
    
    const response = await fetch(url.toString());
    const data = await response.json();
    
    console.log('Text search API status:', data.status);
    console.log(`Found ${data.results?.length || 0} restaurants`);
    
    if (data.status === 'OK' && data.results && data.results.length > 0) {
      // Return all matching restaurants (up to 10)
      const restaurants = data.results.slice(0, 10).map(place => ({
        place_id: place.place_id,
        name: place.name,
        address: place.formatted_address,
        location: {
          lat: place.geometry.location.lat,
          lng: place.geometry.location.lng
        },
        rating: place.rating,
        price_level: place.price_level,
        types: place.types,
        photos: place.photos,
        opening_hours: place.opening_hours
      }));
      
      res.json({
        success: true,
        restaurants: restaurants,
        totalFound: data.results.length,
        message: `Found ${restaurants.length} restaurants matching "${query}"`
      });
    } else if (data.status === 'ZERO_RESULTS') {
      res.json({
        success: false,
        restaurants: [],
        message: `No restaurants found matching "${query}"`
      });
    } else {
      console.error('Google Places API error:', data.status);
      res.json({
        success: false,
        error: data.status,
        message: 'Failed to search restaurants'
      });
    }
  } catch (error) {
    console.error('Restaurant search error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get place details endpoint
app.post('/api/place-details', async (req, res) => {
  console.log('Place details request received');
  
  try {
    const { placeId } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    console.log('Fetching details for place:', placeId);
    
    const url = new URL(`${GOOGLE_PLACES_API_BASE}/details/json`);
    url.searchParams.append('place_id', placeId);
    url.searchParams.append('fields', 'name,geometry,formatted_address,address_components,editorial_summary,price_level,website,formatted_phone_number,url,rating,user_ratings_total,photos,opening_hours,types');
    url.searchParams.append('key', GOOGLE_PLACES_API_KEY);
    
    const response = await fetch(url.toString());
    const data = await response.json();
    
    console.log('Place details API status:', data.status);
    
    if (data.status === 'OK' && data.result) {
      // Parse address components
      const addressParsed = parseAddressComponents(data.result.address_components);
      
      // Add parsed address to the result
      const enrichedDetails = {
        ...data.result,
        parsed_address: addressParsed
      };
      
      res.json({
        success: true,
        details: enrichedDetails
      });
    } else {
      res.json({
        success: false,
        error: data.status
      });
    }
  } catch (error) {
    console.error('Place details error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Extract menu endpoint
app.post('/api/extract-menu', async (req, res) => {
  console.log('Extract menu request received');
  
  try {
    const { websiteUrl, restaurantName, placeId } = req.body;
    
    if (!websiteUrl && !placeId) {
      return res.status(400).json({
        success: false,
        error: 'Website URL or Place ID is required',
        menu: null
      });
    }
    
    console.log(`Extracting menu for: ${restaurantName}`);
    console.log(`Website: ${websiteUrl}`);
    console.log(`Place ID: ${placeId}`);
    
    let scrapedItems = null;
    let menuHints = [];
    
    // Try to get menu hints from Google Place details and reviews
    if (placeId) {
      try {
        const url = new URL(`${GOOGLE_PLACES_API_BASE}/details/json`);
        url.searchParams.append('place_id', placeId);
        url.searchParams.append('fields', 'reviews,editorial_summary');
        url.searchParams.append('key', GOOGLE_PLACES_API_KEY);
        
        const response = await fetch(url.toString());
        const data = await response.json();
        
        if (data.status === 'OK' && data.result) {
          // Extract menu mentions from reviews
          if (data.result.reviews) {
            menuHints = menuScraper.extractMenuFromReviews(data.result.reviews);
            console.log(`Found ${menuHints.length} menu hints from reviews`);
          }
        }
      } catch (error) {
        console.log('Could not fetch place details for menu hints:', error.message);
      }
    }
    
    // Try enhanced extraction from website
    if (websiteUrl) {
      // First try enhanced scraper
      const enhancedItems = await enhancedMenuScraper.extractMenu(websiteUrl, restaurantName, {
        placeId,
        reviews: data.result?.reviews || [],
        useProxy: false // Would need API key for proxy service
      });
      
      if (enhancedItems && enhancedItems.length > 0) {
        scrapedItems = enhancedItems;
      } else {
        // Fallback to original scraper
        scrapedItems = await menuScraper.extractMenu(websiteUrl, restaurantName);
      }
    }
    
    // Combine scraped items with review hints
    if (!scrapedItems || scrapedItems.length === 0) {
      scrapedItems = menuHints;
    } else if (menuHints.length > 0) {
      // Merge hints with scraped items
      const existingNames = new Set(scrapedItems.map(item => item.name.toLowerCase()));
      menuHints.forEach(hint => {
        if (!existingNames.has(hint.name.toLowerCase())) {
          scrapedItems.push(hint);
        }
      });
    }
    
    if (scrapedItems && scrapedItems.length > 0) {
      // Format menu for app
      let formattedMenu;
      if (scrapedItems[0] && scrapedItems[0].fromReviews) {
        // Use enhanced formatter for review-based items
        formattedMenu = enhancedMenuScraper.formatForApp(scrapedItems);
      } else {
        formattedMenu = menuScraper.formatMenuForApp ? 
          menuScraper.formatMenuForApp(scrapedItems) :
          enhancedMenuScraper.formatForApp(scrapedItems);
      }
      
      console.log(`✅ Successfully extracted ${scrapedItems.length} menu items`);
      
      res.json({
        success: true,
        menu: formattedMenu,
        itemCount: scrapedItems.length,
        source: websiteUrl ? 'website' : 'reviews',
        extractedAt: new Date().toISOString()
      });
    } else {
      console.log('❌ No menu found');
      res.json({
        success: false,
        menu: null,
        source: 'none',
        message: 'Could not extract menu'
      });
    }
  } catch (error) {
    console.error('Menu extraction error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      menu: null
    });
  }
});

// Menu extraction endpoints
app.post('/api/restaurant-menu-photos', async (req, res) => {
  console.log('Menu photos request received');
  
  try {
    const { placeId } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    const result = await menuExtractor.getRestaurantPhotos(placeId);
    res.json(result);
    
  } catch (error) {
    console.error('Error getting menu photos:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/extract-menu-text', async (req, res) => {
  console.log('Menu text extraction request received');
  
  try {
    const { photoReference } = req.body;
    
    if (!photoReference) {
      return res.status(400).json({
        success: false,
        error: 'Photo reference is required'
      });
    }
    
    // Get photo URL and download image
    const photoUrl = menuExtractor.getPhotoUrl(photoReference);
    const imageBuffer = await menuExtractor.downloadAndOptimizeImage(photoUrl);
    
    // Extract text using OCR
    const textResult = await menuExtractor.extractTextFromImage(imageBuffer);
    
    if (textResult.success && textResult.text) {
      // Parse menu text
      const menuItems = menuExtractor.parseMenuText(textResult.text);
      
      res.json({
        success: true,
        text: textResult.text,
        confidence: textResult.confidence,
        menuItems
      });
    } else {
      res.json(textResult);
    }
    
  } catch (error) {
    console.error('Error extracting menu text:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/process-restaurant-menu', async (req, res) => {
  console.log('Full menu processing request received');
  
  try {
    const { placeId } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    console.log('Processing menu for place:', placeId);
    
    // Run the complete extraction pipeline
    const result = await menuExtractor.extractMenuFromRestaurant(placeId);
    
    // Format successful results for the app
    if (result.success) {
      console.log(`Successfully extracted ${result.totalItemsExtracted} menu items`);
      
      // Add source field to match app expectations
      const response = {
        ...result,
        source: 'ocr', // Indicate this came from photo OCR
        itemCount: result.totalItemsExtracted
      };
      
      // Log extraction details
      if (result.isMockData) {
        console.log('⚠️ Using mock data (Vision API billing not enabled)');
      } else {
        console.log(`✅ Real OCR extraction from ${result.photosProcessed} photos`);
      }
      
      res.json(response);
    } else {
      // Return failure response
      res.json({
        success: false,
        error: result.error || result.message || 'Failed to extract menu',
        menu: null,
        source: 'none'
      });
    }
    
  } catch (error) {
    console.error('Error processing restaurant menu:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      menu: null,
      source: 'none'
    });
  }
});

// Enhanced menu extraction endpoint with multiple strategies
app.post('/api/extract-menu-enhanced', async (req, res) => {
  console.log('Enhanced menu extraction request received');
  
  try {
    const { placeId, strategies } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    console.log(`Processing enhanced menu extraction for: ${placeId}`);
    console.log(`Strategies: ${strategies || 'all'}`);
    
    // Use enhanced extractor with multiple fallback strategies
    const result = await enhancedExtractor.extractMenu(placeId, {
      strategies: strategies || ['ocr', 'website', 'search']
    });
    
    console.log(`Extraction completed. Success: ${result.success}`);
    console.log(`Sources used: ${result.sources.join(', ')}`);
    console.log(`Total items extracted: ${result.totalItems}`);
    
    res.json(result);
    
  } catch (error) {
    console.error('Error in enhanced menu extraction:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Perplexity AI Menu Extraction endpoint
app.post('/api/menu/perplexity', async (req, res) => {
  console.log('🤖 Perplexity menu extraction request received');
  
  try {
    const { placeId, restaurantName, location, website, cuisineType } = req.body;
    
    if (!restaurantName || !placeId) {
      return res.status(400).json({
        success: false,
        error: 'Restaurant name and place ID are required',
        menu: []
      });
    }
    
    console.log(`🍽️ Fetching menu for: ${restaurantName} (${placeId})`);
    
    // First check database for stored menu
    const dbMenu = await getMenuFromDB(placeId);
    if (dbMenu && dbMenu.confidence > 0.7) {
      console.log('✅ Using menu from database');
      return res.json({
        success: true,
        source: dbMenu.source || 'database',
        confidence: dbMenu.confidence,
        menu: dbMenu.menu,
        itemCount: dbMenu.totalItems || dbMenu.itemCount,
        fromCache: 'database'
      });
    }
    
    // Check if Perplexity API key is configured
    if (!PERPLEXITY_API_KEY) {
      console.error('❌ Perplexity API key not configured');
      return res.status(500).json({
        success: false,
        error: 'Perplexity API not configured',
        menu: []
      });
    }
    
    // Prepare restaurant data
    const restaurantData = {
      name: restaurantName,
      placeId,
      location: location || {},
      website: website || null,
      cuisineType: cuisineType || []
    };
    
    // Try to get menu with caching
    const menuData = await perplexityMenuService.getMenuWithCache(restaurantData, cacheService);
    
    if (menuData.success && menuData.confidence > 0.3) {
      console.log(`✅ Successfully extracted menu with confidence: ${(menuData.confidence * 100).toFixed(0)}%`);
      
      // Store in database for future use
      await storeMenuInDB({
        placeId,
        restaurantName,
        source: menuData.source,
        confidence: menuData.confidence,
        menu: menuData.menu,
        totalItems: menuData.totalItems,
        metadata: menuData.metadata
      });
      
      // Convert to app-friendly format
      const formattedMenu = convertPerplexityMenuToAppFormat(menuData.menu);
      
      res.json({
        success: true,
        source: 'perplexity',
        confidence: menuData.confidence,
        menu: formattedMenu,
        itemCount: menuData.totalItems,
        metadata: menuData.metadata,
        cacheStatus: cacheService.getStats()
      });
    } else {
      console.log(`⚠️ Low confidence or failed extraction: ${(menuData.confidence * 100).toFixed(0)}%`);
      res.json({
        success: false,
        source: 'perplexity',
        confidence: menuData.confidence,
        menu: [],
        itemCount: 0,
        error: menuData.error || 'Unable to extract menu with high confidence',
        cacheStatus: cacheService.getStats()
      });
    }
    
  } catch (error) {
    console.error('❌ Error in Perplexity menu extraction:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      menu: []
    });
  }
});

// Helper function to convert Perplexity menu format to app format
function convertPerplexityMenuToAppFormat(perplexityMenu) {
  const sections = [];
  
  const categoryIcons = {
    'appetizers': '🥗',
    'starters': '🥗',
    'soups': '🍲',
    'salads': '🥗',
    'mains': '🍽️',
    'main courses': '🍽️',
    'entrees': '🍽️',
    'burgers': '🍔',
    'pizza': '🍕',
    'pasta': '🍝',
    'tacos': '🌮',
    'desserts': '🍰',
    'beverages': '🥤',
    'drinks': '🥤',
    'coffee': '☕',
    'sides': '🍟',
    'breakfast': '🍳',
    'lunch': '🥪',
    'dinner': '🍽️'
  };
  
  for (const [category, items] of Object.entries(perplexityMenu)) {
    if (Array.isArray(items) && items.length > 0) {
      const categoryLower = category.toLowerCase();
      const icon = categoryIcons[categoryLower] || '';
      const title = icon ? `${icon} ${category}` : category;
      
      const formattedItems = items.map(item => ({
        id: `menu-${Math.random().toString(36).substr(2, 9)}`,
        name: item.name || 'Menu Item',
        description: item.description || '',
        price: typeof item.price === 'number' ? item.price.toFixed(2) : '0.00',
        category: categoryLower.includes('dessert') ? 'dessert' :
                  categoryLower.includes('appetizer') || categoryLower.includes('starter') ? 'appetizer' :
                  categoryLower.includes('beverage') || categoryLower.includes('drink') ? 'beverage' :
                  categoryLower.includes('side') ? 'side' : 'main',
        dietaryTags: item.dietary || [],
        allergens: item.allergens || [],
        isVegetarian: item.dietary?.includes('vegetarian') || false,
        isVegan: item.dietary?.includes('vegan') || false,
        isGlutenFree: item.dietary?.includes('gluten-free') || false,
        isDairyFree: item.dietary?.includes('dairy-free') || false,
        isHalal: item.dietary?.includes('halal') || false,
        isKosher: item.dietary?.includes('kosher') || false
      }));
      
      sections.push({
        title,
        items: formattedItems
      });
    }
  }
  
  return sections;
}

// Cache management endpoints
app.get('/api/cache/stats', (req, res) => {
  res.json({
    success: true,
    stats: cacheService.getStats(),
    keys: cacheService.getKeys().length
  });
});

app.delete('/api/cache/clear', (req, res) => {
  cacheService.clear();
  res.json({
    success: true,
    message: 'Cache cleared successfully'
  });
});

app.delete('/api/cache/restaurant/:placeId', (req, res) => {
  const { placeId } = req.params;
  const deleted = cacheService.delete(`perplexity_menu_${placeId}`);
  res.json({
    success: deleted,
    message: deleted ? 'Restaurant cache cleared' : 'No cache found for restaurant'
  });
});

// Download and save a photo for inspection
app.post('/api/download-google-photo', async (req, res) => {
  console.log('Download Google Photo request received');
  
  try {
    const { placeId, photoIndex = 0 } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    // Get photos
    const detailsUrl = `${GOOGLE_PLACES_API_BASE}/details/json`;
    const response = await fetch(detailsUrl + `?place_id=${placeId}&fields=photos,name&key=${GOOGLE_PLACES_API_KEY}`);
    const data = await response.json();
    
    if (data.status === 'OK' && data.result && data.result.photos && data.result.photos.length > photoIndex) {
      const photo = data.result.photos[photoIndex];
      const photoUrl = `${GOOGLE_PLACES_API_BASE}/photo?maxwidth=1600&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
      
      // Download the photo
      const photoResponse = await fetch(photoUrl);
      const buffer = await photoResponse.buffer();
      
      // Save to file
      const fs = require('fs');
      const path = require('path');
      const filename = `photo_${placeId}_${photoIndex}.jpg`;
      const filepath = path.join(__dirname, filename);
      fs.writeFileSync(filepath, buffer);
      
      console.log(`Photo saved to ${filepath}`);
      
      res.json({
        success: true,
        message: `Photo saved as ${filename}`,
        filepath: filepath,
        dimensions: `${photo.width}x${photo.height}`,
        attributions: photo.html_attributions
      });
    } else {
      res.json({
        success: false,
        message: 'Photo not found'
      });
    }
  } catch (error) {
    console.error('Error downloading photo:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Test endpoint to check available photos
app.post('/api/test-google-photos', async (req, res) => {
  console.log('Test Google Photos request received');
  
  try {
    const { placeId } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    // Get photos directly
    const detailsUrl = `${GOOGLE_PLACES_API_BASE}/details/json`;
    const response = await fetch(detailsUrl + `?place_id=${placeId}&fields=photos,name&key=${GOOGLE_PLACES_API_KEY}`);
    const data = await response.json();
    
    console.log(`Photos API status: ${data.status}`);
    
    if (data.status === 'OK' && data.result) {
      const photos = data.result.photos || [];
      console.log(`Found ${photos.length} photos for ${data.result.name}`);
      
      // Log photo details
      photos.slice(0, 5).forEach((photo, index) => {
        console.log(`Photo ${index + 1}: ${photo.width}x${photo.height}, Attributions: ${photo.html_attributions ? photo.html_attributions.length : 0}`);
      });
      
      res.json({
        success: true,
        restaurantName: data.result.name,
        totalPhotos: photos.length,
        samplePhotos: photos.slice(0, 5).map(p => ({
          width: p.width,
          height: p.height,
          reference: p.photo_reference?.substring(0, 20) + '...',
          hasAttributions: !!p.html_attributions
        }))
      });
    } else {
      res.json({
        success: false,
        status: data.status,
        message: data.error_message || 'No photos found'
      });
    }
  } catch (error) {
    console.error('Error testing Google Photos:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Google Maps menu photo extraction endpoint
app.post('/api/extract-google-maps-menu', async (req, res) => {
  console.log('Google Maps menu extraction request received');
  
  try {
    const { placeId, restaurantName } = req.body;
    
    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }
    
    console.log(`Extracting menu from Google Maps photos for: ${restaurantName || placeId}`);
    
    // Pass restaurant name to extractor for better menu selection
    const result = await googleMapsMenuExtractor.extractMenuFromGoogleMaps(placeId, restaurantName);
    
    if (result.success) {
      console.log(`✅ Successfully extracted ${result.totalItems} menu items`);
      console.log(`📊 Confidence: ${(result.confidence * 100).toFixed(1)}%`);
      console.log(`📷 Processed ${result.photosProcessed} photos`);
      console.log(`🏷️ Source: ${result.source}`);
    } else {
      console.log(`❌ Failed to extract menu: ${result.message}`);
    }
    
    res.json(result);
    
  } catch (error) {
    console.error('Error in Google Maps menu extraction:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      menu: {}
    });
  }
});

// Get menu photos from Google Maps
app.post('/api/get-menu-photos', async (req, res) => {
  console.log('[' + new Date().toISOString() + '] POST /api/get-menu-photos');
  console.log('Get menu photos request received');
  
  try {
    const { placeId } = req.body;
    
    if (!placeId) {
      console.log('❌ Missing placeId parameter');
      return res.status(400).json({ 
        success: false, 
        message: 'Missing placeId parameter' 
      });
    }
    
    console.log(`Fetching menu photos for place: ${placeId}`);
    
    // Use the Google Maps menu extractor to get menu photos
    const photosResult = await googleMapsMenuExtractor.getMenuPhotos(placeId);
    
    if (photosResult.success) {
      // Convert photo references to actual URLs
      const photoUrls = photosResult.photos.map(photo => ({
        url: `https://maps.googleapis.com/maps/api/place/photo?maxwidth=1600&photo_reference=${photo.reference}&key=${GOOGLE_PLACES_API_KEY}`,
        isMenu: photo.isMenu || false,
        confidence: photo.confidence || 0,
        width: photo.width,
        height: photo.height
      }));
      
      console.log(`✅ Found ${photoUrls.length} menu photos`);
      console.log(`📊 ${photoUrls.filter(p => p.isMenu).length} confirmed menu photos`);
      
      res.json({
        success: true,
        restaurantName: photosResult.restaurantName,
        photos: photoUrls,
        totalPhotos: photoUrls.length,
        confirmedMenuPhotos: photoUrls.filter(p => p.isMenu).length
      });
    } else {
      console.log(`❌ Failed to get menu photos: ${photosResult.message}`);
      res.status(404).json({
        success: false,
        message: photosResult.message || 'No photos found',
        photos: []
      });
    }
  } catch (error) {
    console.error('Get menu photos error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get menu photos',
      error: error.message,
      photos: []
    });
  }
});

// Reliable menu extraction endpoint
app.post('/api/get-reliable-menu', async (req, res) => {
  console.log('Reliable menu extraction request received');
  
  try {
    const { restaurantName, placeId, website, location, cuisineType } = req.body;
    
    if (!restaurantName) {
      return res.status(400).json({
        success: false,
        error: 'Restaurant name is required'
      });
    }
    
    console.log(`Getting reliable menu for: ${restaurantName}`);
    
    // Get menu using reliable sources
    const result = await reliableMenuService.getMenu(restaurantName, placeId, {
      website,
      location,
      cuisineType
    });
    
    console.log(`Menu extraction completed. Source: ${result.source}`);
    console.log(`Confidence: ${(result.confidence * 100).toFixed(0)}%`);
    
    res.json(result);
    
  } catch (error) {
    console.error('Error in reliable menu extraction:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      menu: {}
    });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    results: []
  });
});

// Start server with IPv4 binding
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on http://0.0.0.0:${PORT}`);
  console.log(`📍 Google Places API Key: ${GOOGLE_PLACES_API_KEY ? 'Configured' : 'Not configured'}`);
  console.log(`👁️ Google Cloud Vision API Key: ${GOOGLE_CLOUD_VISION_API_KEY ? 'Configured' : 'Not configured'}`);
  console.log(`🌐 Server is ready to accept requests`);
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, closing server...');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});