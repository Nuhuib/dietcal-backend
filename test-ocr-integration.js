const fetch = require('node-fetch');

// Test restaurant IDs
const RESTAURANTS = [
  {
    placeId: 'ChIJv4TbZThRwokRa5b4IlhS0cU', // Chipotle in Jersey City
    name: 'Chipotle Mexican Grill'
  },
  {
    placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4', // Sydney Opera House (not a restaurant, for testing)
    name: 'Sydney Opera House'
  }
];

async function testOCRExtraction(restaurant) {
  console.log(`\n🔍 Testing OCR extraction for: ${restaurant.name}`);
  console.log('=============================================');
  
  try {
    // Test OCR extraction endpoint
    const response = await fetch('http://127.0.0.1:3001/api/process-restaurant-menu', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ placeId: restaurant.placeId })
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log('✅ Extraction successful!');
      console.log(`📸 Photos processed: ${data.photosProcessed || 0}`);
      console.log(`📋 Total items extracted: ${data.totalItemsExtracted || data.itemCount || 0}`);
      console.log(`📊 Confidence: ${data.averageConfidence ? (data.averageConfidence * 100).toFixed(1) + '%' : 'N/A'}`);
      console.log(`🔖 Source: ${data.source}`);
      
      if (data.menu) {
        console.log('\n📚 Menu Categories:');
        Object.entries(data.menu).forEach(([category, items]) => {
          console.log(`  • ${category}: ${Array.isArray(items) ? items.length : 0} items`);
          
          // Show first 2 items from each category
          if (Array.isArray(items) && items.length > 0) {
            items.slice(0, 2).forEach(item => {
              console.log(`    - ${item.name}${item.price ? ` ($${item.price})` : ''}`);
              if (item.dietaryTags && item.dietaryTags.length > 0) {
                console.log(`      Tags: ${item.dietaryTags.join(', ')}`);
              }
            });
          }
        });
      }
    } else {
      console.log('❌ Extraction failed');
      console.log(`Error: ${data.error || data.message || 'Unknown error'}`);
    }
    
  } catch (error) {
    console.error('❌ Request failed:', error.message);
  }
}

async function runTests() {
  console.log('🧪 Testing OCR Menu Extraction Integration');
  console.log('=========================================\n');
  
  // Check server health
  try {
    const healthResponse = await fetch('http://127.0.0.1:3001/health');
    const health = await healthResponse.json();
    console.log('✅ Server is running');
    console.log(`📍 API Key configured: ${health.apiKeyConfigured}`);
  } catch (error) {
    console.error('❌ Server is not running. Please start the server first.');
    process.exit(1);
  }
  
  // Test each restaurant
  for (const restaurant of RESTAURANTS) {
    await testOCRExtraction(restaurant);
  }
  
  console.log('\n✨ Tests complete!');
}

// Run tests
runTests();