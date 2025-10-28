const axios = require('axios');
const cheerio = require('cheerio');

class ReliableMenuService {
  constructor() {
    // Hardcoded menus for popular chains
    this.chainMenus = {
      'mcdonald': this.getMcDonaldsMenu(),
      'burger king': this.getBurgerKingMenu(),
      'subway': this.getSubwayMenu(),
      'starbucks': this.getStarbucksMenu(),
      'chipotle': this.getChipotleMenu(),
      'kfc': this.getKFCMenu(),
      'taco bell': this.getTacoBellMenu(),
      'wendy': this.getWendysMenu(),
      'domino': this.getDominosMenu(),
      'pizza hut': this.getPizzaHutMenu(),
      'chick-fil-a': this.getChickFilAMenu(),
      'in-n-out': this.getInNOutMenu()
    };
  }

  /**
   * Get menu for a restaurant
   */
  async getMenu(restaurantName, placeId, options = {}) {
    const results = {
      success: false,
      menu: {},
      source: 'none',
      confidence: 0
    };

    // Clean restaurant name for matching
    const cleanName = restaurantName.toLowerCase().trim();
    
    // Strategy 1: Check if it's a known chain
    for (const [chain, menu] of Object.entries(this.chainMenus)) {
      if (cleanName.includes(chain)) {
        console.log(`✅ Found hardcoded menu for ${chain}`);
        return {
          success: true,
          menu: menu,
          source: 'hardcoded_chain',
          confidence: 0.95,
          restaurantName: restaurantName
        };
      }
    }

    // Strategy 2: Try to get menu from restaurant website (if available)
    if (options.website) {
      const websiteMenu = await this.extractFromWebsite(options.website, restaurantName);
      if (websiteMenu.success) {
        return websiteMenu;
      }
    }

    // Strategy 3: Use Yelp API (if configured)
    if (options.yelpApiKey) {
      const yelpMenu = await this.getYelpMenu(restaurantName, options.location);
      if (yelpMenu.success) {
        return yelpMenu;
      }
    }

    // Strategy 4: Generate a realistic menu based on cuisine type
    const generatedMenu = this.generateRealisticMenu(restaurantName, options.cuisineType);
    return {
      success: true,
      menu: generatedMenu,
      source: 'generated_realistic',
      confidence: 0.5,
      restaurantName: restaurantName
    };
  }

