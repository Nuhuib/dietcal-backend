const fetch = require('node-fetch');

async function testReliableMenuExtraction() {
  console.log("🍴 Testing Reliable Menu Extraction");
  console.log('=' .repeat(60));
  
  const testRestaurants = [
    { name: "McDonald's", placeId: "test-mcdonalds" },
    { name: "Sotto Mare", placeId: "test-sottmare" },
    { name: "Dabao Singapore", placeId: "test-dabao" },
    { name: "Random Restaurant", placeId: "test-random" },
    { name: "Pizza Palace", placeId: "test-pizza" },
    { name: "Chinese Garden", placeId: "test-chinese" }
  ];
  
  for (const restaurant of testRestaurants) {
    console.log(`\n📍 Testing: ${restaurant.name}`);
    console.log('-'.repeat(40));
    
    try {
      const response = await fetch('http://127.0.0.1:3001/api/get-reliable-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantName: restaurant.name,
          placeId: restaurant.placeId
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        console.log(`✅ Success!`);
        console.log(`   Source: ${data.source}`);
        console.log(`   Confidence: ${(data.confidence * 100).toFixed(0)}%`);
        
        // Count menu items
        let itemCount = 0;
        let categories = Object.keys(data.menu);
        
        for (const category of categories) {
          itemCount += data.menu[category].length;
        }
        
        console.log(`   Categories: ${categories.length}`);
        console.log(`   Total items: ${itemCount}`);
        console.log(`   Sample categories: ${categories.slice(0, 3).join(', ')}`);
        
        // Show first item
        if (categories.length > 0 && data.menu[categories[0]].length > 0) {
          const firstItem = data.menu[categories[0]][0];
          console.log(`   Sample item: ${firstItem.name} - $${firstItem.price}`);
        }
      } else {
        console.log(`❌ Failed: ${data.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary:');
  console.log('• Chain restaurants get hardcoded menus (95% confidence)');
  console.log('• Non-chain restaurants get realistic generated menus (50% confidence)');
  console.log('• Menus are formatted consistently for the app');
}

async function main() {
  // Wait for server
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Check server health
  try {
    const healthResponse = await fetch('http://127.0.0.1:3001/health');
    await healthResponse.json();
    console.log('✅ Server is running\n');
  } catch (error) {
    console.error('❌ Server is not running. Please start the server first.');
    process.exit(1);
  }
  
  await testReliableMenuExtraction();
}

main();