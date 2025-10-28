// Test with real Toast restaurants

const toastRestaurants = [
  {
    name: "EMei Restaurant",
    toastUrl: "https://order.toasttab.com/order-and-pay/emei-restaurant-915-arch-st-philadelphia-pa-19107/",
    location: "Philadelphia, PA"
  },
  {
    name: "Weekend Burgers",
    toastUrl: "https://order.toasttab.com/online/weekend-burgers-restaurant/",
    location: "National Turnpike"
  },
  {
    name: "Trattoria Totaro",
    toastUrl: "https://order.toasttab.com/online/trattoria-totaro-639-spring-mill-ave/",
    location: "Spring Mill Ave"
  }
];

async function testToastRestaurant(restaurant) {
  console.log(`\n🍽️ Testing: ${restaurant.name} (${restaurant.location})`);
  console.log(`📍 Toast URL: ${restaurant.toastUrl}`);
  
  const response = await fetch('http://127.0.0.1:3001/api/extract-menu', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      placeId: 'test-' + restaurant.name.toLowerCase().replace(/\s+/g, '-'),
      restaurantName: restaurant.name,
      websiteUrl: restaurant.toastUrl
    })
  });
  
  const data = await response.json();
  
  if (data.success) {
    console.log(`✅ Success! Source: ${data.source}`);
    console.log(`📊 Extracted ${data.itemCount} menu items`);
    
    if (data.menu && data.menu.length > 0) {
      console.log('\n📋 Menu Categories:');
      data.menu.forEach(section => {
        console.log(`  - ${section.title}: ${section.items.length} items`);
      });
      
      // Show first few items
      const firstSection = data.menu[0];
      if (firstSection && firstSection.items.length > 0) {
        console.log(`\n🍴 Sample items from ${firstSection.title}:`);
        firstSection.items.slice(0, 3).forEach(item => {
          console.log(`  - ${item.name}: $${item.price}`);
          if (item.description) {
            console.log(`    ${item.description}`);
          }
        });
      }
    }
  } else {
    console.log(`❌ Failed to extract menu`);
    console.log(`   Message: ${data.message}`);
  }
}

async function testAll() {
  console.log('🧪 Testing Real Toast Restaurants');
  console.log('================================\n');
  
  for (const restaurant of toastRestaurants) {
    await testToastRestaurant(restaurant);
    console.log('\n---');
  }
}

testAll().catch(console.error);