#!/bin/bash
# QA Pass for Family Tree App — JP-215
BASE="http://localhost:3457/api"
PASS=0; FAIL=0; BUGS=""

check() {
  local desc="$1" expected="$2" actual="$3"
  if echo "$actual" | grep -q "$expected"; then
    PASS=$((PASS+1))
  else
    FAIL=$((FAIL+1))
    BUGS="$BUGS\n❌ $desc — expected '$expected', got: $(echo $actual | head -c 200)"
  fi
}

# ═══ AUTH FLOWS ═══
echo "=== AUTH ==="

# Register
UNIQUE="qa_$(date +%s)@test.com"
R=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$UNIQUE\",\"password\":\"test123\",\"name\":\"QA User\"}")
TOKEN=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null)
check "Register returns token" "token" "$R"

# Duplicate register
R=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$UNIQUE\",\"password\":\"test123\",\"name\":\"QA User\"}")
check "Duplicate email rejected" "already registered" "$R"

# Register missing fields
R=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"email":"x@x.com"}')
check "Register requires all fields" "required" "$R"

# Short password
R=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"email":"x2@x.com","password":"12","name":"X"}')
check "Password min 6 chars" "6 characters" "$R"

# Login
R=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$UNIQUE\",\"password\":\"test123\"}")
TOKEN=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null)
check "Login returns token" "token" "$R"

# Wrong password
R=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$UNIQUE\",\"password\":\"wrong\"}")
check "Wrong password rejected" "Invalid" "$R"

# Get me
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/auth/me)
check "Get /me returns user" "$UNIQUE" "$R"

# No auth
R=$(curl -s $BASE/auth/me)
check "No auth returns 401" "Not authenticated" "$R"

# Facebook login
R=$(curl -s -X POST $BASE/auth/facebook -H 'Content-Type: application/json' -d '{"fbToken":"test123"}')
check "Facebook login works" "token" "$R"

# ═══ TREE CRUD ═══
echo "=== TREES ==="
AUTH="-H 'Authorization: Bearer $TOKEN'"

# Create tree
R=$(curl -s -X POST $BASE/trees -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"name":"Test Tree","description":"QA tree"}')
TREE_ID=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Create tree" "Test Tree" "$R"

# Create tree - no name
R=$(curl -s -X POST $BASE/trees -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"name":""}')
check "Tree requires name" "required" "$R"

# List trees
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees)
check "List trees" "$TREE_ID" "$R"

# Get tree
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID)
check "Get tree" "Test Tree" "$R"

# Update tree
R=$(curl -s -X PUT $BASE/trees/$TREE_ID -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"name":"Updated Tree"}')
check "Update tree name" "Updated Tree" "$R"

# ═══ MEMBER CRUD (tree-scoped) ═══
echo "=== MEMBERS ==="

# Add member
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"firstName":"John","lastName":"Doe","gender":"male","birthDate":"1980-01-01"}')
MEM1=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Add member" "John" "$R"

# Add member 2
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"firstName":"Jane","lastName":"Doe","gender":"female","birthDate":"1982-03-15"}')
MEM2=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Add member 2" "Jane" "$R"

# Add member 3 (child)
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"firstName":"Jimmy","lastName":"Doe","gender":"male","birthDate":"2010-06-01"}')
MEM3=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Add member 3" "Jimmy" "$R"

# Missing firstName
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"lastName":"Doe"}')
check "Member requires firstName" "required" "$R"

# Invalid gender
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"firstName":"X","gender":"invalid"}')
check "Invalid gender rejected" "must be" "$R"

# Update member
R=$(curl -s -X PUT $BASE/trees/$TREE_ID/members/$MEM1 -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"bio":"Updated bio"}')
check "Update member" "Updated bio" "$R"

# List members
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/members)
check "List tree members" "John" "$R"

# ═══ RELATIONSHIPS ═══
echo "=== RELATIONSHIPS ==="

# Create spouse relationship
R=$(curl -s -X POST $BASE/trees/$TREE_ID/relationships -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"from\":\"$MEM1\",\"to\":\"$MEM2\",\"type\":\"spouse\"}")
REL1=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Create spouse rel" "spouse" "$R"

# Create parent-child
R=$(curl -s -X POST $BASE/trees/$TREE_ID/relationships -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"from\":\"$MEM1\",\"to\":\"$MEM3\",\"type\":\"parent\"}")
check "Create parent rel" "parent" "$R"

# Self-relationship
R=$(curl -s -X POST $BASE/trees/$TREE_ID/relationships -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"from\":\"$MEM1\",\"to\":\"$MEM1\",\"type\":\"spouse\"}")
check "Self-rel rejected" "self" "$R"

