# DietCal Backend

Backend service for the DietCal mobile app. Provides API endpoints for restaurant search and menu extraction.

## Deploy to Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy)

## Environment Variables

- `GOOGLE_PLACES_API_KEY` - Your Google Places API key
- `GOOGLE_CLOUD_VISION_API_KEY` - (Optional) For OCR menu extraction
- `PERPLEXITY_API_KEY` - (Optional) For AI menu extraction
- `PORT` - Server port (default: 3001)

## Local Development

```bash
npm install
npm start
```

## API Endpoints

- `/health` - Health check
- `/api/search-restaurants` - Search restaurants with dietary filters
- `/api/place-details` - Get detailed place information
- `/api/menu/perplexity` - Extract menu using AI
- `/api/autocomplete` - Location autocomplete