const http = require('http');
const https = require('https');
const url = require('url');
const querystring = require('querystring');
require('dotenv').config(); // Load environment variables
const ocrExtractor = require('./ocrMenuExtractor');
const intelligentGenerator = require('./intelligentMenuGenerator');
const toastExtractor = require('./toastMenuExtractor');
const DocumenuExtractor = require('./documenuExtractor');

// Configuration
const PORT = 3001;
const GOOGLE_API_KEY = 'AIzaSyArTvMd7itRA2mTpd568DtRLfaDxo0jlEo';
const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY || ''; // Loaded from .env file

// Initialize Documenu extractor
const documenuExtractor = new DocumenuExtractor(RAPIDAPI_KEY);

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json'
};

// Simple HTML parser for menu extraction
function extractMenuFromHTML(html) {
  const items = [];
  
  // Look for price patterns
  const pricePatterns = [
    /([A-Z][^$]*?)\s*\$(\d+(?:\.\d{2})?)/g,
    /\$(\d+(?:\.\d{2})?)\s*([A-Z][^$]+)/g,
  ];
  
  pricePatterns.forEach(pattern => {
    let match;
    while ((match = pattern.exec(html)) !== null) {
      const name = match[1] || match[2];
      const price = parseFloat(match[2] || match[1]);
      
      if (name && price > 0 && price < 500) {
        const cleanName = name.trim().replace(/\s+/g, ' ').slice(0, 50);
        if (cleanName.length > 2) {
          items.push({
            name: cleanName,
            price: price,
            description: '',
            category: guessCategory(cleanName)
          });
        }
      }
    }
  });
  
  // Remove duplicates
  const seen = new Set();
  const unique = [];
  items.forEach(item => {
    const key = item.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  });
  
  return unique.slice(0, 50);
}

function guessCategory(name) {
  const lower = name.toLowerCase();
  if (/appetizer|starter|wings|nachos/.test(lower)) return 'Appetizers';
  if (/salad|soup/.test(lower)) return 'Salads & Soups';
  if (/burger|sandwich|wrap/.test(lower)) return 'Sandwiches';
  if (/pizza/.test(lower)) return 'Pizza';
  if (/pasta|spaghetti/.test(lower)) return 'Pasta';
  if (/steak|ribeye/.test(lower)) return 'Steaks';
  if (/seafood|fish|salmon|shrimp/.test(lower)) return 'Seafood';
  if (/chicken/.test(lower)) return 'Poultry';
  if (/dessert|cake|ice cream/.test(lower)) return 'Desserts';
  if (/coffee|tea|juice|soda|beer|wine/.test(lower)) return 'Beverages';
  if (/side|fries/.test(lower)) return 'Sides';
  return 'Main Courses';
}

function formatMenuForApp(items) {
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
      category: category === 'Appetizers' ? 'appetizer' : 
               category === 'Desserts' ? 'dessert' :
               category === 'Beverages' ? 'beverage' :
               category === 'Sides' ? 'side' : 'main',
      dietaryTags: [],
      allergens: []
    });
  });
  
  const sections = [];
  Object.entries(categorized).forEach(([category, items]) => {
    sections.push({ title: category, items });
  });
  
  return sections;
}

// Fetch URL with redirects
function fetchURL(urlStr, callback) {
  const parsedUrl = url.parse(urlStr);
  const protocol = parsedUrl.protocol === 'https:' ? https : http;
  
  const options = {
    hostname: parsedUrl.hostname,
    path: parsedUrl.path,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
    }
  };
  
  protocol.get(options, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      // Follow redirect
      const newUrl = url.resolve(urlStr, res.headers.location);
      console.log('Following redirect to:', newUrl);
      fetchURL(newUrl, callback);
    } else {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => callback(null, data));
    }
  }).on('error', callback);
}