# Duplicate relationship
R=$(curl -s -X POST $BASE/trees/$TREE_ID/relationships -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"from\":\"$MEM1\",\"to\":\"$MEM2\",\"type\":\"spouse\"}")
check "Duplicate rel rejected" "already exists" "$R"

# Invalid type
R=$(curl -s -X POST $BASE/trees/$TREE_ID/relationships -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"from\":\"$MEM1\",\"to\":\"$MEM2\",\"type\":\"cousin\"}")
check "Invalid rel type rejected" "must be" "$R"

# List relationships
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/relationships)
check "List relationships" "spouse" "$R"

# ═══ TREE VIEW ═══
echo "=== TREE VIEW ==="
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/tree)
check "Tree view has members" "John" "$R"
check "Tree view has spouses" "spouses" "$R"

# ═══ RELATIONSHIP CALCULATOR ═══
echo "=== REL CALCULATOR ==="
R=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE/trees/$TREE_ID/relationship?from=$MEM1&to=$MEM2")
check "Spouse relationship calc" "Spouse" "$R"

R=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE/trees/$TREE_ID/relationship?from=$MEM1&to=$MEM3")
check "Parent relationship calc" "Parent" "$R"

R=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE/trees/$TREE_ID/relationship?from=$MEM1&to=$MEM1")
check "Self relationship calc" "Self" "$R"

# ═══ RBAC / PERMISSIONS ═══
echo "=== RBAC ==="

# Create second user
VIEWER_EMAIL="viewer_$(date +%s)@test.com"
R2=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$VIEWER_EMAIL\",\"password\":\"test123\",\"name\":\"Viewer User\"}")
TOKEN2=$(echo $R2 | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null)

# Viewer can't access tree
R=$(curl -s -H "Authorization: Bearer $TOKEN2" $BASE/trees/$TREE_ID)
check "Non-collab can't access tree" "do not have access" "$R"

# ═══ INVITATIONS ═══
echo "=== INVITATIONS ==="

# Create invitation
R=$(curl -s -X POST $BASE/trees/$TREE_ID/invitations -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"email\":\"$VIEWER_EMAIL\",\"role\":\"viewer\"}")
INV_ID=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Create invitation" "pending" "$R"

# Duplicate invitation
R=$(curl -s -X POST $BASE/trees/$TREE_ID/invitations -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"email\":\"$VIEWER_EMAIL\",\"role\":\"viewer\"}")
check "Duplicate invitation rejected" "already exists" "$R"

# List my invitations as viewer
R=$(curl -s -H "Authorization: Bearer $TOKEN2" $BASE/invitations/mine)
check "Viewer sees invitation" "$INV_ID" "$R"

# Accept invitation
R=$(curl -s -X POST $BASE/invitations/$INV_ID/accept -H "Authorization: Bearer $TOKEN2")
check "Accept invitation" "ok" "$R"

# Viewer can now access tree (read only)
R=$(curl -s -H "Authorization: Bearer $TOKEN2" $BASE/trees/$TREE_ID)
check "Viewer can read tree" "Updated Tree" "$R"

# Viewer can't add members
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN2" -H 'Content-Type: application/json' -d '{"firstName":"Hacker"}')
check "Viewer can't create members" "Insufficient" "$R"

# Viewer can't delete members
R=$(curl -s -X DELETE $BASE/trees/$TREE_ID/members/$MEM1 -H "Authorization: Bearer $TOKEN2")
check "Viewer can't delete members" "Insufficient" "$R"

# Check permissions endpoint
R=$(curl -s -H "Authorization: Bearer $TOKEN2" $BASE/trees/$TREE_ID/permissions)
check "Viewer role returned" "viewer" "$R"

R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/permissions)
check "Owner role returned" "owner" "$R"

# ═══ LIVING PRIVACY ═══
echo "=== LIVING PRIVACY ==="
# Viewer should see redacted birth dates for living members
R=$(curl -s -H "Authorization: Bearer $TOKEN2" $BASE/trees/$TREE_ID/members)
# Check if birthDate is null for living members (no deathDate)
HAS_REDACTED=$(echo $R | python3 -c "
import sys,json
members=json.load(sys.stdin)
living=[m for m in members if not m.get('deathDate')]
redacted=[m for m in living if m.get('birthDate') is None]
print('REDACTED' if len(redacted)==len(living) and len(living)>0 else 'NOT_REDACTED')
" 2>/dev/null)
check "Living privacy: viewer sees redacted birth" "REDACTED" "$HAS_REDACTED"

# Owner sees full data
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/members)
HAS_FULL=$(echo $R | python3 -c "
import sys,json
members=json.load(sys.stdin)
with_birth=[m for m in members if m.get('birthDate')]
print('FULL' if len(with_birth)>0 else 'NOT_FULL')
" 2>/dev/null)
check "Owner sees full birth dates" "FULL" "$HAS_FULL"

# ═══ SHARE LINKS ═══
echo "=== SHARE LINKS ==="

# Create share link
R=$(curl -s -X POST $BASE/trees/$TREE_ID/share-links -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"role":"contributor"}')
SHARE_TOKEN=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null)
SHARE_ID=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
check "Create share link" "contributor" "$R"