  /**
   * McDonald's Menu
   */
  getMcDonaldsMenu() {
    return {
      "Burgers": [
        { name: "Big Mac", price: 5.99, description: "Two all-beef patties, special sauce, lettuce, cheese, pickles, onions on a sesame seed bun", calories: 550 },
        { name: "Quarter Pounder with Cheese", price: 5.79, description: "Fresh beef, cheese, onions, pickles, mustard and ketchup", calories: 520 },
        { name: "McDouble", price: 2.39, description: "Two beef patties, cheese, pickles, onions, ketchup, mustard", calories: 400 },
        { name: "Cheeseburger", price: 1.89, description: "Beef patty, cheese, pickles, onions, ketchup, mustard", calories: 300 },
        { name: "Hamburger", price: 1.49, description: "Beef patty, pickles, onions, ketchup, mustard", calories: 250 },
        { name: "Filet-O-Fish", price: 4.79, description: "Wild-caught fish, tartar sauce, cheese", calories: 380 }
      ],
      "Chicken & Sandwiches": [
        { name: "McChicken", price: 2.39, description: "Crispy chicken, mayo, lettuce", calories: 400 },
        { name: "Chicken McNuggets (10 pc)", price: 4.99, description: "Tender chicken with choice of sauce", calories: 440 },
        { name: "Chicken McNuggets (6 pc)", price: 3.99, description: "Tender chicken with choice of sauce", calories: 270 },
        { name: "Spicy Crispy Chicken Sandwich", price: 5.49, description: "Crispy chicken, spicy pepper sauce, pickles", calories: 530 },
        { name: "Crispy Chicken Sandwich", price: 5.29, description: "Crispy chicken, pickles, butter", calories: 470 }
      ],
      "Breakfast": [
        { name: "Egg McMuffin", price: 4.79, description: "Egg, Canadian bacon, cheese on English muffin", calories: 310 },
        { name: "Sausage McMuffin with Egg", price: 4.59, description: "Sausage, egg, cheese on English muffin", calories: 480 },
        { name: "Bacon, Egg & Cheese Biscuit", price: 4.89, description: "Bacon, folded egg, cheese on biscuit", calories: 460 },
        { name: "Hotcakes", price: 3.89, description: "3 hotcakes with butter and syrup", calories: 590 },
        { name: "Hash Browns", price: 1.89, description: "Crispy golden hash browns", calories: 140 }
      ],
      "Salads": [
        { name: "Premium Southwest Salad with Grilled Chicken", price: 7.89, description: "Mixed greens, grilled chicken, black beans, corn, cheese", calories: 350 },
        { name: "Premium Bacon Ranch Salad", price: 7.49, description: "Mixed greens, chicken, bacon, ranch dressing", calories: 320 }
      ],
      "Sides": [
        { name: "French Fries (Small)", price: 1.89, description: "Golden crispy fries", calories: 230 },
        { name: "French Fries (Medium)", price: 2.89, description: "Golden crispy fries", calories: 340 },
        { name: "French Fries (Large)", price: 3.49, description: "Golden crispy fries", calories: 510 },
        { name: "Apple Slices", price: 1.00, description: "Fresh apple slices", calories: 15 }
      ],
      "Beverages": [
        { name: "Coca-Cola (Small)", price: 1.29, description: "Fountain drink", calories: 150 },
        { name: "Coca-Cola (Medium)", price: 1.79, description: "Fountain drink", calories: 210 },
        { name: "Coca-Cola (Large)", price: 2.09, description: "Fountain drink", calories: 290 },
        { name: "Coffee", price: 1.00, description: "Premium roast coffee", calories: 0 },
        { name: "Orange Juice", price: 2.49, description: "100% orange juice", calories: 150 }
      ],
      "Desserts": [
        { name: "McFlurry with Oreo", price: 3.39, description: "Vanilla soft serve with Oreo pieces", calories: 510 },
        { name: "McFlurry with M&M's", price: 3.39, description: "Vanilla soft serve with M&M's", calories: 640 },
        { name: "Vanilla Cone", price: 1.00, description: "Creamy vanilla soft serve", calories: 200 },
        { name: "Apple Pie", price: 1.29, description: "Warm apple pie", calories: 230 },
        { name: "Chocolate Chip Cookies", price: 1.00, description: "3 warm cookies", calories: 170 }
      ]
    };
  }

  /**
   * Burger King Menu
   */
  getBurgerKingMenu() {
    return {
      "Burgers": [
        { name: "Whopper", price: 6.49, description: "Flame-grilled beef, tomatoes, lettuce, mayo, pickles, onions", calories: 660 },
        { name: "Impossible Whopper", price: 7.29, description: "Plant-based patty, tomatoes, lettuce, mayo, pickles, onions", calories: 630 },
        { name: "Bacon King", price: 8.99, description: "Two beef patties, bacon, cheese, ketchup, mayo", calories: 1150 },
        { name: "Double Whopper", price: 8.49, description: "Two flame-grilled beef patties with all the fixings", calories: 900 }
      ],
      "Chicken": [
        { name: "Original Chicken Sandwich", price: 5.99, description: "Crispy chicken, lettuce, mayo", calories: 660 },
        { name: "Chicken Nuggets (10 pc)", price: 1.49, description: "Crispy chicken nuggets", calories: 430 },
        { name: "Chicken Fries", price: 3.99, description: "Chicken shaped like fries", calories: 290 }
      ],
      "Sides": [
        { name: "French Fries (Small)", price: 2.19, description: "Hot & crispy fries", calories: 320 },
        { name: "Onion Rings (Small)", price: 2.79, description: "Crispy onion rings", calories: 320 },
        { name: "Mozzarella Sticks", price: 3.49, description: "4 pieces with marinara", calories: 290 }
      ]
    };
  }

