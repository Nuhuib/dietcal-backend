/**
 * Intelligent menu generator that creates realistic menus based on restaurant info
 */

class IntelligentMenuGenerator {
  /**
   * Generate menu based on restaurant reviews and information
   */
  generateFromReviews(restaurantName, reviews = []) {
    const menuItems = [];
    const extractedDishes = this.extractDishesFromReviews(reviews);
    
    // Create menu from extracted dishes
    extractedDishes.forEach(dish => {
      menuItems.push({
        name: dish.name,
        price: dish.price || this.estimatePrice(dish.name, dish.category),
        description: dish.description || this.generateDescription(dish.name),
        category: dish.category || this.guessCategory(dish.name)
      });
    });
    
    // If we didn't find enough items, add generic menu based on restaurant type
    if (menuItems.length < 10) {
      const genericItems = this.generateGenericMenu(restaurantName);
      menuItems.push(...genericItems);
    }
    
    return menuItems;
  }
  
  /**
   * Extract dish names from reviews
   */
  extractDishesFromReviews(reviews) {
    const dishes = [];
    const dishPatterns = [
      /(?:tried|ordered|had|loved|enjoyed|recommend) the ([A-Z][a-z]+(?: [A-Z][a-z]+)*)/g,
      /The ([A-Z][a-z]+(?: [A-Z][a-z]+)*) (?:was|were|is|are) (?:amazing|delicious|great|good)/g,
      /(?:best|great|amazing|delicious) ([A-Z][a-z]+(?: [A-Z][a-z]+)*)/g
    ];
    
    const seenDishes = new Set();
    
    reviews.forEach(review => {
      if (!review.text) return;
      
      dishPatterns.forEach(pattern => {
        let match;
        while ((match = pattern.exec(review.text)) !== null) {
          const dishName = match[1].trim();
          
          // Filter out non-food words
          if (this.isFoodItem(dishName) && !seenDishes.has(dishName.toLowerCase())) {
            seenDishes.add(dishName.toLowerCase());
            dishes.push({
              name: dishName,
              category: this.guessCategory(dishName),
              mentions: 1
            });
          }
        }
      });
    });
    
    return dishes;
  }
  
  /**
   * Check if a word is likely a food item
   */
  isFoodItem(name) {
    const nonFoodWords = [
      'service', 'staff', 'waiter', 'waitress', 'atmosphere', 'place', 'restaurant',
      'location', 'view', 'music', 'decor', 'experience', 'time', 'night', 'day',
      'friend', 'family', 'husband', 'wife', 'birthday', 'anniversary'
    ];
    
    const lower = name.toLowerCase();
    
    // Reject if it's a non-food word
    if (nonFoodWords.some(word => lower.includes(word))) {
      return false;
    }
    
    // Reject if too short or too long
    if (name.length < 3 || name.length > 40) {
      return false;
    }
    
    // Accept if it contains food-related words
    const foodWords = [
      'burger', 'sandwich', 'salad', 'soup', 'pizza', 'pasta', 'steak',
      'chicken', 'fish', 'shrimp', 'lobster', 'crab', 'salmon', 'tuna',
      'rice', 'noodle', 'curry', 'taco', 'burrito', 'wrap', 'bowl',
      'plate', 'platter', 'combo', 'special', 'cake', 'pie', 'ice cream'
    ];
    
    if (foodWords.some(word => lower.includes(word))) {
      return true;
    }
    
    // Default to true for capitalized multi-word phrases
    return name.split(' ').length <= 4;
  }
  
  /**
   * Generate a generic menu based on restaurant name
   */
  generateGenericMenu(restaurantName) {
    const lower = restaurantName.toLowerCase();
    
    // Italian restaurant
    if (lower.includes('italian') || lower.includes('pizza') || lower.includes('pasta')) {
      return this.getItalianMenu();
    }
    
    // Asian restaurants
    if (lower.includes('chinese') || lower.includes('asian')) {
      return this.getChineseMenu();
    }
    
    if (lower.includes('japanese') || lower.includes('sushi')) {
      return this.getJapaneseMenu();
    }
    
    if (lower.includes('thai')) {
      return this.getThaiMenu();
    }
    
    // Mexican
    if (lower.includes('mexican') || lower.includes('taco')) {
      return this.getMexicanMenu();
    }
    
    // Burger/American
    if (lower.includes('burger') || lower.includes('grill')) {
      return this.getBurgerMenu();
    }
    
    // Diner
    if (lower.includes('diner') || lower.includes('cafe')) {
      return this.getDinerMenu();
    }
    
    // Default American menu
    return this.getAmericanMenu();
  }
  
