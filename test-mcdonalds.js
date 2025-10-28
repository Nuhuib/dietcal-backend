const fetch = require('node-fetch');

async function testMcDonaldsMenuExtraction() {
  console.log("🍔 Testing McDonald's Menu Extraction");
  console.log('=' .repeat(60));
  
  try {
    // First, search for McDonald's
    console.log("\n1️⃣ Searching for McDonald's...");
    const searchResponse = await fetch('http://127.0.0.1:3001/api/search-restaurant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        query: "McDonald's San Francisco",
        location: {
          latitude: 37.7749,
          longitude: -122.4194
        }
      })
    });
    
    const searchData = await searchResponse.json();
    console.log(`Found ${searchData.restaurants?.length || 0} McDonald's locations`);
    
    if (!searchData.success || !searchData.restaurants?.length) {
      console.log('❌ No McDonald\'s found');
      return;
    }
    
    // Test first 3 McDonald's locations
    const locationsToTest = searchData.restaurants.slice(0, 3);
    
    for (const restaurant of locationsToTest) {
      console.log(`\n📍 Testing: ${restaurant.name}`);
      console.log(`   Address: ${restaurant.address}`);
      console.log(`   Place ID: ${restaurant.place_id}`);
      
      // Try regular OCR extraction
      console.log('\n   📸 Testing OCR extraction...');
      const ocrResponse = await fetch('http://127.0.0.1:3001/api/process-restaurant-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placeId: restaurant.place_id })
      });
      
      const ocrData = await ocrResponse.json();
      
      if (ocrData.success) {
        console.log(`   ✅ OCR Success!`);
        console.log(`   📊 Items extracted: ${ocrData.totalItemsExtracted || 0}`);
        
        // Show sample items
        if (ocrData.menu) {
          console.log('\n   Sample items:');
          let count = 0;
          for (const [category, items] of Object.entries(ocrData.menu)) {
            for (const item of items) {
              if (count < 5 && item.name) {
                console.log(`   • ${item.name}${item.price ? ` - $${item.price}` : ''}`);
                count++;
              }
            }
          }
        }
      } else {
        console.log(`   ❌ OCR Failed: ${ocrData.error || ocrData.message}`);
      }
      
      // Try enhanced extraction
      console.log('\n   🔧 Testing enhanced extraction...');
      const enhancedResponse = await fetch('http://127.0.0.1:3001/api/extract-menu-enhanced', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          placeId: restaurant.place_id,
          strategies: ['ocr', 'website']
        })
      });
      
      const enhancedData = await enhancedResponse.json();
      
      if (enhancedData.success) {
        console.log(`   ✅ Enhanced extraction success!`);
        console.log(`   📊 Total items: ${enhancedData.totalItems || 0}`);
        console.log(`   📍 Sources: ${enhancedData.sources?.join(', ') || 'none'}`);
        
        if (enhancedData.metadata?.website) {
          console.log(`   🌐 Website: ${enhancedData.metadata.website}`);
        }
      } else {
        console.log(`   ❌ Enhanced extraction failed`);
      }
    }
    
    // Provide fallback suggestion
    console.log('\n💡 Alternative: McDonald\'s Official Menu API');
    console.log('McDonald\'s has standardized menus. Consider:');
    console.log('1. Using a hardcoded McDonald\'s menu database');
    console.log('2. Scraping from mcdonalds.com/us/en-us/full-menu.html');
    console.log('3. Using nutrition data from their official nutrition calculator');
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

async function main() {
  // Wait for server
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Check server health
  try {
    const healthResponse = await fetch('http://127.0.0.1:3001/health');
    await healthResponse.json();
    console.log('✅ Server is running\n');
  } catch (error) {
    console.error('❌ Server is not running. Please start the server first.');
    process.exit(1);
  }
  
  await testMcDonaldsMenuExtraction();
  
  console.log('\n' + '=' .repeat(60));
  console.log('📝 Notes for McDonald\'s menu extraction:');
  console.log('• McDonald\'s photos are mostly of the restaurant, not menus');
  console.log('• Their menu is standardized across locations');
  console.log('• Best approach: Use a pre-built McDonald\'s menu database');
  console.log('• Or scrape from their official website');
}

main();