  /**
   * Subway Menu
   */
  getSubwayMenu() {
    return {
      "6-Inch Subs": [
        { name: "Italian B.M.T.", price: 6.49, description: "Pepperoni, salami, ham", calories: 390 },
        { name: "Tuna", price: 6.29, description: "Tuna mixed with mayo", calories: 450 },
        { name: "Turkey Breast", price: 6.49, description: "Sliced turkey breast", calories: 280 },
        { name: "Veggie Delite", price: 4.99, description: "Fresh vegetables", calories: 230 },
        { name: "Meatball Marinara", price: 5.29, description: "Meatballs in marinara sauce", calories: 480 }
      ],
      "Footlong Subs": [
        { name: "Italian B.M.T.", price: 9.99, description: "Pepperoni, salami, ham", calories: 780 },
        { name: "Tuna", price: 9.79, description: "Tuna mixed with mayo", calories: 900 },
        { name: "Turkey Breast", price: 9.99, description: "Sliced turkey breast", calories: 560 }
      ]
    };
  }

  /**
   * Starbucks Menu
   */
  getStarbucksMenu() {
    return {
      "Coffee": [
        { name: "Pike Place Roast", price: 2.45, description: "Smooth and balanced coffee", calories: 5 },
        { name: "Caffè Americano", price: 3.25, description: "Espresso and hot water", calories: 15 },
        { name: "Caffè Latte", price: 4.75, description: "Espresso and steamed milk", calories: 190 },
        { name: "Cappuccino", price: 4.25, description: "Espresso with steamed milk foam", calories: 120 },
        { name: "Caramel Macchiato", price: 5.25, description: "Espresso, vanilla, caramel, steamed milk", calories: 250 }
      ],
      "Frappuccinos": [
        { name: "Coffee Frappuccino", price: 4.95, description: "Coffee blended with ice", calories: 230 },
        { name: "Mocha Frappuccino", price: 5.45, description: "Coffee, mocha, whipped cream", calories: 370 },
        { name: "Vanilla Bean Frappuccino", price: 4.95, description: "Vanilla and milk blended with ice", calories: 380 }
      ],
      "Food": [
        { name: "Bacon & Gouda Sandwich", price: 5.25, description: "Bacon, gouda, egg on artisan roll", calories: 370 },
        { name: "Spinach & Feta Wrap", price: 4.95, description: "Spinach, feta, egg whites in wrap", calories: 290 },
        { name: "Blueberry Muffin", price: 3.25, description: "Sweet blueberry muffin", calories: 360 }
      ]
    };
  }

  /**
   * Chipotle Menu
   */
  getChipotleMenu() {
    return {
      "Entrees": [
        { name: "Burrito", price: 8.95, description: "Rice, beans, protein, salsa, wrapped in tortilla", calories: 970 },
        { name: "Bowl", price: 8.95, description: "Rice, beans, protein, salsa, no tortilla", calories: 630 },
        { name: "Tacos (3)", price: 8.95, description: "Three tacos with choice of protein", calories: 540 },
        { name: "Salad", price: 8.95, description: "Lettuce base with protein and toppings", calories: 540 },
        { name: "Quesadilla", price: 9.80, description: "Cheese and protein in grilled tortilla", calories: 850 }
      ],
      "Proteins": [
        { name: "Chicken", price: 0, description: "Grilled chicken", calories: 180 },
        { name: "Steak", price: 1.80, description: "Grilled steak", calories: 150 },
        { name: "Carnitas", price: 0.50, description: "Braised pork", calories: 210 },
        { name: "Barbacoa", price: 1.80, description: "Braised beef", calories: 170 },
        { name: "Sofritas", price: 0, description: "Organic tofu", calories: 150 }
      ],
      "Sides": [
        { name: "Chips & Guacamole", price: 4.25, description: "Fresh chips with guacamole", calories: 770 },
        { name: "Chips & Salsa", price: 2.00, description: "Fresh chips with salsa", calories: 570 },
        { name: "Chips & Queso", price: 4.25, description: "Fresh chips with queso", calories: 780 }
      ]
    };
  }

