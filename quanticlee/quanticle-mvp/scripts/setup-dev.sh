#!/bin/bash
set -e

echo "🚀 Quanticle MVP Development Environment Setup"
echo "================================================"

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Step 1: Check Node version
echo -e "${BLUE}Step 1: Checking Node.js version...${NC}"
NODE_VERSION=$(node -v)
NPM_VERSION=$(npm -v)
echo "✓ Node.js $NODE_VERSION"
echo "✓ npm $NPM_VERSION"

# Step 2: Install dependencies
echo -e "${BLUE}Step 2: Installing dependencies...${NC}"
npm install
echo -e "${GREEN}✓ Dependencies installed${NC}"

# Step 3: Check Docker
echo -e "${BLUE}Step 3: Checking Docker...${NC}"
if ! command -v docker &> /dev/null; then
    echo -e "${YELLOW}⚠ Docker not found. Please install Docker Desktop${NC}"
    echo "  Download from: https://www.docker.com/products/docker-desktop"
else
    echo "✓ Docker found: $(docker --version)"
fi

# Step 4: Setup environment
echo -e "${BLUE}Step 4: Setting up environment...${NC}"
if [ ! -f apps/web/.env.local ]; then
    cp .env.example apps/web/.env.local
    echo -e "${GREEN}✓ Created .env.local${NC}"
    echo -e "${YELLOW}⚠ Please update apps/web/.env.local with your values${NC}"
else
    echo "✓ .env.local already exists"
fi

# Step 5: Check database connection (if services are running)
echo -e "${BLUE}Step 5: Checking services...${NC}"
echo "  - PostgreSQL: Start with 'docker-compose up -d postgres'"
echo "  - Ollama: Start with 'docker-compose up -d ollama'"
echo "  - Then run: 'docker exec quanticle-ollama ollama pull qwen2.5-coder:7b'"

# Step 6: Success message
echo ""
echo -e "${GREEN}✓ Setup complete!${NC}"
echo ""
echo "Next steps:"
echo "  1. Start Docker services:"
echo "     docker-compose up -d postgres ollama"
echo ""
echo "  2. Pull Ollama model:"
echo "     docker exec quanticle-ollama ollama pull qwen2.5-coder:7b"
echo ""
echo "  3. Run database migrations:"
echo "     npm run db:push"
echo ""
echo "  4. Start development server:"
echo "     npm run dev"
echo ""
echo "The app will be available at http://localhost:3000"
echo ""
