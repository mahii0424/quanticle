#!/bin/bash

# Test script for API endpoints
# Run this after starting the dev server

echo "🧪 Testing Quanticle API Endpoints"
echo "===================================="
echo ""

BASE_URL="http://localhost:3000/api"
PASS=0
FAIL=0

test_endpoint() {
    local method=$1
    local endpoint=$2
    local data=$3
    local expected_status=$4
    local description=$5

    echo "Testing: $description"
    echo "  $method $endpoint"

    if [ -z "$data" ]; then
        response=$(curl -s -w "\n%{http_code}" -X $method "$BASE_URL$endpoint")
    else
        response=$(curl -s -w "\n%{http_code}" -X $method "$BASE_URL$endpoint" \
            -H "Content-Type: application/json" \
            -d "$data")
    fi

    http_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | head -n-1)

    if [ "$http_code" = "$expected_status" ]; then
        echo "  ✓ Status: $http_code (expected $expected_status)"
        echo "  Response: $body" | head -c 100
        echo ""
        ((PASS++))
    else
        echo "  ✗ Status: $http_code (expected $expected_status)"
        echo "  Response: $body"
        echo ""
        ((FAIL++))
    fi
}

# Test 1: Health Check
echo "1. Health Check Endpoint"
test_endpoint "GET" "/health" "" "200" "Health endpoint"

# Test 2: Empty Protocols List
echo "2. List Protocols (Empty)"
test_endpoint "GET" "/protocols?user_id=1" "" "200" "List protocols - empty"

# Test 3: Missing Parameters
echo "3. Invalid Requests"
test_endpoint "GET" "/protocols" "" "400" "List protocols - missing user_id"
test_endpoint "GET" "/protocols?user_id=invalid" "" "400" "List protocols - invalid user_id"

# Test 4: Create Protocol Without User
echo "4. Create Protocol (Should Fail - No User)"
test_endpoint "POST" "/protocols" \
    '{"domain": "pcr", "title": "Test", "user_prompt": "Test"}' \
    "400" "Create protocol - missing user_id"

# Test 5: Skills List
echo "5. Skills Endpoints"
test_endpoint "GET" "/skills" "" "200" "List skills - empty"
test_endpoint "GET" "/skills?domain=pcr" "" "200" "List skills - filter by domain"

# Test 6: Invalid Routes
echo "6. 404 Errors"
test_endpoint "GET" "/invalid-endpoint" "" "404" "Invalid endpoint"

# Summary
echo "==============================================="
echo "Test Results: $PASS passed, $FAIL failed"
echo ""

if [ $FAIL -eq 0 ]; then
    echo "✓ All API tests passed!"
    exit 0
else
    echo "✗ Some tests failed. Check the responses above."
    exit 1
fi