  /**
   * KFC Menu
   */
  getKFCMenu() {
    return {
      "Chicken": [
        { name: "Original Recipe Chicken (2 pc)", price: 7.99, description: "Original recipe fried chicken", calories: 740 },
        { name: "Extra Crispy Chicken (2 pc)", price: 7.99, description: "Extra crispy fried chicken", calories: 790 },
        { name: "Chicken Sandwich", price: 5.99, description: "Crispy chicken on a bun", calories: 650 },
        { name: "Popcorn Nuggets", price: 3.99, description: "Bite-sized chicken", calories: 540 }
      ],
      "Sides": [
        { name: "Mashed Potatoes & Gravy", price: 2.49, description: "Creamy mashed potatoes", calories: 120 },
        { name: "Mac & Cheese", price: 2.49, description: "Creamy mac and cheese", calories: 140 },
        { name: "Coleslaw", price: 2.49, description: "Fresh coleslaw", calories: 170 },
        { name: "Biscuit", price: 0.99, description: "Warm buttermilk biscuit", calories: 180 }
      ]
    };
  }

  /**
   * Taco Bell Menu
   */
  getTacoBellMenu() {
    return {
      "Tacos": [
        { name: "Crunchy Taco", price: 1.69, description: "Seasoned beef, lettuce, cheese", calories: 170 },
        { name: "Soft Taco", price: 1.69, description: "Seasoned beef, lettuce, cheese", calories: 180 },
        { name: "Doritos Locos Tacos", price: 2.19, description: "Taco in a Doritos shell", calories: 170 }
      ],
      "Burritos": [
        { name: "Bean Burrito", price: 1.69, description: "Refried beans, cheese, onions", calories: 350 },
        { name: "Beefy 5-Layer Burrito", price: 2.89, description: "Beef, beans, cheese, sour cream", calories: 490 },
        { name: "Quesarito", price: 3.99, description: "Burrito wrapped in quesadilla", calories: 650 }
      ]
    };
  }

  /**
   * Wendy's Menu
   */
  getWendysMenu() {
    return {
      "Burgers": [
        { name: "Dave's Single", price: 5.69, description: "Fresh beef, cheese, lettuce, tomato", calories: 570 },
        { name: "Baconator", price: 7.99, description: "Two patties, bacon, cheese", calories: 950 },
        { name: "Jr. Bacon Cheeseburger", price: 2.59, description: "Junior beef patty, bacon, cheese", calories: 380 }
      ],
      "Chicken": [
        { name: "Spicy Chicken Sandwich", price: 5.99, description: "Spicy chicken breast", calories: 500 },
        { name: "Nuggets (10 pc)", price: 4.69, description: "Crispy chicken nuggets", calories: 450 }
      ],
      "Salads": [
        { name: "Apple Pecan Salad", price: 7.99, description: "Mixed greens, apples, pecans, chicken", calories: 460 },
        { name: "Southwest Avocado Salad", price: 7.99, description: "Mixed greens, avocado, bacon, chicken", calories: 560 }
      ]
    };
  }

  /**
   * Domino's Menu
   */
  getDominosMenu() {
    return {
      "Pizza": [
        { name: "Pepperoni Pizza (Medium)", price: 12.99, description: "Classic pepperoni pizza", calories: 2100 },
        { name: "Cheese Pizza (Medium)", price: 10.99, description: "Classic cheese pizza", calories: 1680 },
        { name: "Hawaiian Pizza (Medium)", price: 13.99, description: "Ham and pineapple", calories: 1920 },
        { name: "Veggie Pizza (Medium)", price: 13.99, description: "Mixed vegetables", calories: 1680 }
      ],
      "Wings": [
        { name: "Boneless Wings (8 pc)", price: 7.99, description: "Boneless chicken wings", calories: 680 },
        { name: "Traditional Wings (8 pc)", price: 9.99, description: "Bone-in wings", calories: 720 }
      ]
    };
  }

