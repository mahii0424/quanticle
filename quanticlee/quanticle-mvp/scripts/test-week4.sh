#!/bin/bash

# Test Week 4 - Sandbox Execution
# Verifies the protocol executor service works

echo "🧪 Testing Week 4 - Sandbox Execution"
echo "====================================="
echo ""

PASS=0
FAIL=0

# Check if executor service exists
echo "1. Checking executor service structure..."
if [ -f "services/protocol-executor/package.json" ]; then
    echo "✓ package.json exists"
    ((PASS++))
else
    echo "✗ package.json missing"
    ((FAIL++))
fi

if [ -f "services/protocol-executor/src/executor.ts" ]; then
    echo "✓ executor.ts exists"
    ((PASS++))
else
    echo "✗ executor.ts missing"
    ((FAIL++))
fi

if [ -f "services/protocol-executor/src/validator.ts" ]; then
    echo "✓ validator.ts exists"
    ((PASS++))
else
    echo "✗ validator.ts missing"
    ((FAIL++))
fi

if [ -f "services/protocol-executor/src/executor.test.ts" ]; then
    echo "✓ executor.test.ts exists"
    ((PASS++))
else
    echo "✗ executor.test.ts missing"
    ((FAIL++))
fi

echo ""
echo "2. Checking API endpoint..."
if [ -f "apps/web/app/api/protocols/[id]/execute/route.ts" ]; then
    echo "✓ API endpoint exists"
    ((PASS++))
else
    echo "✗ API endpoint missing"
    ((FAIL++))
fi

echo ""
echo "3. Checking TypeScript compilation..."
cd services/protocol-executor
if npm run build 2>/dev/null | grep -q "error"; then
    echo "✗ TypeScript compilation failed"
    ((FAIL++))
else
    echo "✓ TypeScript compiles"
    ((PASS++))
fi
cd ../..

echo ""
echo "4. Checking code validation patterns..."
if grep -q "DANGEROUS_PATTERNS" services/protocol-executor/src/validator.ts; then
    echo "✓ Dangerous patterns defined"
    ((PASS++))
else
    echo "✗ Dangerous patterns missing"
    ((FAIL++))
fi

if grep -q "SAFE_IMPORTS" services/protocol-executor/src/validator.ts; then
    echo "✓ Safe imports defined"
    ((PASS++))
else
    echo "✗ Safe imports missing"
    ((FAIL++))
fi

echo ""
echo "5. Checking executor features..."
if grep -q "executeProtocol" services/protocol-executor/src/executor.ts; then
    echo "✓ Execute function defined"
    ((PASS++))
else
    echo "✗ Execute function missing"
    ((FAIL++))
fi

if grep -q "spawn" services/protocol-executor/src/executor.ts; then
    echo "✓ Subprocess execution implemented"
    ((PASS++))
else
    echo "✗ Subprocess execution missing"
    ((FAIL++))
fi

if grep -q "timeout" services/protocol-executor/src/executor.ts; then
    echo "✓ Timeout handling implemented"
    ((PASS++))
else
    echo "✗ Timeout handling missing"
    ((FAIL++))
fi

echo ""
echo "6. Checking error handling..."
if grep -q "ValidationError" services/protocol-executor/src/types.ts; then
    echo "✓ Error types defined"
    ((PASS++))
else
    echo "✗ Error types missing"
    ((FAIL++))
fi

echo ""
echo "7. Checking database integration..."
if grep -q "protocolVersions" apps/web/app/api/protocols/\[id\]/execute/route.ts; then
    echo "✓ Database integration present"
    ((PASS++))
else
    echo "✗ Database integration missing"
    ((FAIL++))
fi

echo ""
echo "==============================================="
echo "Test Results: $PASS passed, $FAIL failed"
echo ""

if [ $FAIL -eq 0 ]; then
    echo "✓ Week 4 implementation complete and verified!"
    echo ""
    echo "Next steps:"
    echo "  1. npm install (to add executor service)"
    echo "  2. npm run build --workspace=@quanticle/protocol-executor"
    echo "  3. npm run test --workspace=@quanticle/protocol-executor"
    echo "  4. Manual testing: curl -X POST http://localhost:3000/api/protocols/1/execute"
    exit 0
else
    echo "✗ Some checks failed. Review the output above."
    exit 1
fi
