// Test backend menu extraction directly
const http = require('http');

function testMenuExtraction() {
  const data = JSON.stringify({
    restaurantName: 'EMei Restaurant',
    placeId: 'ChIJn1ygGyrGxokRB71Fc7z8PpA',
    address: '915 Arch St, Philadelphia, PA 19107'
  });

  const options = {
    hostname: '127.0.0.1',
    port: 3001,
    path: '/api/extract-menu',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': data.length
    }
  };

  console.log('Testing menu extraction for EMei Restaurant...\n');

  const req = http.request(options, (res) => {
    let responseData = '';

    res.on('data', (chunk) => {
      responseData += chunk;
    });

    res.on('end', () => {
      try {
        const result = JSON.parse(responseData);
        console.log('Response received:');
        console.log('- Success:', result.success);
        console.log('- Source:', result.source);
        console.log('- Item Count:', result.itemCount);
        
        if (result.menu && result.menu.length > 0) {
          console.log('\nMenu sections:');
          result.menu.forEach(section => {
            console.log(`  [${section.title}] - ${section.items.length} items`);
          });
          
          // Show first item as sample
          if (result.menu[0].items[0]) {
            const item = result.menu[0].items[0];
            console.log('\nSample item:');
            console.log(`  Name: ${item.name}`);
            console.log(`  Price: $${item.price}`);
            console.log(`  Description: ${item.description || 'N/A'}`);
          }
        }
        
        if (result.message) {
          console.log('\nMessage:', result.message);
        }
      } catch (e) {
        console.error('Error parsing response:', e);
        console.log('Raw response:', responseData);
      }
    });
  });

  req.on('error', (error) => {
    console.error('Request error:', error);
  });

  req.write(data);
  req.end();
}

// Run the test
testMenuExtraction();