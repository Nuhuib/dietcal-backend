const toastExtractor = require('./toastMenuExtractor');

// Test with a known Toast URL or website
async function testToast() {
  console.log('Testing Toast extraction...\n');
  
  // Test URL detection
  const testUrls = [
    'https://order.toasttab.com/online/example',
    'https://www.restaurant.com',
    'https://www.toasttab.com/restaurants/example'
  ];
  
  console.log('Testing URL detection:');
  testUrls.forEach(url => {
    console.log(`  ${url}: ${toastExtractor.isToastUrl(url) ? '✅ Toast' : '❌ Not Toast'}`);
  });
  
  // Test finding Toast URL from a website
  console.log('\nTesting Toast URL discovery from website...');
  const websiteUrl = 'https://www.example-restaurant.com'; // Replace with actual restaurant
  const toastUrl = await toastExtractor.findToastUrl(websiteUrl);
  
  if (toastUrl) {
    console.log(`✅ Found Toast URL: ${toastUrl}`);
    
    // Test menu extraction
    console.log('\nExtracting menu from Toast...');
    const result = await toastExtractor.extractMenuFromToast(toastUrl);
    
    if (result.success) {
      console.log(`✅ Extracted ${result.items.length} menu items`);
      console.log('\nFirst 5 items:');
      result.items.slice(0, 5).forEach(item => {
        console.log(`  - ${item.name}: $${item.price}`);
        if (item.description) {
          console.log(`    ${item.description}`);
        }
      });
    } else {
      console.log('❌ Failed to extract menu');
    }
  } else {
    console.log('❌ No Toast URL found');
  }
}

testToast().catch(console.error);