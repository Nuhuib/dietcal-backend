const axios = require('axios');
require('dotenv').config();

const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;

// Test different API approaches to find menu photos
async function exploreMenuPhotoOptions(placeId) {
  console.log('\n🔍 Exploring Menu Photo Detection Options');
  console.log('=' .repeat(60));
  
  try {
    // Option 1: Try Place Details with all photo-related fields
    console.log('\n1️⃣ Testing Place Details API with extended fields...');
    const detailsUrl = 'https://maps.googleapis.com/maps/api/place/details/json';
    
    const response = await axios.get(detailsUrl, {
      params: {
        place_id: placeId,
        fields: 'photos,name,editorial_summary,user_ratings_total',
        key: GOOGLE_PLACES_API_KEY,
        language: 'en'
      }
    });
    
    if (response.data.result && response.data.result.photos) {
      const photos = response.data.result.photos;
      console.log(`   Found ${photos.length} photos`);
      
      // Analyze photo metadata
      console.log('\n   📸 Analyzing photo metadata:');
      photos.slice(0, 3).forEach((photo, idx) => {
        console.log(`   Photo ${idx + 1}:`);
        console.log(`     - Dimensions: ${photo.width}x${photo.height}`);
        console.log(`     - Aspect Ratio: ${(photo.width/photo.height).toFixed(2)}`);
        if (photo.html_attributions && photo.html_attributions.length > 0) {
          console.log(`     - Attribution: ${photo.html_attributions[0].substring(0, 100)}`);
        }
        // Check for any additional metadata
        const photoKeys = Object.keys(photo);
        const extraKeys = photoKeys.filter(k => !['height', 'width', 'photo_reference', 'html_attributions'].includes(k));
        if (extraKeys.length > 0) {
          console.log(`     - Extra metadata: ${extraKeys.join(', ')}`);
        }
      });
    }
    
    // Option 2: Try Place Photos endpoint directly
    console.log('\n2️⃣ Testing Place Photos endpoint...');
    // Note: The Place Photos endpoint only returns the image, not metadata
    // But we can try to get photo metadata through other means
    
    // Option 3: Check if we can use Google Maps search parameters
    console.log('\n3️⃣ Checking for menu-specific search capabilities...');
    console.log('   ⚠️  Google Places API doesn\'t provide direct access to menu section');
    console.log('   ℹ️  Menu photos on Google Maps web/app are categorized differently');
    
    // Option 4: Text Search with menu keywords
    console.log('\n4️⃣ Testing Text Search with menu keywords...');
    const textSearchUrl = 'https://maps.googleapis.com/maps/api/place/textsearch/json';
    
    const menuSearchResponse = await axios.get(textSearchUrl, {
      params: {
        query: `${response.data.result.name} menu`,
        key: GOOGLE_PLACES_API_KEY
      }
    });
    
    if (menuSearchResponse.data.status === 'OK' && menuSearchResponse.data.results.length > 0) {
      const result = menuSearchResponse.data.results[0];
      console.log(`   Found: ${result.name}`);
      console.log(`   Place ID matches: ${result.place_id === placeId}`);
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Alternative approaches
async function suggestAlternatives() {
  console.log('\n💡 Alternative Approaches for Getting Menu Photos:');
  console.log('=' .repeat(60));
  
  console.log('\n1. Google My Business API (requires business ownership):');
  console.log('   - Business owners can upload menu photos directly');
  console.log('   - Requires OAuth and business verification');
  
  console.log('\n2. Web Scraping Google Maps (not recommended):');
  console.log('   - Against Google\'s Terms of Service');
  console.log('   - Would require browser automation (Puppeteer/Playwright)');
  console.log('   - Unreliable and could break with UI changes');
  
  console.log('\n3. Google Search API with Image Search:');
  console.log('   - Search for "[restaurant name] menu" in Google Images');
  console.log('   - May find menu photos from various sources');
  console.log('   - Requires Google Custom Search API');
  
  console.log('\n4. Direct Restaurant Website Scraping:');
  console.log('   - Many restaurants post menus on their websites');
  console.log('   - More reliable than photo OCR');
  console.log('   - Can get structured menu data');
  
  console.log('\n5. Third-party Menu APIs:');
  console.log('   - Services like Zomato, Yelp, DoorDash, Uber Eats');
  console.log('   - Often have menu data via their APIs');
  console.log('   - May require API keys and have rate limits');
  
  console.log('\n6. Crowdsourcing within your app:');
  console.log('   - Allow users to upload/verify menu photos');
  console.log('   - Build your own menu database over time');
  console.log('   - Most reliable long-term solution');
}

// Test with Google Custom Search API for menu images
async function testGoogleImageSearch(restaurantName) {
  console.log('\n🔍 Testing Google Custom Search for Menu Images');
  console.log('=' .repeat(60));
  
  // Note: This requires setting up Google Custom Search API
  // and creating a Custom Search Engine
  
  console.log('\nTo use Google Custom Search API:');
  console.log('1. Enable Custom Search API in Google Cloud Console');
  console.log('2. Create a Custom Search Engine at https://cse.google.com');
  console.log('3. Get your Search Engine ID (cx parameter)');
  console.log('4. Use the API like this:');
  
  console.log('\n```javascript');
  console.log('const searchUrl = "https://www.googleapis.com/customsearch/v1";');
  console.log('const params = {');
  console.log('  key: YOUR_API_KEY,');
  console.log('  cx: YOUR_SEARCH_ENGINE_ID,');
  console.log(`  q: "${restaurantName} menu",`);
  console.log('  searchType: "image",');
  console.log('  num: 10');
  console.log('};');
  console.log('```');
}

async function main() {
  console.log('🍽️  Menu Photo Detection Research');
  console.log('=' .repeat(60));
  
  // Test with a known restaurant
  const testPlaceId = 'ChIJG-PkK4-AhYARxW6vm0X9kCQ'; // Cheesecake Factory SF
  
  await exploreMenuPhotoOptions(testPlaceId);
  await suggestAlternatives();
  await testGoogleImageSearch('Cheesecake Factory San Francisco');
  
  console.log('\n📊 Summary:');
  console.log('=' .repeat(60));
  console.log('• Google Places API doesn\'t distinguish menu photos');
  console.log('• Menu section on Google Maps uses internal categorization');
  console.log('• Best current approach: Score photos by aspect ratio + OCR');
  console.log('• Consider implementing multiple fallback strategies');
}

main();