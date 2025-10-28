const fetch = require('node-fetch');

// Test with San Francisco restaurants that likely have menu photos
const SF_RESTAURANTS = [
  {
    name: "The Slanted Door",
    query: "The Slanted Door San Francisco"
  },
  {
    name: "House of Prime Rib",
    query: "House of Prime Rib San Francisco"
  },
  {
    name: "Tartine Bakery", 
    query: "Tartine Bakery San Francisco"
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
            for (const item of items.slice(0, 2)) {
              if (item.name && item.name.length > 2 && itemCount < 5) {
                console.log(`  • ${item.name}${item.price ? ` - $${item.price}` : ''}`);
                if (item.description && item.description.length > 5) {
                  console.log(`    "${item.description.substring(0, 50)}..."`);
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
  console.log('🌉 Testing OCR with San Francisco Restaurants');
  console.log('=' .repeat(50));
  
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
  
  for (const restaurant of SF_RESTAURANTS) {
    await findAndTestRestaurant(restaurant);
  }
  
  console.log('\n✨ Tests complete!');
  console.log('\n💡 Tips for better OCR extraction:');
  console.log('  • Test with popular restaurants that have many user photos');
  console.log('  • Look for restaurants with clear, well-lit menu photos');
  console.log('  • Chain restaurants often have better menu photo coverage');
}

main();