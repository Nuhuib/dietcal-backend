// Test the new restaurant search functionality

async function testAutocomplete() {
  console.log('🔍 Testing Autocomplete with restaurant support...\n');
  
  const query = 'EMei Restaurant Philadelphia';
  
  try {
    const response = await fetch('http://127.0.0.1:3001/api/autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input: query })
    });
    
    const data = await response.json();
    
    if (data.success && data.predictions) {
      console.log(`Found ${data.predictions.length} predictions for "${query}":\n`);
      
      data.predictions.forEach((pred, index) => {
        console.log(`${index + 1}. ${pred.icon} ${pred.description}`);
        if (pred.isRestaurant) {
          console.log('   ✅ Identified as RESTAURANT');
        } else {
          console.log('   📍 Identified as LOCATION');
        }
        console.log('   Types:', pred.types?.slice(0, 3).join(', '));
        console.log('');
      });
    } else {
      console.log('❌ No predictions found');
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

async function testRestaurantSearch() {
  console.log('\n🍽️ Testing Direct Restaurant Search...\n');
  
  const restaurants = [
    'EMei Restaurant Philadelphia',
    'Cheesecake Factory New York',
    'Pizza Hut San Francisco'
  ];
  
  for (const query of restaurants) {
    console.log(`Searching for: "${query}"`);
    
    try {
      const response = await fetch('http://127.0.0.1:3001/api/search-restaurant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query })
      });
      
      const data = await response.json();
      
      if (data.success && data.restaurant) {
        console.log(`✅ Found: ${data.restaurant.name}`);
        console.log(`   Address: ${data.restaurant.address}`);
        console.log(`   Location: ${data.restaurant.location.lat}, ${data.restaurant.location.lng}`);
        if (data.restaurant.rating) {
          console.log(`   Rating: ${data.restaurant.rating} ⭐`);
        }
        
        if (data.allResults && data.allResults.length > 1) {
          console.log(`   Also found ${data.allResults.length - 1} other results`);
        }
      } else {
        console.log(`❌ Restaurant not found: ${data.message || 'Unknown error'}`);
      }
    } catch (error) {
      console.error(`   Error:`, error.message);
    }
    
    console.log('');
  }
}

async function testLocationSearch() {
  console.log('\n📍 Testing Location Search (for comparison)...\n');
  
  const locations = [
    'Philadelphia',
    'San Francisco',
    'New York City'
  ];
  
  for (const location of locations) {
    console.log(`Searching location: "${location}"`);
    
    try {
      const response = await fetch('http://127.0.0.1:3001/api/autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ input: location })
      });
      
      const data = await response.json();
      
      if (data.success && data.predictions && data.predictions.length > 0) {
        const firstPred = data.predictions[0];
        console.log(`✅ Found: ${firstPred.description}`);
        console.log(`   Type: ${firstPred.isRestaurant ? 'Restaurant' : 'Location'}`);
      } else {
        console.log('❌ Location not found');
      }
    } catch (error) {
      console.error(`   Error:`, error.message);
    }
    
    console.log('');
  }
}

async function runAllTests() {
  console.log('================================');
  console.log('Restaurant Search Test Suite');
  console.log('================================\n');
  
  await testAutocomplete();
  await testRestaurantSearch();
  await testLocationSearch();
  
  console.log('\n✅ All tests completed!');
}

runAllTests().catch(console.error);