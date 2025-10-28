#!/usr/bin/env node
require('dotenv').config();
const PerplexityMenuService = require('./perplexityMenuService');
const { getCacheInstance } = require('./menuCacheService');

// Initialize services
const perplexityService = new PerplexityMenuService(process.env.PERPLEXITY_API_KEY);
const cache = getCacheInstance();

// Test restaurants with different scenarios
const testRestaurants = [
  {
    name: "The Cheesecake Factory",
    placeId: "ChIJxcaEUC5_j4ARdTIRmBEmC08",
    location: {
      address: "251 Geary St, San Francisco, CA 94102",
      city: "San Francisco",
      state: "CA"
    },
    website: "https://www.thecheesecakefactory.com",
    cuisineType: ["American", "Desserts"]
  },
  {
    name: "In-N-Out Burger",
    placeId: "ChIJ2QH9NB94j4ARK6KZVMpOlxc",
    location: {
      address: "333 Jefferson St, San Francisco, CA 94133",
      city: "San Francisco", 
      state: "CA"
    },
    website: null,
    cuisineType: ["Fast Food", "Burgers"]
  },
  {
    name: "House of Prime Rib",
    placeId: "ChIJa4uex5iAhYARwE3z-5V14J4",
    location: {
      address: "1906 Van Ness Ave, San Francisco, CA 94109",
      city: "San Francisco",
      state: "CA"
    },
    website: "https://houseofprimerib.net",
    cuisineType: ["Steakhouse", "American"]
  },
  {
    name: "Tartine Bakery",
    placeId: "ChIJ7cDx4Kx-j4ARiW1v0uM5GyI",
    location: {
      address: "600 Guerrero St, San Francisco, CA 94110",
      city: "San Francisco",
      state: "CA"
    },
    website: null,
    cuisineType: ["Bakery", "Cafe"]
  }
];

async function testPerplexityService() {
  console.log('🚀 Testing Perplexity Menu Service\n');
  console.log('=' .repeat(60));
  
  if (!process.env.PERPLEXITY_API_KEY) {
    console.error('❌ PERPLEXITY_API_KEY not found in environment variables!');
    console.log('Please add it to your .env file');
    process.exit(1);
  }
  
  for (const restaurant of testRestaurants) {
    console.log(`\n🍴 Testing: ${restaurant.name}`);
    console.log('-'.repeat(40));
    
    try {
      const startTime = Date.now();
      
      // Test with caching
      const result = await perplexityService.getMenuWithCache(restaurant, cache);
      
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
      
      if (result.success) {
        console.log(`✅ Success! Retrieved menu in ${elapsed}s`);
        console.log(`📊 Confidence: ${(result.confidence * 100).toFixed(0)}%`);
        console.log(`📋 Total Items: ${result.totalItems}`);
        console.log(`🏷️ Categories: ${Object.keys(result.menu).join(', ')}`);
        
        // Show sample items from first category
        const firstCategory = Object.keys(result.menu)[0];
        if (firstCategory && result.menu[firstCategory].length > 0) {
          console.log(`\n📝 Sample items from "${firstCategory}":`);
          result.menu[firstCategory].slice(0, 3).forEach(item => {
            console.log(`   • ${item.name} - $${item.price || '0.00'}`);
            if (item.description) {
              console.log(`     ${item.description.substring(0, 60)}...`);
            }
          });
        }
      } else {
        console.log(`❌ Failed to extract menu in ${elapsed}s`);
        console.log(`   Error: ${result.error}`);
      }
      
    } catch (error) {
      console.error(`❌ Error testing ${restaurant.name}:`, error.message);
    }
    
    // Add delay between requests to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 Cache Statistics:');
  console.log(cache.getStats());
  console.log('='.repeat(60));
  console.log('\n✅ Testing complete!');
}

// Run the test
testPerplexityService().catch(console.error);