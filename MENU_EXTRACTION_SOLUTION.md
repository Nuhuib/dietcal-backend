# Menu Extraction Solution for DietCal

## Overview
Since Google Places API doesn't provide direct access to the "Menu" section that users see on Google Maps, I've implemented a multi-strategy approach to extract menu data from restaurants.

## Current Implementation

### 1. **Enhanced Menu Extractor** (`enhancedMenuExtractor.js`)
A comprehensive solution that uses multiple strategies to get menu data:

#### Available Strategies:
1. **OCR from Google Maps Photos** ✅ (Working)
   - Scores photos based on aspect ratio (portrait photos likely menus)
   - Uses Google Cloud Vision API for text extraction
   - Filters photos with scores: portrait orientation (+100), high resolution (+30)
   - Processes up to 5 photos per restaurant

2. **Website Scraping** ✅ (Implemented)
   - Extracts restaurant website from Google Places
   - Attempts to find menu pages (/menu, /menus, etc.)
   - Parses HTML for menu items and prices
   - Uses cheerio for HTML parsing

3. **Google Image Search** 🔧 (Requires Setup)
   - Search for "[restaurant name] menu" images
   - Requires Google Custom Search API setup
   - Can find menus from various sources

4. **Third-party APIs** 🔧 (Future Integration)
   - Placeholder for Yelp, Zomato, DoorDash APIs
   - Many have menu data available

### 2. **API Endpoints**

#### `/api/extract-menu-enhanced`
```javascript
POST /api/extract-menu-enhanced
{
  "placeId": "ChIJG-PkK4-AhYARxW6vm0X9kCQ",
  "strategies": ["ocr", "website", "search", "third_party"]
}
```

Response:
```javascript
{
  "success": true,
  "placeId": "...",
  "menu": {
    "Appetizers": [
      { "name": "Spring Rolls", "price": 8.95, "description": "..." }
    ],
    "Main Courses": [...]
  },
  "sources": ["google_maps_photos", "restaurant_website"],
  "totalItems": 50,
  "metadata": {
    "name": "Restaurant Name",
    "website": "https://...",
    "rating": 4.5
  }
}
```

## Key Improvements Made

1. **Smart Photo Selection Algorithm**
   - Prioritizes portrait-oriented photos (aspect ratio < 0.7 gets +100 score)
   - Checks for "menu" keywords in photo attributions
   - Filters out landscape photos (likely storefront/interior shots)

2. **Enhanced OCR Processing**
   - Uses DOCUMENT_TEXT_DETECTION for better structured text
   - Image preprocessing with sharp (normalize, sharpen)
   - Better text parsing with price pattern recognition

3. **Multiple Fallback Strategies**
   - If OCR fails, tries website scraping
   - Can combine data from multiple sources
   - Deduplicates menu items across sources

## Limitations & Workarounds

### What We Can't Do:
- **Access Google Maps "Menu" section directly** - This uses internal Google categorization not exposed in the API
- **Guarantee menu photos** - We can only score photos by likelihood
- **100% accuracy** - OCR quality depends on photo quality

### Recommended Workarounds:

1. **Crowdsourcing in Your App**
   - Allow users to upload/verify menu photos
   - Let users correct OCR mistakes
   - Build your own menu database over time

2. **Caching Strategy**
   - Cache extracted menus locally
   - Refresh periodically or on user request
   - Store successful extractions in your database

3. **User Feedback Loop**
   - Add "Report incorrect menu" option
   - Allow manual menu entry
   - Rate menu accuracy

## Setup Requirements

### For OCR (Currently Working):
- ✅ Google Places API key
- ✅ Google Cloud Vision API key
- ✅ Billing enabled on Google Cloud project

### For Google Image Search (Optional):
1. Enable Custom Search API in Google Cloud Console
2. Create Custom Search Engine at https://cse.google.com
3. Get Search Engine ID (cx parameter)
4. Update code with cx ID

### For Website Scraping (Working):
- ✅ No additional setup needed
- Uses cheerio for HTML parsing

## Testing

Run tests with:
```bash
# Test enhanced extraction
node test-enhanced-extraction.js

# Test with chain restaurants (better menu coverage)
node test-chain-restaurants.js

# Test specific restaurant
node test-sf-restaurant.js
```

## Integration with Mobile App

Update your React Native app to use the enhanced endpoint:

```javascript
// In restaurant detail screen
const extractMenu = async (placeId) => {
  try {
    const response = await fetch('http://your-server:3001/api/extract-menu-enhanced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        placeId: placeId,
        strategies: ['ocr', 'website'] // Choose strategies
      })
    });
    
    const data = await response.json();
    if (data.success) {
      // Display menu
      setMenu(data.menu);
      setMenuSource(data.sources);
    }
  } catch (error) {
    console.error('Menu extraction failed:', error);
  }
};
```

## Future Improvements

1. **Machine Learning**
   - Train model to identify menu photos
   - Improve OCR accuracy for menu-specific text

2. **Third-party Integrations**
   - Yelp Fusion API for menu data
   - OpenTable reservations + menus
   - Delivery apps APIs

3. **User Contributions**
   - In-app photo upload
   - Menu verification system
   - Gamification for contributions

4. **Performance**
   - Implement Redis caching
   - Background job processing
   - CDN for processed menus

## Conclusion

While we can't directly access the user-uploaded menu photos in Google Maps' "Menu" section, this solution provides a robust alternative that:
- Successfully extracts text from restaurant photos
- Falls back to website scraping
- Can be extended with additional data sources
- Improves over time with user contributions

The best long-term solution is to build your own menu database through a combination of automated extraction and user contributions.