#!/bin/bash

# Create minimal node_modules with required dependencies
echo "Setting up backend server..."

# Check if npx is available
if command -v npx &> /dev/null; then
    echo "Starting server with npx..."
    npx -y express-generator-api
fi

# Try to use the global node modules
export NODE_PATH=/usr/local/lib/node_modules:$NODE_PATH

# Start the server
echo "Starting backend server..."
node server.js