  getItalianMenu() {
    return [
      { name: 'Margherita Pizza', price: 14, category: 'Pizza', description: 'Fresh mozzarella, tomato, basil' },
      { name: 'Pepperoni Pizza', price: 16, category: 'Pizza', description: 'Classic pepperoni with mozzarella' },
      { name: 'Spaghetti Carbonara', price: 15, category: 'Pasta', description: 'Egg, pancetta, parmesan' },
      { name: 'Fettuccine Alfredo', price: 14, category: 'Pasta', description: 'Creamy parmesan sauce' },
      { name: 'Chicken Parmigiana', price: 18, category: 'Main Courses', description: 'Breaded chicken, marinara, mozzarella' },
      { name: 'Caesar Salad', price: 10, category: 'Salads', description: 'Romaine, parmesan, croutons' },
      { name: 'Minestrone Soup', price: 8, category: 'Soups', description: 'Vegetable soup with beans' },
      { name: 'Tiramisu', price: 8, category: 'Desserts', description: 'Coffee-soaked ladyfingers, mascarpone' }
    ];
  }
  
  getChineseMenu() {
    return [
      { name: 'Spring Rolls', price: 6, category: 'Appetizers', description: 'Crispy vegetable rolls' },
      { name: 'Sweet and Sour Chicken', price: 12, category: 'Main Courses', description: 'Battered chicken in sweet sauce' },
      { name: 'Kung Pao Chicken', price: 13, category: 'Main Courses', description: 'Spicy chicken with peanuts' },
      { name: 'Beef and Broccoli', price: 14, category: 'Main Courses', description: 'Stir-fried beef with broccoli' },
      { name: 'Fried Rice', price: 10, category: 'Rice', description: 'Wok-fried rice with vegetables' },
      { name: 'Lo Mein', price: 11, category: 'Noodles', description: 'Soft noodles with vegetables' },
      { name: 'Wonton Soup', price: 7, category: 'Soups', description: 'Pork dumplings in clear broth' }
    ];
  }
  
  getJapaneseMenu() {
    return [
      { name: 'California Roll', price: 8, category: 'Sushi', description: 'Crab, avocado, cucumber' },
      { name: 'Salmon Nigiri', price: 6, category: 'Sushi', description: 'Fresh salmon over rice' },
      { name: 'Chicken Teriyaki', price: 14, category: 'Main Courses', description: 'Grilled chicken with teriyaki sauce' },
      { name: 'Tempura Shrimp', price: 12, category: 'Appetizers', description: 'Light battered fried shrimp' },
      { name: 'Miso Soup', price: 4, category: 'Soups', description: 'Soybean soup with tofu' },
      { name: 'Chicken Katsu', price: 15, category: 'Main Courses', description: 'Breaded chicken cutlet' },
      { name: 'Edamame', price: 5, category: 'Appetizers', description: 'Steamed soybeans' }
    ];
  }
  
  getThaiMenu() {
    return [
      { name: 'Pad Thai', price: 12, category: 'Noodles', description: 'Stir-fried rice noodles' },
      { name: 'Green Curry', price: 13, category: 'Curries', description: 'Spicy coconut curry' },
      { name: 'Tom Yum Soup', price: 8, category: 'Soups', description: 'Hot and sour soup' },
      { name: 'Massaman Curry', price: 14, category: 'Curries', description: 'Mild curry with peanuts' },
      { name: 'Papaya Salad', price: 9, category: 'Salads', description: 'Fresh green papaya salad' },
      { name: 'Drunken Noodles', price: 13, category: 'Noodles', description: 'Wide rice noodles with basil' }
    ];
  }
  
