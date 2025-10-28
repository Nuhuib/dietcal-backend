// Test direct restaurant navigation with place_id

async function testAutocompleteWithPlaceId() {
  console.log('🔍 Testing Autocomplete to get place_id...\n');
  
  const query = 'EMei Restaurant Philadelphia';
  
  try {
    // Step 1: Get autocomplete predictions
    const autoResponse = await fetch('http://127.0.0.1:3001/api/autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input: query })
    });
    
    const autoData = await autoResponse.json();
    
    if (autoData.success && autoData.predictions && autoData.predictions.length > 0) {
      const restaurant = autoData.predictions.find(p => p.isRestaurant);
      
      if (restaurant) {
        console.log('✅ Found restaurant in autocomplete:');
        console.log(`   Name: ${restaurant.description}`);
        console.log(`   Place ID: ${restaurant.place_id}`);
        console.log(`   Is Restaurant: ${restaurant.isRestaurant}`);
        console.log(`   Icon: ${restaurant.icon}`);
        
        // Step 2: Get restaurant details using place_id
        console.log('\n📍 Getting restaurant details with place_id...\n');
        
        const detailsResponse = await fetch('http://127.0.0.1:3001/api/restaurant-details', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ placeId: restaurant.place_id })
        });
        
        const detailsData = await detailsResponse.json();
        
        if (detailsData.success && detailsData.restaurant) {
          console.log('✅ Restaurant details retrieved:');
          console.log(`   Name: ${detailsData.restaurant.name}`);
          console.log(`   Address: ${detailsData.restaurant.address}`);
          console.log(`   Location: ${detailsData.restaurant.location.lat}, ${detailsData.restaurant.location.lng}`);
          console.log(`   Rating: ${detailsData.restaurant.rating} ⭐`);
          console.log(`   Phone: ${detailsData.restaurant.phone || 'N/A'}`);
          console.log(`   Website: ${detailsData.restaurant.website || 'N/A'}`);
          
          console.log('\n🎯 Direct navigation would use:');
          console.log(`   Route: /restaurant/${restaurant.place_id}`);
          console.log(`   This should navigate directly to the restaurant page!`);
        } else {
          console.log('❌ Failed to get restaurant details');
        }
      } else {
        console.log('❌ No restaurant found in autocomplete results');
      }
    } else {
      console.log('❌ No autocomplete predictions found');
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

async function testMultipleRestaurants() {
  console.log('\n\n🧪 Testing Multiple Restaurants\n');
  console.log('================================\n');
  
  const restaurants = [
    'Cheesecake Factory Philadelphia',
    'Pizza Hut New York',
    'EMei Restaurant Philadelphia'
  ];
  
  for (const query of restaurants) {
    console.log(`\nTesting: "${query}"`);
    console.log('-'.repeat(40));
    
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
        const restaurants = data.predictions.filter(p => p.isRestaurant);
        
        if (restaurants.length > 0) {
          console.log(`Found ${restaurants.length} restaurant(s):`);
          restaurants.forEach((r, i) => {
            console.log(`  ${i + 1}. ${r.icon} ${r.structured_formatting?.main_text || r.description}`);
            console.log(`     Place ID: ${r.place_id}`);
          });
        } else {
          console.log('No restaurants found in results');
          const locations = data.predictions.filter(p => !p.isRestaurant);
          if (locations.length > 0) {
            console.log(`Found ${locations.length} location(s) instead:`);
            locations.forEach((l, i) => {
              console.log(`  ${i + 1}. ${l.icon} ${l.description}`);
            });
          }
        }
      }
    } catch (error) {
      console.error(`Error searching for ${query}:`, error.message);
    }
  }
}

async function runTests() {
  console.log('================================');
  console.log('Direct Restaurant Navigation Test');
  console.log('================================\n');
  
  await testAutocompleteWithPlaceId();
  await testMultipleRestaurants();
  
  console.log('\n\n✅ All tests completed!');
  console.log('\nSummary: When a restaurant is selected from autocomplete,');
  console.log('it should now navigate directly to the restaurant page');
  console.log('using the place_id instead of just searching the area.');
}

runTests().catch(console.error);