  /**
   * Pizza Hut Menu
   */
  getPizzaHutMenu() {
    return {
      "Pizza": [
        { name: "Pepperoni Lover's (Medium)", price: 14.99, description: "Double pepperoni", calories: 2400 },
        { name: "Meat Lover's (Medium)", price: 15.99, description: "Multiple meats", calories: 2880 },
        { name: "Veggie Lover's (Medium)", price: 13.99, description: "Fresh vegetables", calories: 1920 },
        { name: "Cheese (Medium)", price: 11.99, description: "Classic cheese", calories: 1920 }
      ],
      "Sides": [
        { name: "Breadsticks", price: 5.99, description: "5 breadsticks with marinara", calories: 740 },
        { name: "Wings (8 pc)", price: 9.99, description: "Traditional or boneless", calories: 720 }
      ]
    };
  }

  /**
   * Chick-fil-A Menu
   */
  getChickFilAMenu() {
    return {
      "Chicken": [
        { name: "Chick-fil-A Chicken Sandwich", price: 4.95, description: "Classic chicken sandwich", calories: 440 },
        { name: "Spicy Chicken Sandwich", price: 5.29, description: "Spicy chicken breast", calories: 450 },
        { name: "Chicken Nuggets (8 pc)", price: 4.45, description: "Bite-sized chicken", calories: 260 },
        { name: "Grilled Chicken Sandwich", price: 6.89, description: "Grilled chicken breast", calories: 320 }
      ],
      "Salads": [
        { name: "Cobb Salad", price: 9.19, description: "Mixed greens, chicken, bacon, eggs", calories: 510 },
        { name: "Market Salad", price: 9.39, description: "Mixed greens, fruits, nuts, chicken", calories: 330 }
      ],
      "Sides": [
        { name: "Waffle Fries (Medium)", price: 2.45, description: "Waffle-cut fries", calories: 420 },
        { name: "Mac & Cheese", price: 3.55, description: "Creamy mac and cheese", calories: 450 }
      ]
    };
  }

  /**
   * In-N-Out Menu
   */
  getInNOutMenu() {
    return {
      "Burgers": [
        { name: "Hamburger", price: 2.80, description: "Beef patty, lettuce, tomato, spread", calories: 390 },
        { name: "Cheeseburger", price: 3.15, description: "Beef patty, cheese, lettuce, tomato, spread", calories: 480 },
        { name: "Double-Double", price: 4.45, description: "Two patties, two cheese, lettuce, tomato, spread", calories: 670 },
        { name: "Animal Style Burger", price: 4.95, description: "Grilled onions, extra spread, pickles", calories: 750 }
      ],
      "Fries": [
        { name: "French Fries", price: 1.95, description: "Fresh cut fries", calories: 395 },
        { name: "Animal Style Fries", price: 3.85, description: "Fries with cheese, spread, grilled onions", calories: 750 }
      ],
      "Drinks": [
        { name: "Shake (Chocolate)", price: 2.60, description: "Real ice cream shake", calories: 590 },
        { name: "Shake (Vanilla)", price: 2.60, description: "Real ice cream shake", calories: 580 },
        { name: "Shake (Strawberry)", price: 2.60, description: "Real ice cream shake", calories: 590 }
      ]
    };
  }

