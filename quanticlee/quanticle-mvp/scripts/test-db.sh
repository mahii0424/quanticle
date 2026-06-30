#!/bin/bash

# Database verification script
# Tests that the database is properly configured and populated

echo "🧪 Testing Database Configuration"
echo "=================================="
echo ""

# Get DATABASE_URL from environment
if [ -z "$DATABASE_URL" ]; then
    echo "Error: DATABASE_URL not set"
    echo "Please set it in your .env or environment"
    exit 1
fi

echo "Connecting to: $DATABASE_URL"
echo ""

PASS=0
FAIL=0

# Test 1: Connection
echo "1. Database Connection"
if psql "$DATABASE_URL" -c "SELECT now();" > /dev/null 2>&1; then
    echo "✓ Connection successful"
    ((PASS++))
else
    echo "✗ Connection failed"
    ((FAIL++))
    exit 1
fi

# Test 2: Tables Exist
echo ""
echo "2. Table Existence"

tables=("users" "protocols" "protocol_versions" "skills" "domain_templates")

for table in "${tables[@]}"; do
    if psql "$DATABASE_URL" -c "SELECT 1 FROM information_schema.tables WHERE table_name = '$table';" | grep -q 1; then
        echo "✓ Table '$table' exists"
        ((PASS++))
    else
        echo "✗ Table '$table' missing"
        ((FAIL++))
    fi
done

# Test 3: Indexes
echo ""
echo "3. Indexes"

indexes=(
    "users_email_idx"
    "protocols_user_id_idx"
    "protocols_domain_idx"
    "protocols_status_idx"
)

for index in "${indexes[@]}"; do
    if psql "$DATABASE_URL" -c "SELECT 1 FROM pg_indexes WHERE indexname = '$index';" | grep -q 1; then
        echo "✓ Index '$index' exists"
        ((PASS++))
    else
        echo "✗ Index '$index' missing"
        ((FAIL++))
    fi
done

# Test 4: Schema Verification
echo ""
echo "4. Schema Structure"

# Check users table columns
user_cols=$(psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'users';" | grep -oE '[0-9]+' | tail -1)
if [ "$user_cols" -ge 4 ]; then
    echo "✓ Users table has proper columns ($user_cols)"
    ((PASS++))
else
    echo "✗ Users table columns incorrect ($user_cols)"
    ((FAIL++))
fi

# Check protocols table columns
protocol_cols=$(psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'protocols';" | grep -oE '[0-9]+' | tail -1)
if [ "$protocol_cols" -ge 8 ]; then
    echo "✓ Protocols table has proper columns ($protocol_cols)"
    ((PASS++))
else
    echo "✗ Protocols table columns incorrect ($protocol_cols)"
    ((FAIL++))
fi

# Test 5: Data Integrity
echo ""
echo "5. Data Integrity"

# Test foreign key constraints
if psql "$DATABASE_URL" -c "SELECT 1 FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY';" | grep -q 1; then
    echo "✓ Foreign key constraints exist"
    ((PASS++))
else
    echo "✗ Foreign key constraints missing"
    ((FAIL++))
fi

# Test 6: Row Counts
echo ""
echo "6. Current Data"

echo -n "Users: "
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM users;" | tail -1 | xargs

echo -n "Protocols: "
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM protocols;" | tail -1 | xargs

echo -n "Skills: "
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM skills;" | tail -1 | xargs

echo -n "Domain Templates: "
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM domain_templates;" | tail -1 | xargs

# Summary
echo ""
echo "==============================================="
echo "Database Verification: $PASS passed, $FAIL failed"
echo ""

if [ $FAIL -eq 0 ]; then
    echo "✓ Database is properly configured!"
    exit 0
else
    echo "✗ Some database checks failed."
    echo "Run migrations with: npm run db:push"
    exit 1
fi
