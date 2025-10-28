const fetch = require('node-fetch');

// Test with restaurants that likely have menu photos
const RESTAURANTS = [
  {
    placeId: 'ChIJWeeHOQxawokR9CG0MiFXfbQ', // Joe's Pizza NYC
    name: "Joe's Pizza"
  },
  {
    placeId: 'ChIJH_5khCJawokRJrb5LndMcy4', // Shake Shack NYC
    name: 'Shake Shack'
  }
];

async function testRestaurant(restaurant) {
  console.log(`\n🍕 Testing: ${restaurant.name}`);
  console.log('=' .repeat(50));
  
  try {
    const response = await fetch('http://127.0.0.1:3001/api/process-restaurant-menu', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ placeId: restaurant.placeId })
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log(`✅ Extraction successful!`);
      console.log(`📸 Photos processed: ${data.photosProcessed || 0}`);
      console.log(`📋 Total items extracted: ${data.totalItemsExtracted || 0}`);
      console.log(`📊 Confidence: ${data.averageConfidence ? (data.averageConfidence * 100).toFixed(1) + '%' : 'N/A'}`);
      
      if (data.menu) {
        console.log('\n📚 Menu Categories:');
        Object.entries(data.menu).forEach(([category, items]) => {
          if (Array.isArray(items) && items.length > 0) {
            console.log(`\n  ${category} (${items.length} items):`);
            items.slice(0, 3).forEach(item => {
              if (item.name && item.name.length > 2) {
                console.log(`    • ${item.name}${item.price ? ` - $${item.price}` : ''}`);
                if (item.description) {
                  console.log(`      "${item.description.substring(0, 50)}..."`);
                }
              }
            });
          }
        });
      }
    } else {
      console.log('❌ Extraction failed:', data.error || data.message);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

async function main() {
  console.log('🔍 Testing OCR with Real Restaurant Menus');
  console.log('=' .repeat(50));
  
  for (const restaurant of RESTAURANTS) {
    await testRestaurant(restaurant);
  }
  
  console.log('\n✨ Tests complete!');
  console.log('\nNote: OCR quality depends on:');
  console.log('  • Quality of menu photos on Google Maps');
  console.log('  • Text clarity in the photos');
  console.log('  • Whether photos actually contain menu text');
}

main();