# Get share link info (no auth)
R=$(curl -s $BASE/share-links/$SHARE_TOKEN)
check "Public share link info" "contributor" "$R"

# Third user joins via share link
CONTRIB_EMAIL="contrib_$(date +%s)@test.com"
R3=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$CONTRIB_EMAIL\",\"password\":\"test123\",\"name\":\"Contrib User\"}")
TOKEN3=$(echo $R3 | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null)

R=$(curl -s -X POST $BASE/share-links/$SHARE_TOKEN/join -H "Authorization: Bearer $TOKEN3")
check "Join via share link" "contributor" "$R"

# Contributor can add members
R=$(curl -s -X POST $BASE/trees/$TREE_ID/members -H "Authorization: Bearer $TOKEN3" -H 'Content-Type: application/json' -d '{"firstName":"Contributed","lastName":"Member","gender":"other"}')
check "Contributor can create members" "Contributed" "$R"

# Contributor can't delete members
R=$(curl -s -X DELETE $BASE/trees/$TREE_ID/members/$MEM1 -H "Authorization: Bearer $TOKEN3")
check "Contributor can't delete members" "Insufficient" "$R"

# ═══ GEDCOM EXPORT ═══
echo "=== GEDCOM ==="
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/export/gedcom)
check "GEDCOM export has header" "HEAD" "$R"
check "GEDCOM export has individuals" "INDI" "$R"
check "GEDCOM has John" "John" "$R"

# ═══ EDGE CASES ═══
echo "=== EDGE CASES ==="

# Non-existent tree
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/nonexistent)
check "Non-existent tree 404" "not found" "$R"

# Non-existent member
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/members/nonexistent)
# This goes through legacy route, check tree-scoped
R=$(curl -s -X PUT $BASE/trees/$TREE_ID/members/nonexistent -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"firstName":"X"}')
check "Non-existent member 404" "not found" "$R"

# Delete relationship
R=$(curl -s -X DELETE $BASE/trees/$TREE_ID/relationships/$REL1 -H "Authorization: Bearer $TOKEN")
check "Delete relationship" "ok" "$R"

# Verify inverse also deleted
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/relationships)
NO_SPOUSE=$(echo $R | python3 -c "
import sys,json
rels=json.load(sys.stdin)
spouse=[r for r in rels if r['type']=='spouse']
print('NO_SPOUSE' if len(spouse)==0 else 'HAS_SPOUSE')
" 2>/dev/null)
check "Inverse relationship also deleted" "NO_SPOUSE" "$NO_SPOUSE"

# Delete member cascades relationships
R=$(curl -s -X DELETE $BASE/trees/$TREE_ID/members/$MEM3 -H "Authorization: Bearer $TOKEN")
check "Delete member" "ok" "$R"
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/trees/$TREE_ID/relationships)
NO_MEM3=$(echo $R | python3 -c "
import sys,json
rels=json.load(sys.stdin)
has=any(r['from']=='$MEM3' or r['to']=='$MEM3' for r in rels)
print('CLEAN' if not has else 'DANGLING')
" 2>/dev/null)
check "Delete member cascades rels" "CLEAN" "$NO_MEM3"

# ═══ LOGOUT ═══
R=$(curl -s -X POST $BASE/auth/logout -H "Authorization: Bearer $TOKEN")
check "Logout" "ok" "$R"

# Token invalid after logout
R=$(curl -s -H "Authorization: Bearer $TOKEN" $BASE/auth/me)
check "Token invalid after logout" "expired" "$R"

# ═══ CLEANUP ═══
# Re-login to clean up
R=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$UNIQUE\",\"password\":\"test123\"}")
TOKEN=$(echo $R | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null)

# Delete tree (should cascade)
R=$(curl -s -X DELETE $BASE/trees/$TREE_ID -H "Authorization: Bearer $TOKEN")
check "Delete tree" "ok" "$R"

# ═══ SUMMARY ═══
echo ""
echo "════════════════════════════"
echo "✅ PASSED: $PASS"
echo "❌ FAILED: $FAIL"
if [ $FAIL -gt 0 ]; then
  echo ""
  echo "BUGS:"
  echo -e "$BUGS"
fi
echo "════════════════════════════"