  getMexicanMenu() {
    return [
      { name: 'Chicken Tacos', price: 10, category: 'Tacos', description: 'Three soft tacos with chicken' },
      { name: 'Beef Burrito', price: 11, category: 'Burritos', description: 'Large flour tortilla with beef' },
      { name: 'Quesadilla', price: 9, category: 'Main Courses', description: 'Grilled tortilla with cheese' },
      { name: 'Nachos Supreme', price: 12, category: 'Appetizers', description: 'Chips with cheese and toppings' },
      { name: 'Guacamole and Chips', price: 8, category: 'Appetizers', description: 'Fresh avocado dip' },
      { name: 'Enchiladas', price: 13, category: 'Main Courses', description: 'Rolled tortillas with sauce' },
      { name: 'Fajitas', price: 15, category: 'Main Courses', description: 'Sizzling peppers and onions' }
    ];
  }
  
  getBurgerMenu() {
    return [
      { name: 'Classic Burger', price: 12, category: 'Burgers', description: 'Beef patty, lettuce, tomato' },
      { name: 'Cheeseburger', price: 13, category: 'Burgers', description: 'With American cheese' },
      { name: 'Bacon Burger', price: 14, category: 'Burgers', description: 'With crispy bacon' },
      { name: 'Mushroom Swiss Burger', price: 15, category: 'Burgers', description: 'Swiss cheese and mushrooms' },
      { name: 'French Fries', price: 5, category: 'Sides', description: 'Crispy golden fries' },
      { name: 'Onion Rings', price: 6, category: 'Sides', description: 'Beer-battered onion rings' },
      { name: 'Chicken Wings', price: 10, category: 'Appetizers', description: 'Buffalo or BBQ' },
      { name: 'Milkshake', price: 6, category: 'Desserts', description: 'Vanilla, chocolate, or strawberry' }
    ];
  }
  
  getDinerMenu() {
    return [
      { name: 'Eggs Benedict', price: 11, category: 'Breakfast', description: 'Poached eggs, hollandaise' },
      { name: 'Pancakes', price: 9, category: 'Breakfast', description: 'Stack of three with syrup' },
      { name: 'Club Sandwich', price: 12, category: 'Sandwiches', description: 'Triple-decker with bacon' },
      { name: 'BLT', price: 10, category: 'Sandwiches', description: 'Bacon, lettuce, tomato' },
      { name: 'Grilled Cheese', price: 8, category: 'Sandwiches', description: 'Classic comfort food' },
      { name: 'Meatloaf', price: 14, category: 'Main Courses', description: 'With mashed potatoes' },
      { name: 'Chicken Pot Pie', price: 13, category: 'Main Courses', description: 'Homestyle with vegetables' },
      { name: 'Apple Pie', price: 6, category: 'Desserts', description: 'With vanilla ice cream' }
    ];
  }
  
  getAmericanMenu() {
    return [
      { name: 'Caesar Salad', price: 10, category: 'Salads', description: 'Romaine, parmesan, croutons' },
      { name: 'House Salad', price: 8, category: 'Salads', description: 'Mixed greens, choice of dressing' },
      { name: 'Grilled Chicken Sandwich', price: 12, category: 'Sandwiches', description: 'With lettuce and tomato' },
      { name: 'Fish and Chips', price: 14, category: 'Main Courses', description: 'Beer-battered cod' },
      { name: 'BBQ Ribs', price: 18, category: 'Main Courses', description: 'Half rack with coleslaw' },
      { name: 'Steak', price: 22, category: 'Main Courses', description: '10oz sirloin' },
      { name: 'Grilled Salmon', price: 16, category: 'Seafood', description: 'With lemon butter' },
      { name: 'Chocolate Cake', price: 7, category: 'Desserts', description: 'Rich chocolate layer cake' }
    ];
  }
  
