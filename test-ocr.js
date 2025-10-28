const ocrExtractor = require('./ocrMenuExtractor');

// Test with a known menu image URL
const testImageUrl = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRLe5T46BYJQqEhPtsUYU8cJMp1lzPxSlrT8g&s';

console.log('Testing OCR with sample menu image...');

ocrExtractor.performOCR(testImageUrl).then(text => {
  if (text) {
    console.log('✅ OCR extracted text:');
    console.log(text.substring(0, 500));
    
    const items = ocrExtractor.parseMenuFromText(text);
    console.log(`\n📋 Found ${items.length} menu items:`);
    items.slice(0, 5).forEach(item => {
      console.log(`  - ${item.name}: $${item.price}`);
    });
  } else {
    console.log('❌ OCR failed - no text extracted');
  }
}).catch(err => {
  console.error('❌ Error:', err);
});