// Request handler
function handleRequest(req, res) {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(200, corsHeaders);
    res.end();
    return;
  }
  
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  
  // Health check
  if (pathname === '/health') {
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ status: 'ok', apiKeyConfigured: true }));
    return;
  }
  
  // Handle POST requests
  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        
        // Extract menu endpoint with multiple extraction methods
        if (pathname === '/api/extract-menu') {
          console.log('Extract menu request:', data.restaurantName);
          
          // Try Documenu extraction first (most reliable for US restaurants)
          if (RAPIDAPI_KEY && data.restaurantName) {
            console.log('Trying Documenu extraction...');
            
            // Get address for Documenu search
            let address = data.address || '';
            if (!address && data.placeId) {
              // Get address from Google Places if not provided
              const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?` +
                `place_id=${data.placeId}&fields=formatted_address&key=${GOOGLE_API_KEY}`;
              
              await new Promise((resolve) => {
                https.get(detailsUrl, (res) => {
                  let data = '';
                  res.on('data', chunk => data += chunk);
                  res.on('end', () => {
                    try {
                      const result = JSON.parse(data);
                      if (result.result && result.result.formatted_address) {
                        address = result.result.formatted_address;
                      }
                    } catch (e) {}
                    resolve();
                  });
                }).on('error', resolve);
              });
            }
            
            if (address) {
              const documenuResult = await documenuExtractor.extractMenuFromDocumenu(
                data.restaurantName,
                address
              );
              
              if (documenuResult.success && documenuResult.menu && documenuResult.menu.length > 0) {
                console.log(`✅ Documenu extracted ${documenuResult.itemCount} menu items`);
                
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                  success: true,
                  menu: documenuResult.menu,
                  itemCount: documenuResult.itemCount,
                  source: 'documenu',
                  restaurantInfo: documenuResult.restaurantInfo
                }));
                return;
              } else {
                console.log('Documenu extraction failed:', documenuResult.message);
              }
            }
          }
          
          // Try OCR extraction if place ID provided
          if (data.placeId) {
            console.log('Trying OCR extraction from photos...');
            
            // Get place details with photos and reviews
            const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?` +
              `place_id=${data.placeId}&fields=photos,reviews,types&key=${GOOGLE_API_KEY}`;
            
            https.get(detailsUrl, (detailsRes) => {
              let detailsData = '';
              detailsRes.on('data', chunk => detailsData += chunk);
              detailsRes.on('end', async () => {
                try {
                  const placeData = JSON.parse(detailsData);
                  
                  if (placeData.result && placeData.result.photos && placeData.result.photos.length > 0) {
                    console.log(`Found ${placeData.result.photos.length} photos`);
                    
                    // Try OCR extraction
                    const ocrResult = await ocrExtractor.extractMenuFromPhotos(
                      placeData.result.photos,
                      GOOGLE_API_KEY
                    );
                    
                    if (ocrResult.items && ocrResult.items.length > 0) {
                      const menu = ocrExtractor.formatForApp(ocrResult.items);
                      console.log(`✅ OCR extracted ${ocrResult.items.length} menu items`);
                      
                      res.writeHead(200, corsHeaders);
                      res.end(JSON.stringify({
                        success: true,
                        menu: menu,
                        itemCount: ocrResult.items.length,
                        source: 'ocr',
                        photosProcessed: ocrResult.photosProcessed
                      }));
                      return;
                    }
                  } else {
                    console.log('No photos found for place');
                  }
                  
                  // Try Toast extraction if website URL is available
                  if (data.websiteUrl) {
                    console.log('Checking for Toast integration...');
                    
                    // Check if it's already a Toast URL or find Toast URL from website
                    let toastUrl = null;
                    if (toastExtractor.isToastUrl(data.websiteUrl)) {
                      toastUrl = data.websiteUrl;
                    } else {
                      toastUrl = await toastExtractor.findToastUrl(data.websiteUrl);
                    }
                    
                    if (toastUrl) {
                      console.log('Toast URL found, extracting menu...');
                      const toastResult = await toastExtractor.extractMenuFromToast(toastUrl);
                      
                      if (toastResult.success && toastResult.items.length > 0) {
                        const menu = toastExtractor.formatForApp(toastResult.items);
                        console.log(`✅ Toast extracted ${toastResult.items.length} menu items`);
                        
                        res.writeHead(200, corsHeaders);
                        res.end(JSON.stringify({
                          success: true,
                          menu: menu,
                          itemCount: toastResult.items.length,
                          source: 'toast',
                          toastUrl: toastUrl
                        }));
                        return;
                      }
                    }
                  }
                  
                  // Try review-based extraction if Toast/OCR failed
                  console.log('OCR/Toast extraction found no items, trying review-based extraction...');
                  
                  if (placeData.result && placeData.result.reviews && placeData.result.reviews.length > 0) {
                    const reviewItems = intelligentGenerator.generateFromReviews(
                      data.restaurantName,
                      placeData.result.reviews
                    );
                    
                    if (reviewItems.length > 0) {
                      const menu = intelligentGenerator.formatForApp(reviewItems);
                      console.log(`✅ Generated ${reviewItems.length} menu items from reviews`);
                      
                      res.writeHead(200, corsHeaders);
                      res.end(JSON.stringify({
                        success: true,
                        menu: menu,
                        itemCount: reviewItems.length,
                        source: 'generated',
                        reviewBased: true
                      }));
                      return;
                    }
                  }
                  
                  // Fallback to website extraction if review extraction failed
                  if (data.websiteUrl) {
                    console.log('Review extraction failed, trying website extraction...');
                    fetchURL(data.websiteUrl, (err, html) => {
                      if (!err) {
                        const items = extractMenuFromHTML(html);
                        if (items.length > 0) {
                          const menu = formatMenuForApp(items);
                          res.writeHead(200, corsHeaders);
                          res.end(JSON.stringify({
                            success: true,
                            menu: menu,
                            itemCount: items.length,
                            source: 'website'
                          }));
                          return;
                        }
                      }
                      
                      // Final fallback to generated menu
                      console.log('All extraction methods failed, generating menu...');
                      const genericItems = intelligentGenerator.generateGenericMenu(data.restaurantName);
                      const menu = intelligentGenerator.formatForApp(genericItems);
                      
                      res.writeHead(200, corsHeaders);
                      res.end(JSON.stringify({
                        success: true,
                        menu: menu,
                        itemCount: genericItems.length,
                        source: 'generated',
                        fallback: true
                      }));
                    });
                  } else {
                    // Generate menu without website
                    console.log('No website available, generating menu...');
                    const genericItems = intelligentGenerator.generateGenericMenu(data.restaurantName);
                    const menu = intelligentGenerator.formatForApp(genericItems);
                    
                    res.writeHead(200, corsHeaders);
                    res.end(JSON.stringify({
                      success: true,
                      menu: menu,
                      itemCount: genericItems.length,
                      source: 'generated',
                      fallback: true
                    }));
                  }
                  
                } catch (e) {
                  console.error('OCR extraction error:', e);
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({
                    success: false,
                    menu: null,
                    message: 'OCR extraction failed'
                  }));
                }
              });
            }).on('error', (err) => {
              console.error('Place details error:', err);
              res.writeHead(200, corsHeaders);
              res.end(JSON.stringify({
                success: false,
                menu: null,
                message: 'Could not fetch place details'
              }));
            });
            
            return;
          }
          
          // Original website extraction if no place ID
          if (data.websiteUrl) {
            fetchURL(data.websiteUrl, (err, html) => {
              if (err) {
                console.error('Fetch error:', err);
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                  success: false,
                  menu: null,
                  message: 'Could not fetch website'
                }));
                return;
              }
              
              const items = extractMenuFromHTML(html);
              
              if (items.length > 0) {
                const menu = formatMenuForApp(items);
                console.log(`Extracted ${items.length} menu items`);
                
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                  success: true,
                  menu: menu,
                  itemCount: items.length,
                  source: 'website'
                }));
              } else {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                  success: false,
                  menu: null,
                  message: 'No menu items found'
                }));
              }
            });
          } else {
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({
              success: false,
              menu: null,
              message: 'No website URL or place ID provided'
            }));
          }
          return;
        }
        
        // Search restaurants endpoint
        if (pathname === '/api/search-restaurants') {
          console.log('Search restaurants request');
          
          const googleUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?` +
            `location=${data.location.latitude},${data.location.longitude}` +
            `&radius=${data.radius || 5000}` +
            `&type=restaurant` +
            `&key=${GOOGLE_API_KEY}`;
          
          https.get(googleUrl, (googleRes) => {
            let googleData = '';
            googleRes.on('data', chunk => googleData += chunk);
            googleRes.on('end', () => {
              try {
                const result = JSON.parse(googleData);
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                  success: result.status === 'OK',
                  results: result.results || []
                }));
              } catch (e) {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({ success: false, results: [] }));
              }
            });
          }).on('error', (err) => {
            console.error('Google API error:', err);
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({ success: false, results: [] }));
          });
          return;
        }
        
        // Geocoding endpoint
        if (pathname === '/api/geocode') {
          console.log('Geocode request:', data.address);
          
          const googleUrl = `https://maps.googleapis.com/maps/api/geocode/json?` +
            `address=${encodeURIComponent(data.address)}` +
            `&key=${GOOGLE_API_KEY}`;
          
          https.get(googleUrl, (googleRes) => {
            let googleData = '';
            googleRes.on('data', chunk => googleData += chunk);
            googleRes.on('end', () => {
              try {
                const result = JSON.parse(googleData);
                if (result.status === 'OK' && result.results.length > 0) {
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({
                    success: true,
                    location: result.results[0].geometry.location,
                    formatted_address: result.results[0].formatted_address
                  }));
                } else {
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({ success: false, error: 'Location not found' }));
                }
              } catch (e) {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({ success: false, error: 'Parse error' }));
              }
            });
          }).on('error', (err) => {
            console.error('Geocode error:', err);
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({ success: false, error: err.message }));
          });
          return;
        }
        
        // Autocomplete endpoint - now supports both places and establishments
        if (pathname === '/api/autocomplete') {
          console.log('Autocomplete request:', data.input);
          
          // Include both establishments (restaurants) and regions (cities/locations)
          // Remove the types restriction to get all results including restaurants
          let googleUrl = `https://maps.googleapis.com/maps/api/place/autocomplete/json?` +
            `input=${encodeURIComponent(data.input)}` +
            `&key=${GOOGLE_API_KEY}`;
          
          // Add location bias if provided
          if (data.location && data.location.latitude && data.location.longitude) {
            googleUrl += `&location=${data.location.latitude},${data.location.longitude}`;
            googleUrl += `&radius=50000`; // 50km radius bias
          }
          
          https.get(googleUrl, (googleRes) => {
            let googleData = '';
            googleRes.on('data', chunk => googleData += chunk);
            googleRes.on('end', () => {
              try {
                const result = JSON.parse(googleData);
                
                // Add type information to each prediction
                const enhancedPredictions = (result.predictions || []).map(pred => {
                  // Check if it's a restaurant/establishment
                  const isRestaurant = pred.types && (
                    pred.types.includes('restaurant') ||
                    pred.types.includes('food') ||
                    pred.types.includes('establishment')
                  );
                  
                  return {
                    ...pred,
                    isRestaurant,
                    // Add icon hint for frontend
                    icon: isRestaurant ? '🍽️' : '📍'
                  };
                });
                
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                  success: true,
                  predictions: enhancedPredictions
                }));
              } catch (e) {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({ success: false, predictions: [] }));
              }
            });
          }).on('error', (err) => {
            console.error('Autocomplete error:', err);
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({ success: false, predictions: [] }));
          });
          return;
        }
        
        // Get restaurant details by place_id
        if (pathname === '/api/restaurant-details') {
          console.log('Restaurant details request for place_id:', data.placeId);
          
          if (!data.placeId) {
            res.writeHead(400, corsHeaders);
            res.end(JSON.stringify({ success: false, error: 'Place ID required' }));
            return;
          }
          
          // Use Place Details API to get full restaurant information
          const googleUrl = `https://maps.googleapis.com/maps/api/place/details/json?` +
            `place_id=${encodeURIComponent(data.placeId)}` +
            `&fields=place_id,name,formatted_address,geometry,rating,price_level,types,photos,reviews,website,formatted_phone_number,opening_hours` +
            `&key=${GOOGLE_API_KEY}`;
          
          https.get(googleUrl, (googleRes) => {
            let googleData = '';
            googleRes.on('data', chunk => googleData += chunk);
            googleRes.on('end', () => {
              try {
                const response = JSON.parse(googleData);
                
                if (response.status === 'OK' && response.result) {
                  const place = response.result;
                  
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({
                    success: true,
                    restaurant: {
                      place_id: place.place_id,
                      name: place.name,
                      address: place.formatted_address,
                      location: place.geometry.location,
                      rating: place.rating,
                      price_level: place.price_level,
                      types: place.types,
                      phone: place.formatted_phone_number,
                      website: place.website,
                      photos: place.photos,
                      reviews: place.reviews,
                      opening_hours: place.opening_hours
                    }
                  }));
                } else {
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({ 
                    success: false, 
                    message: 'Restaurant not found',
                    status: response.status 
                  }));
                }
              } catch (e) {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({ success: false, error: 'Parse error' }));
              }
            });
          }).on('error', (err) => {
            console.error('Restaurant details error:', err);
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({ success: false, error: err.message }));
          });
          return;
        }
        
        // Restaurant search endpoint - for direct restaurant searches
        if (pathname === '/api/search-restaurant') {
          console.log('Restaurant search request:', data.query);
          
          // Use text search to find specific restaurants
          const googleUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?` +
            `query=${encodeURIComponent(data.query + ' restaurant')}` +
            `&type=restaurant` +
            `&key=${GOOGLE_API_KEY}`;
          
          https.get(googleUrl, (googleRes) => {
            let googleData = '';
            googleRes.on('data', chunk => googleData += chunk);
            googleRes.on('end', () => {
              try {
                const result = JSON.parse(googleData);
                
                if (result.status === 'OK' && result.results.length > 0) {
                  // Get the first restaurant result
                  const restaurant = result.results[0];
                  
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({
                    success: true,
                    restaurant: {
                      place_id: restaurant.place_id,
                      name: restaurant.name,
                      address: restaurant.formatted_address,
                      location: restaurant.geometry.location,
                      rating: restaurant.rating,
                      price_level: restaurant.price_level,
                      types: restaurant.types
                    },
                    allResults: result.results.slice(0, 5) // Include top 5 results
                  }));
                } else {
                  res.writeHead(200, corsHeaders);
                  res.end(JSON.stringify({ 
                    success: false, 
                    message: 'No restaurants found',
                    status: result.status 
                  }));
                }
              } catch (e) {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({ success: false, error: 'Parse error' }));
              }
            });
          }).on('error', (err) => {
            console.error('Restaurant search error:', err);
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({ success: false, error: err.message }));
          });
          return;
        }
        
        // Default response
        res.writeHead(404, corsHeaders);
        res.end(JSON.stringify({ error: 'Endpoint not found' }));
        
      } catch (err) {
        console.error('Request error:', err);
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ error: 'Invalid request' }));
      }
    });
  } else {
    res.writeHead(404, corsHeaders);
    res.end(JSON.stringify({ error: 'Method not allowed' }));
  }
}

// Create and start server
const server = http.createServer(handleRequest);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Standalone server running on http://0.0.0.0:${PORT}`);
  console.log(`📍 Google Places API Key: Configured`);
  if (RAPIDAPI_KEY && RAPIDAPI_KEY !== 'your_rapidapi_key_here') {
    console.log(`📋 Documenu API: Configured ✅`);
  } else {
    console.log(`📋 Documenu API: Not configured (using fallback extraction)`);
  }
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