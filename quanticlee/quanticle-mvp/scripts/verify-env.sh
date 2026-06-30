#!/bin/bash

echo "🔍 Verifying Quanticle MVP Environment"
echo "========================================"

PASS=0
FAIL=0

check_command() {
    local cmd=$1
    local name=$2

    if command -v $cmd &> /dev/null; then
        echo "✓ $name: $(command -v $cmd)"
        ((PASS++))
    else
        echo "✗ $name: NOT FOUND"
        ((FAIL++))
    fi
}

check_service() {
    local host=$1
    local port=$2
    local name=$3

    if nc -z $host $port 2>/dev/null; then
        echo "✓ $name: Running on $host:$port"
        ((PASS++))
    else
        echo "✗ $name: Not responding on $host:$port"
        ((FAIL++))
    fi
}

check_file() {
    local file=$1
    local name=$2

    if [ -f "$file" ]; then
        echo "✓ $name: Found"
        ((PASS++))
    else
        echo "✗ $name: NOT FOUND at $file"
        ((FAIL++))
    fi
}

echo ""
echo "System Requirements:"
check_command "node" "Node.js"
check_command "npm" "npm"
check_command "docker" "Docker"
check_command "psql" "PostgreSQL client"

echo ""
echo "Configuration Files:"
check_file "apps/web/.env.local" ".env.local"
check_file "docker-compose.yml" "docker-compose.yml"
check_file "tsconfig.json" "Root tsconfig.json"

echo ""
echo "Services (if running):"
check_service "localhost" "5432" "PostgreSQL"
check_service "localhost" "11434" "Ollama"
check_service "localhost" "3000" "Next.js Dev Server"

echo ""
echo "Project Structure:"
check_file "apps/web/package.json" "Web app"
check_file "services/protocol-generator/package.json" "Protocol generator"
check_file "packages/types/package.json" "Types package"
check_file "packages/schemas/package.json" "Schemas package"

echo ""
echo "==============================================="
echo "Summary: $PASS passed, $FAIL failed"
echo ""

if [ $FAIL -eq 0 ]; then
    echo "✓ All checks passed! Ready to develop."
    exit 0
else
    echo "✗ Some checks failed. See above for details."
    exit 1
fi