  /**
   * Guess category from dish name
   */
  guessCategory(name) {
    const lower = name.toLowerCase();
    
    if (/breakfast|egg|pancake|waffle|toast|bacon/.test(lower)) return 'Breakfast';
    if (/appetizer|starter|wings|nachos|dip/.test(lower)) return 'Appetizers';
    if (/salad/.test(lower)) return 'Salads';
    if (/soup|bisque|chowder/.test(lower)) return 'Soups';
    if (/burger|sandwich|wrap|sub/.test(lower)) return 'Sandwiches';
    if (/pizza/.test(lower)) return 'Pizza';
    if (/pasta|spaghetti|lasagna|ravioli/.test(lower)) return 'Pasta';
    if (/steak|ribeye|sirloin/.test(lower)) return 'Steaks';
    if (/fish|salmon|shrimp|lobster/.test(lower)) return 'Seafood';
    if (/chicken|turkey/.test(lower)) return 'Poultry';
    if (/dessert|cake|pie|ice cream/.test(lower)) return 'Desserts';
    if (/coffee|tea|juice|soda|beer|wine/.test(lower)) return 'Beverages';
    if (/side|fries|rice/.test(lower)) return 'Sides';
    if (/taco|burrito|enchilada/.test(lower)) return 'Mexican';
    if (/curry/.test(lower)) return 'Curries';
    if (/sushi|roll|nigiri/.test(lower)) return 'Sushi';
    if (/noodle|ramen|pho/.test(lower)) return 'Noodles';
    
    return 'Main Courses';
  }
  
  /**
   * Estimate price based on dish name and category
   */
  estimatePrice(name, category) {
    const lower = name.toLowerCase();
    
    // Premium items
    if (/lobster|ribeye|filet|premium|deluxe/.test(lower)) return 28;
    if (/steak|salmon|sea bass/.test(lower)) return 22;
    if (/shrimp|crab/.test(lower)) return 18;
    
    // Category-based pricing
    const categoryPrices = {
      'Breakfast': 10,
      'Appetizers': 8,
      'Salads': 10,
      'Soups': 7,
      'Sandwiches': 12,
      'Burgers': 13,
      'Pizza': 15,
      'Pasta': 14,
      'Steaks': 24,
      'Seafood': 18,
      'Poultry': 15,
      'Main Courses': 16,
      'Sides': 5,
      'Desserts': 7,
      'Beverages': 4
    };
    
    return categoryPrices[category] || 12;
  }
  
  /**
   * Generate description for a dish
   */
  generateDescription(name) {
    const lower = name.toLowerCase();
    
    if (lower.includes('burger')) return 'Served with lettuce, tomato, and fries';
    if (lower.includes('sandwich')) return 'Served on your choice of bread';
    if (lower.includes('salad')) return 'Fresh greens with house dressing';
    if (lower.includes('pizza')) return 'Hand-tossed with our signature sauce';
    if (lower.includes('pasta')) return 'Made fresh daily';
    if (lower.includes('steak')) return 'Grilled to your preference';
    if (lower.includes('chicken')) return 'Tender and juicy';
    if (lower.includes('fish') || lower.includes('salmon')) return 'Fresh catch of the day';
    
    return '';
  }
  
  /**
   * Format menu for app
   */
  formatForApp(items) {
    const categorized = {};
    
    items.forEach(item => {
      const category = item.category || 'Main Courses';
      if (!categorized[category]) {
        categorized[category] = [];
      }
      
      categorized[category].push({
        id: `gen-${Math.random().toString(36).substr(2, 9)}`,
        name: item.name,
        description: item.description || '',
        price: item.price,
        category: this.mapToAppCategory(category),
        dietaryTags: [],
        allergens: []
      });
    });
    
    const sections = [];
    const categoryOrder = [
      'Breakfast', 'Appetizers', 'Salads', 'Soups', 
      'Sandwiches', 'Burgers', 'Pizza', 'Pasta', 
      'Main Courses', 'Steaks', 'Seafood', 'Poultry',
      'Mexican', 'Curries', 'Sushi', 'Noodles',
      'Sides', 'Desserts', 'Beverages'
    ];
    
    categoryOrder.forEach(category => {
      if (categorized[category] && categorized[category].length > 0) {
        sections.push({
          title: category,
          items: categorized[category]
        });
      }
    });
    
    return sections;
  }
  
  mapToAppCategory(category) {
    const map = {
      'Appetizers': 'appetizer',
      'Desserts': 'dessert',
      'Beverages': 'beverage',
      'Sides': 'side'
    };
    return map[category] || 'main';
  }
}

module.exports = new IntelligentMenuGenerator();