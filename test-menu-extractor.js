const fetch = require('node-fetch');

// Test with a real restaurant place ID (you can replace with any valid place ID)
const TEST_PLACE_ID = 'ChIJv4TbZThRwokRa5b4IlhS0cU'; // Example: Chipotle in Jersey City

async function testMenuExtraction() {
  const API_BASE = 'http://127.0.0.1:3001';
  
  try {
    console.log('🧪 Testing Menu Extraction Pipeline');
    console.log('=====================================\n');
    
    // Test 1: Get restaurant menu photos
    console.log('📸 Test 1: Fetching menu photos...');
    const photosResponse = await fetch(`${API_BASE}/api/restaurant-menu-photos`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ placeId: TEST_PLACE_ID })
    });
    
    const photosData = await photosResponse.json();
    
    if (photosData.success) {
      console.log(`✅ Found ${photosData.photos.length} potential menu photos`);
      console.log(`Restaurant: ${photosData.restaurantName}`);
      
      if (photosData.photos.length > 0) {
        // Test 2: Extract text from first photo
        console.log('\n📝 Test 2: Extracting text from first photo...');
        const firstPhoto = photosData.photos[0];
        
        const textResponse = await fetch(`${API_BASE}/api/extract-menu-text`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ photoReference: firstPhoto.photoReference })
        });
        
        const textData = await textResponse.json();
        
        if (textData.success) {
          console.log(`✅ Text extracted with ${(textData.confidence * 100).toFixed(1)}% confidence`);
          console.log(`Found ${textData.menuItems.length} menu items`);
          
          // Show sample menu items
          if (textData.menuItems.length > 0) {
            console.log('\n📋 Sample Menu Items:');
            textData.menuItems.slice(0, 5).forEach(item => {
              console.log(`  - ${item.name}${item.price ? ` ($${item.price})` : ''}`);
              if (item.dietaryTags.length > 0) {
                console.log(`    Dietary: ${item.dietaryTags.join(', ')}`);
              }
              if (item.allergens.length > 0) {
                console.log(`    Allergens: ${item.allergens.join(', ')}`);
              }
            });
          }
        } else {
          console.log('❌ Failed to extract text:', textData.message || textData.error);
        }
      }
      
      // Test 3: Full pipeline
      console.log('\n🚀 Test 3: Running full extraction pipeline...');
      const fullResponse = await fetch(`${API_BASE}/api/process-restaurant-menu`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ placeId: TEST_PLACE_ID })
      });
      
      const fullData = await fullResponse.json();
      
      if (fullData.success) {
        console.log(`✅ Successfully processed ${fullData.photosProcessed} photos`);
        console.log(`Total items extracted: ${fullData.totalItemsExtracted}`);
        console.log(`Average confidence: ${(fullData.averageConfidence * 100).toFixed(1)}%`);
        
        // Show menu categories
        console.log('\n📚 Menu Categories:');
        Object.keys(fullData.menu).forEach(category => {
          console.log(`  ${category}: ${fullData.menu[category].length} items`);
        });
        
        // Show sample items from each category
        console.log('\n🍽️ Sample Menu Items by Category:');
        Object.entries(fullData.menu).forEach(([category, items]) => {
          if (items.length > 0) {
            console.log(`\n  ${category}:`);
            items.slice(0, 2).forEach(item => {
              console.log(`    - ${item.name}${item.price ? ` ($${item.price})` : ''}`);
              if (item.description) {
                console.log(`      "${item.description.substring(0, 50)}..."`);
              }
            });
          }
        });
      } else {
        console.log('❌ Full pipeline failed:', fullData.message || fullData.error);
      }
      
    } else {
      console.log('❌ Failed to get photos:', photosData.message || photosData.error);
    }
    
    console.log('\n=====================================');
    console.log('✨ Menu extraction tests complete!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Check if server is running
async function checkServer() {
  try {
    const response = await fetch('http://127.0.0.1:3001/health');
    const data = await response.json();
    return data.status === 'ok';
  } catch (error) {
    return false;
  }
}

// Main execution
async function main() {
  console.log('Checking if server is running...');
  const serverRunning = await checkServer();
  
  if (!serverRunning) {
    console.error('❌ Server is not running. Please start the server first with: node server.js');
    process.exit(1);
  }
  
  console.log('✅ Server is running\n');
  await testMenuExtraction();
}

main();