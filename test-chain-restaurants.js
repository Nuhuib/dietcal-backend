const fetch = require('node-fetch');

// Test with popular chain restaurants that likely have menu photos
const CHAIN_RESTAURANTS = [
  {
    name: "McDonald's",
    query: "McDonald's San Francisco Union Square"
  },
  {
    name: "Chipotle",
    query: "Chipotle Mexican Grill San Francisco"
  },
  {
    name: "Cheesecake Factory",
    query: "The Cheesecake Factory San Francisco"
  },
  {
    name: "In-N-Out Burger",
    query: "In-N-Out Burger San Francisco"
  }
];

async function findAndTestRestaurant(restaurant) {
  console.log(`\n🔍 Finding: ${restaurant.name}`);
  console.log('=' .repeat(50));
  
  try {
    // First, search for the restaurant
    const searchResponse = await fetch('http://127.0.0.1:3001/api/search-restaurant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ 
        query: restaurant.query,
        location: {
          latitude: 37.7749, // San Francisco coordinates
          longitude: -122.4194
        }
      })
    });
    
    const searchData = await searchResponse.json();
    
    if (!searchData.success || !searchData.restaurants || searchData.restaurants.length === 0) {
      console.log('❌ Restaurant not found');
      return;
    }
    
    const foundRestaurant = searchData.restaurants[0];
    console.log(`✅ Found: ${foundRestaurant.name}`);
    console.log(`📍 Place ID: ${foundRestaurant.place_id}`);
    console.log(`⭐ Rating: ${foundRestaurant.rating || 'N/A'}`);
    console.log(`📸 Photo count: ${foundRestaurant.photo_count || 'Unknown'}`);
    
    // Now test OCR extraction
    console.log('\n📸 Testing OCR extraction...');
    
    const ocrResponse = await fetch('http://127.0.0.1:3001/api/process-restaurant-menu', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ placeId: foundRestaurant.place_id })
    });
    
    const ocrData = await ocrResponse.json();
    
    if (ocrData.success) {
      console.log(`✅ Extraction successful!`);
      console.log(`📸 Photos processed: ${ocrData.photosProcessed || 0}`);
      console.log(`📋 Total items extracted: ${ocrData.totalItemsExtracted || 0}`);
      console.log(`📊 Confidence: ${ocrData.averageConfidence ? (ocrData.averageConfidence * 100).toFixed(1) + '%' : 'N/A'}`);
      
      if (ocrData.menu && Object.keys(ocrData.menu).length > 0) {
        console.log('\n📚 Sample Menu Items:');
        let itemCount = 0;
        for (const [category, items] of Object.entries(ocrData.menu)) {
          if (Array.isArray(items) && items.length > 0) {
            console.log(`\n  ${category}:`);
            for (const item of items.slice(0, 3)) {
              if (item.name && item.name.length > 2 && itemCount < 10) {
                console.log(`    • ${item.name}${item.price ? ` - $${item.price}` : ''}`);
                if (item.description && item.description.length > 5) {
                  console.log(`      "${item.description.substring(0, 60)}..."`);
                }
                if (item.dietaryTags && item.dietaryTags.length > 0) {
                  console.log(`      🏷️ ${item.dietaryTags.join(', ')}`);
                }
                itemCount++;
              }
            }
          }
        }
      }
    } else {
      console.log('❌ Extraction failed:', ocrData.error || ocrData.message);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

async function main() {
  console.log('🍔 Testing OCR with Popular Chain Restaurants');
  console.log('=' .repeat(50));
  console.log('Chain restaurants typically have more user-uploaded menu photos');
  
  // Wait for server to start
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  // Check server health
  try {
    const healthResponse = await fetch('http://127.0.0.1:3001/health');
    const health = await healthResponse.json();
    console.log('✅ Server is running');
  } catch (error) {
    console.error('❌ Server is not running. Please start the server first.');
    process.exit(1);
  }
  
  for (const restaurant of CHAIN_RESTAURANTS) {
    await findAndTestRestaurant(restaurant);
    // Small delay between requests
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log('\n✨ Tests complete!');
  console.log('\n💡 Observations:');
  console.log('  • Chain restaurants often have clearer menu photos');
  console.log('  • User-uploaded photos vary greatly in quality');
  console.log('  • OCR works best with well-lit, focused menu photos');
  console.log('  • Consider fallback to website scraping when OCR fails');
}

main();