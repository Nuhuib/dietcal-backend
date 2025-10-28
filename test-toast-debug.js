const toastExtractor = require('./toastMenuExtractor');

async function debugToast() {
  const toastUrl = "https://order.toasttab.com/online/weekend-burgers-restaurant/";
  
  console.log('🔍 Testing Toast extraction directly...');
  console.log('URL:', toastUrl);
  
  // Test if it's recognized as Toast
  console.log('\n1. Is Toast URL?', toastExtractor.isToastUrl(toastUrl));
  
  // Try to extract menu
  console.log('\n2. Extracting menu from Toast page...');
  const result = await toastExtractor.extractMenuFromToast(toastUrl);
  
  console.log('\nResult:');
  console.log('  Success:', result.success);
  console.log('  Items found:', result.items ? result.items.length : 0);
  
  if (result.items && result.items.length > 0) {
    console.log('\nFirst 5 items:');
    result.items.slice(0, 5).forEach(item => {
      console.log(`  - ${item.name}: $${item.price}`);
    });
  } else {
    console.log('\n❌ No items extracted');
    
    // Let's fetch the page and see what we get
    console.log('\n3. Fetching page to debug...');
    toastExtractor.fetchPage(toastUrl, (err, html) => {
      if (err) {
        console.error('Error fetching:', err);
      } else {
        console.log('HTML length:', html.length);
        console.log('Contains "menu":', html.toLowerCase().includes('menu'));
        console.log('Contains "order":', html.toLowerCase().includes('order'));
        console.log('Contains "$":', html.includes('$'));
        
        // Check for common Toast patterns
        console.log('\nChecking for Toast patterns:');
        console.log('  Contains "__NEXT_DATA__":', html.includes('__NEXT_DATA__'));
        console.log('  Contains "toasttab":', html.toLowerCase().includes('toasttab'));
        console.log('  Contains "data-testid":', html.includes('data-testid'));
        
        // Save a sample of the HTML for inspection
        const fs = require('fs');
        fs.writeFileSync('toast-page-sample.html', html.substring(0, 10000));
        console.log('\n📄 Saved first 10KB of HTML to toast-page-sample.html for inspection');
      }
    });
  }
}

debugToast().catch(console.error);