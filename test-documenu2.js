// Test Documenu API with popular restaurants
require('dotenv').config();
const DocumenuExtractor = require('./documenuExtractor');

const extractor = new DocumenuExtractor(process.env.RAPIDAPI_KEY);

async function testRestaurant(name, address) {
  console.log(`\nTesting: ${name}`);
  console.log(`Address: ${address}`);
  
  const result = await extractor.extractMenuFromDocumenu(name, address);
  
  if (result.success) {
    console.log(`✅ FOUND! ${result.itemCount} menu items`);
    console.log(`Restaurant: ${result.restaurantInfo?.name}`);
    
    // Show first menu item as proof
    if (result.menu && result.menu[0] && result.menu[0].items[0]) {
      const firstItem = result.menu[0].items[0];
      console.log(`Sample item: ${firstItem.name} - $${firstItem.price}`);
    }
  } else {
    console.log(`❌ Not found: ${result.message}`);
  }
}

async function test() {
  console.log('=== Testing Documenu with Various Restaurants ===\n');
  
  // Test popular chain restaurants that are likely in the database
  await testRestaurant('McDonald\'s', 'Philadelphia, PA');
  await testRestaurant('Subway', 'Philadelphia, PA');
  await testRestaurant('Chipotle', 'Philadelphia, PA');
  await testRestaurant('Olive Garden', 'Philadelphia, PA');
  
  // Test some local Philadelphia restaurants
  await testRestaurant('Reading Terminal Market', 'Philadelphia, PA');
  await testRestaurant('Pat\'s King of Steaks', 'Philadelphia, PA');
}

test().catch(console.error);