# Setting up Documenu API for Real Menu Data

## What is Documenu?
Documenu (also known as USMenus) is a comprehensive restaurant menu database with over 600,000 US restaurants. It provides real, accurate menu data including items, prices, and descriptions.

## How to Get Your RapidAPI Key

1. **Sign up for RapidAPI** (free):
   - Go to https://rapidapi.com/auth/sign-up
   - Create a free account

2. **Subscribe to Documenu API**:
   - Visit https://rapidapi.com/restaurantmenus/api/documenu
   - Click "Subscribe to Test" 
   - Select the "Basic" plan (free tier includes 500 requests/month)

3. **Get your API Key**:
   - After subscribing, you'll see your API key in the "X-RapidAPI-Key" field
   - Copy this key

4. **Add the key to your .env file**:
   - Open `/Users/niza/dietcal/backend/.env`
   - Replace `your_rapidapi_key_here` with your actual API key
   - Example: `RAPIDAPI_KEY=abc123xyz789yourActualKeyHere`

5. **Restart the backend server**:
   ```bash
   cd /Users/niza/dietcal/backend
   pkill -f "node.*standalone-server.js"
   node standalone-server.js > server.log 2>&1 &
   ```

## Testing with EMei Restaurant

Once configured, the app will automatically use Documenu to fetch real menu data for EMei Restaurant Philadelphia. You'll see:
- A "✅ Real Menu" badge in the app
- Actual menu items with current prices
- Menu sections organized as they appear in the restaurant

## API Limits
- Free tier: 500 requests/month
- Each restaurant search counts as 1 request
- Getting detailed menu counts as another request

## Troubleshooting
- If you see "API key not configured" in the logs, check your .env file
- If you see "Restaurant not found in Documenu", the restaurant might not be in their database
- The app will fall back to OCR and generated menus if Documenu fails