  /**
   * Generate a realistic menu based on cuisine type
   */
  generateRealisticMenu(restaurantName, cuisineType) {
    // Auto-detect cuisine type from restaurant name if not provided
    if (!cuisineType) {
      const nameLower = restaurantName.toLowerCase();
      if (nameLower.includes('pizza') || nameLower.includes('italian') || nameLower.includes('pasta')) {
        cuisineType = 'italian';
      } else if (nameLower.includes('chinese') || nameLower.includes('wok') || nameLower.includes('dragon') || nameLower.includes('garden')) {
        cuisineType = 'chinese';
      } else if (nameLower.includes('mexican') || nameLower.includes('taco') || nameLower.includes('burrito')) {
        cuisineType = 'mexican';
      } else if (nameLower.includes('sushi') || nameLower.includes('japanese') || nameLower.includes('ramen')) {
        cuisineType = 'japanese';
      } else if (nameLower.includes('thai') || nameLower.includes('pad')) {
        cuisineType = 'thai';
      } else if (nameLower.includes('indian') || nameLower.includes('curry') || nameLower.includes('tandoor')) {
        cuisineType = 'indian';
      } else if (nameLower.includes('singapore') || nameLower.includes('dabao')) {
        cuisineType = 'asian';
      } else {
        cuisineType = 'default';
      }
    }
    
    const cuisineMenus = {
      'italian': {
        "Antipasti": [
          { name: "Bruschetta", price: 8.95, description: "Grilled bread with tomatoes and basil" },
          { name: "Caprese Salad", price: 10.95, description: "Fresh mozzarella, tomatoes, basil" },
          { name: "Calamari Fritti", price: 12.95, description: "Fried calamari with marinara" }
        ],
        "Pasta": [
          { name: "Spaghetti Carbonara", price: 14.95, description: "Eggs, bacon, parmesan" },
          { name: "Penne Arrabbiata", price: 12.95, description: "Spicy tomato sauce" },
          { name: "Fettuccine Alfredo", price: 13.95, description: "Creamy parmesan sauce" }
        ],
        "Pizza": [
          { name: "Margherita", price: 13.95, description: "Tomato, mozzarella, basil" },
          { name: "Pepperoni", price: 15.95, description: "Tomato, mozzarella, pepperoni" }
        ]
      },
      'chinese': {
        "Appetizers": [
          { name: "Spring Rolls", price: 6.95, description: "Vegetable spring rolls" },
          { name: "Pot Stickers", price: 7.95, description: "Pan-fried dumplings" },
          { name: "Wonton Soup", price: 5.95, description: "Pork wontons in clear broth" }
        ],
        "Main Dishes": [
          { name: "Kung Pao Chicken", price: 12.95, description: "Spicy chicken with peanuts" },
          { name: "Beef and Broccoli", price: 13.95, description: "Stir-fried beef with broccoli" },
          { name: "Sweet and Sour Pork", price: 11.95, description: "Crispy pork in sweet sauce" }
        ]
      },
      'mexican': {
        "Appetizers": [
          { name: "Guacamole and Chips", price: 8.95, description: "Fresh guacamole with tortilla chips" },
          { name: "Nachos", price: 10.95, description: "Loaded nachos with cheese and jalapeños" }
        ],
        "Tacos": [
          { name: "Carnitas Tacos", price: 11.95, description: "Slow-cooked pork tacos" },
          { name: "Fish Tacos", price: 12.95, description: "Grilled fish with cabbage slaw" }
        ],
        "Burritos": [
          { name: "Chicken Burrito", price: 10.95, description: "Grilled chicken, rice, beans, salsa" },
          { name: "Veggie Burrito", price: 9.95, description: "Grilled vegetables, rice, beans" }
        ]
      },
      'japanese': {
        "Appetizers": [
          { name: "Edamame", price: 5.95, description: "Steamed soybeans with sea salt" },
          { name: "Gyoza", price: 7.95, description: "Pan-fried pork dumplings" },
          { name: "Agedashi Tofu", price: 6.95, description: "Lightly fried tofu in dashi broth" }
        ],
        "Sushi Rolls": [
          { name: "California Roll", price: 8.95, description: "Crab, avocado, cucumber" },
          { name: "Spicy Tuna Roll", price: 10.95, description: "Spicy tuna, cucumber" },
          { name: "Rainbow Roll", price: 14.95, description: "California roll topped with assorted sashimi" }
        ],
        "Main Dishes": [
          { name: "Chicken Teriyaki", price: 13.95, description: "Grilled chicken with teriyaki sauce" },
          { name: "Tempura Udon", price: 12.95, description: "Udon noodles with shrimp tempura" },
          { name: "Beef Yakitori", price: 15.95, description: "Grilled beef skewers" }
        ]
      },
      'thai': {
        "Appetizers": [
          { name: "Tom Yum Soup", price: 7.95, description: "Spicy and sour soup with shrimp" },
          { name: "Thai Spring Rolls", price: 6.95, description: "Fresh vegetables wrapped in rice paper" },
          { name: "Chicken Satay", price: 8.95, description: "Grilled chicken skewers with peanut sauce" }
        ],
        "Main Dishes": [
          { name: "Pad Thai", price: 11.95, description: "Stir-fried rice noodles with shrimp" },
          { name: "Green Curry", price: 12.95, description: "Thai green curry with vegetables" },
          { name: "Massaman Curry", price: 13.95, description: "Rich curry with beef and potatoes" }
        ]
      },
      'indian': {
        "Appetizers": [
          { name: "Samosas", price: 6.95, description: "Crispy pastries with spiced vegetables" },
          { name: "Pakoras", price: 7.95, description: "Vegetable fritters" },
          { name: "Chicken Tikka", price: 9.95, description: "Marinated grilled chicken" }
        ],
        "Main Dishes": [
          { name: "Chicken Tikka Masala", price: 14.95, description: "Chicken in creamy tomato sauce" },
          { name: "Palak Paneer", price: 12.95, description: "Spinach curry with cottage cheese" },
          { name: "Lamb Biryani", price: 16.95, description: "Fragrant rice with spiced lamb" }
        ]
      },
      'asian': {
        "Appetizers": [
          { name: "Chicken Satay", price: 8.95, description: "Grilled chicken skewers with peanut sauce" },
          { name: "Spring Rolls", price: 6.95, description: "Crispy vegetable spring rolls" },
          { name: "Dumplings", price: 7.95, description: "Steamed or fried dumplings" }
        ],
        "Noodles & Rice": [
          { name: "Hainanese Chicken Rice", price: 11.95, description: "Poached chicken with fragrant rice" },
          { name: "Char Kway Teow", price: 10.95, description: "Stir-fried flat rice noodles" },
          { name: "Laksa", price: 12.95, description: "Spicy coconut noodle soup" }
        ],
        "Main Dishes": [
          { name: "Rendang", price: 14.95, description: "Slow-cooked beef in coconut curry" },
          { name: "Nasi Lemak", price: 10.95, description: "Coconut rice with accompaniments" },
          { name: "Bak Kut Teh", price: 13.95, description: "Pork rib soup with herbs" }
        ]
      },
      'default': {
        "Appetizers": [
          { name: "House Salad", price: 7.95, description: "Mixed greens with house dressing" },
          { name: "Soup of the Day", price: 6.95, description: "Chef's daily selection" }
        ],
        "Main Courses": [
          { name: "Grilled Chicken", price: 15.95, description: "Served with vegetables and rice" },
          { name: "Grilled Salmon", price: 18.95, description: "Fresh salmon with lemon butter" },
          { name: "Pasta Primavera", price: 13.95, description: "Pasta with seasonal vegetables" }
        ],
        "Desserts": [
          { name: "Cheesecake", price: 6.95, description: "New York style cheesecake" },
          { name: "Chocolate Cake", price: 6.95, description: "Rich chocolate layer cake" }
        ]
      }
    };

    return cuisineMenus[cuisineType] || cuisineMenus['default'];
  }

  /**
   * Extract menu from website
   */
  async extractFromWebsite(websiteUrl, restaurantName) {
    try {
      // Implementation would go here
      // For now, return failure to use other strategies
      return { success: false };
    } catch (error) {
      return { success: false };
    }
  }

  /**
   * Get menu from Yelp (requires API key)
   */
  async getYelpMenu(restaurantName, location) {
    // Requires Yelp Fusion API key
    // Implementation would go here
    return { success: false };
  }
}

module.exports = ReliableMenuService;