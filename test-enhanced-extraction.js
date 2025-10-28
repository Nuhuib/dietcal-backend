const fetch = require('node-fetch');

// Test restaurants with different characteristics
const TEST_RESTAURANTS = [
  {
    name: "Cheesecake Factory SF",
    placeId: "ChIJG-PkK4-AhYARxW6vm0X9kCQ",
    expectedStrategies: ['ocr', 'website']
  },
  {
    name: "In-N-Out Burger",
    placeId: "ChIJcUlD0eOAhYARucGJj8eN9I8",
    expectedStrategies: ['ocr']
  },
  {
    name: "Local Restaurant",
    placeId: "ChIJ42Hj-0Xzj4ARwEkVtXYscpI",
    expectedStrategies: ['ocr', 'website']
  }
];

async function testEnhancedExtraction(restaurant) {
  console.log(`\n🍽️ Testing: ${restaurant.name}`);
  console.log('=' .repeat(60));
  
  try {
    // Test with all strategies
    console.log('\n📊 Testing with ALL strategies...');
    const allStrategiesResponse = await fetch('http://127.0.0.1:3001/api/extract-menu-enhanced', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        placeId: restaurant.placeId,
        strategies: ['ocr', 'website', 'search', 'third_party']
      })
    });
    
    const allData = await allStrategiesResponse.json();
    
    if (allData.success) {
      console.log(`✅ Extraction successful!`);
      console.log(`📍 Sources used: ${allData.sources.join(', ')}`);
      console.log(`📋 Total items: ${allData.totalItems || 0}`);
      console.log(`🏪 Restaurant: ${allData.metadata?.name || 'Unknown'}`);
      
      if (allData.metadata?.website) {
        console.log(`🌐 Website: ${allData.metadata.website}`);
      }
      
      if (allData.menu && Object.keys(allData.menu).length > 0) {
        console.log('\n📚 Menu Categories:');
        Object.entries(allData.menu).forEach(([category, items]) => {
          console.log(`   • ${category}: ${items.length} items`);
        });
        
        // Show sample items
        console.log('\n🍔 Sample Items:');
        let count = 0;
        for (const [category, items] of Object.entries(allData.menu)) {
          for (const item of items.slice(0, 2)) {
            if (count < 5) {
              console.log(`   • ${item.name}${item.price ? ` - $${item.price}` : ''}`);
              if (item.description) {
                console.log(`     "${item.description.substring(0, 50)}..."`);
              }
              count++;
            }
          }
        }
      }
      
      // Show strategy-specific results
      if (allData.ocrData) {
        console.log('\n📸 OCR Results:');
        console.log(`   • Photos processed: ${allData.ocrData.photosProcessed || 0}`);
        console.log(`   • Items extracted: ${allData.ocrData.itemCount || 0}`);
      }
      
      if (allData.websiteData) {
        console.log('\n🌐 Website Results:');
        console.log(`   • Items found: ${allData.websiteData.itemCount || 0}`);
        console.log(`   • Source URL: ${allData.websiteData.source || 'N/A'}`);
      }
      
    } else {
      console.log(`❌ Extraction failed: ${allData.error || 'Unknown error'}`);
    }
    
    // Test with OCR only
    console.log('\n📷 Testing with OCR only...');
    const ocrOnlyResponse = await fetch('http://127.0.0.1:3001/api/extract-menu-enhanced', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        placeId: restaurant.placeId,
        strategies: ['ocr']
      })
    });
    
    const ocrData = await ocrOnlyResponse.json();
    console.log(`   OCR-only success: ${ocrData.success}`);
    console.log(`   OCR items found: ${ocrData.totalItems || 0}`);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

async function main() {
  console.log('🧪 Enhanced Menu Extraction Testing');
  console.log('=' .repeat(60));
  console.log('Testing multiple extraction strategies:');
  console.log('  • OCR from Google Maps photos');
  console.log('  • Website scraping');
  console.log('  • Google Image search');
  console.log('  • Third-party APIs');
  
  // Wait for server
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  // Check server health
  try {
    const healthResponse = await fetch('http://127.0.0.1:3001/health');
    const health = await healthResponse.json();
    console.log('\n✅ Server is running');
  } catch (error) {
    console.error('❌ Server is not running. Please start the server first.');
    process.exit(1);
  }
  
  // Test each restaurant
  for (const restaurant of TEST_RESTAURANTS) {
    await testEnhancedExtraction(restaurant);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log('\n' + '=' .repeat(60));
  console.log('📊 Summary of Approaches:');
  console.log('\n✅ Available Now:');
  console.log('  • OCR from Google Maps photos (working)');
  console.log('  • Basic website scraping (if website available)');
  
  console.log('\n🔧 Requires Additional Setup:');
  console.log('  • Google Custom Search API for menu images');
  console.log('  • Third-party APIs (Yelp, Zomato, etc.)');
  
  console.log('\n💡 Recommendations:');
  console.log('  1. Use OCR as primary strategy for photos');
  console.log('  2. Fall back to website scraping when available');
  console.log('  3. Consider caching extracted menus');
  console.log('  4. Allow user corrections/submissions');
  console.log('  5. Build your own menu database over time');
}

main();