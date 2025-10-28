#!/usr/bin/env python3
import subprocess
import json
import os

# Change to backend directory
os.chdir('/Users/niza/dietcal/backend')

# Read package.json
with open('package.json', 'r') as f:
    package_data = json.load(f)

# Get dependencies
dependencies = package_data.get('dependencies', {})

# Create simple install script
install_cmd = f"""
cd /Users/niza/dietcal/backend
mkdir -p node_modules
cd node_modules

# Download and extract packages manually
curl -L https://registry.npmjs.org/express/-/express-4.18.2.tgz -o express.tgz
tar -xzf express.tgz
mv package express
rm express.tgz

curl -L https://registry.npmjs.org/cors/-/cors-2.8.5.tgz -o cors.tgz
tar -xzf cors.tgz
mv package cors
rm cors.tgz

curl -L https://registry.npmjs.org/node-fetch/-/node-fetch-2.6.7.tgz -o node-fetch.tgz
tar -xzf node-fetch.tgz
mv package node-fetch
rm node-fetch.tgz
"""

print("Installing dependencies manually...")
subprocess.run(install_cmd, shell=True)
print("Done!")