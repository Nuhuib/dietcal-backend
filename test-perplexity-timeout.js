#!/usr/bin/env node
const fetch = require('node-fetch');

async function testPerplexityWithNewTimeout() {
  console.log('🧪 Testing Perplexity API with new 45-second timeout...\n');
  
  const testRestaurant = {
    placeId: "ChIJmX2ycoR19YgRU19Qd1ytLwI",
    restaurantName: "Rumi's Kitchen Avalon",
    location: {
      address: "2550 Old Milton Pkwy, Alpharetta, GA 30009",
      city: "Alpharetta",
      state: "GA"
    },
    website: "https://www.rumiskitchen.com",
    cuisineType: ["Persian", "Middle Eastern"]
  };
  
  console.log(`🍴 Testing: ${testRestaurant.restaurantName}`);
  console.log('⏱️ Starting timer...');
  const startTime = Date.now();
  
  try {
    const response = await fetch('http://127.0.0.1:3001/api/menu/perplexity', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testRestaurant),
      timeout: 50000 // 50 seconds client timeout
    });
    
    const data = await response.json();
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    
    if (data.success) {
      console.log(`\n✅ SUCCESS in ${elapsed} seconds!`);
      console.log(`📊 Confidence: ${(data.confidence * 100).toFixed(0)}%`);
      console.log(`📋 Items: ${data.itemCount}`);
      console.log(`🏷️ Categories: ${data.menu.length}`);
      
      // Show first few items
      if (data.menu.length > 0 && data.menu[0].items.length > 0) {
        console.log('\n📝 Sample items:');
        data.menu[0].items.slice(0, 3).forEach(item => {
          console.log(`   • ${item.name} - $${item.price}`);
        });
      }
    } else {
      console.log(`\n⚠️ Failed in ${elapsed} seconds`);
      console.log(`Error: ${data.error}`);
    }
    
  } catch (error) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n❌ Error after ${elapsed} seconds:`, error.message);
  }
}

testPerplexityWithNewTimeout().catch(console.error);