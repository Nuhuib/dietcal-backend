// Test Documenu API directly
require('dotenv').config();
const DocumenuExtractor = require('./documenuExtractor');

const apiKey = process.env.RAPIDAPI_KEY;
console.log('API Key configured:', apiKey ? 'Yes' : 'No');
console.log('API Key length:', apiKey ? apiKey.length : 0);

const extractor = new DocumenuExtractor(apiKey);

async function test() {
  console.log('\n=== Testing Documenu API ===\n');
  
  // Test with EMei Restaurant
  const restaurantName = 'EMei Restaurant';
  const address = '915 Arch St, Philadelphia, PA 19107';
  
  console.log(`Testing: ${restaurantName}`);
  console.log(`Address: ${address}`);
  console.log('---');
  
  const result = await extractor.extractMenuFromDocumenu(restaurantName, address);
  
  if (result.success) {
    console.log('✅ SUCCESS! Menu extracted');
    console.log(`Source: ${result.source}`);
    console.log(`Items found: ${result.itemCount}`);
    console.log(`Restaurant: ${result.restaurantInfo?.name}`);
    console.log('\nFirst few menu items:');
    
    if (result.menu && result.menu.length > 0) {
      result.menu.slice(0, 2).forEach(section => {
        console.log(`\n[${section.title}]`);
        section.items.slice(0, 3).forEach(item => {
          console.log(`  - ${item.name}: $${item.price}`);
          if (item.description) {
            console.log(`    ${item.description}`);
          }
        });
      });
    }
  } else {
    console.log('❌ FAILED:', result.message);
    if (result.error) {
      console.log('Error details:', result.error);
    }
  }
  
  // Also test the search function directly
  console.log('\n=== Testing Search Function ===\n');
  const searchResult = await extractor.searchRestaurant(restaurantName, address);
  
  if (searchResult) {
    console.log(`Found ${searchResult.length} restaurants`);
    searchResult.slice(0, 3).forEach(r => {
      console.log(`- ${r.restaurant_name} at ${r.address?.formatted || 'Unknown address'}`);
    });
  } else {
    console.log('No restaurants found');
  }
}

test().catch(console.error);