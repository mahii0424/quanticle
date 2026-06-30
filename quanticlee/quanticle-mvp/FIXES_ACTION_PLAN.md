# QUANTICLE MVP - FIXES ACTION PLAN
**Created:** June 20, 2026  
**Status:** Ready for Implementation  
**Estimated Time:** 3-4 days for core fixes + UI implementation

---

## IMMEDIATE FIXES (Critical - Hours 0-4)

### Fix #1: Resolve React Component Export Issues

**Location:** `/src/hooks/useAuth.jsx` and `/src/hooks/useSubscription.jsx`

**Action:**
```javascript
// WRONG - causes export incompatibility error
export const useSubscription = () => {
  // ... hook code
}
export { useSubscription }  // <-- duplicate export!

// CORRECT - single export
export const useSubscription = () => {
  // ... hook code
}
```

**Steps:**
1. Search for all hook files in `/src/hooks/`
2. Remove duplicate exports
3. Ensure each hook has only ONE export statement
4. Verify hook names follow `use*` naming convention
5. Run `npm run build` to verify

---

### Fix #2: Clear and Reinstall Dependencies

**Actions:**
```bash
cd /quanticle-mvp/apps/web
rm -rf node_modules
rm package-lock.json
npm install
npm run dev
```

**Expected:** Dev server should restart with errors resolved

---

### Fix #3: Create Vite Configuration

**Location:** Create `/quanticle-mvp/apps/web/vite.config.ts`

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
```

---

## CRITICAL COMPONENT CREATION (Hours 4-24)

These are the minimum components needed for the app to be testable:

### Component #1: Authentication Setup
**Files to create:**
- `/src/context/AuthContext.tsx` (150 lines)
- `/src/hooks/useAuth.ts` (50 lines)
- `/src/pages/Login.tsx` (200 lines)
- `/src/pages/SignUp.tsx` (200 lines)

**Purpose:** Enable user login/authentication

---

### Component #2: API Client
**Files to create:**
- `/src/api/client.ts` (100 lines) - Axios instance
- `/src/api/types.ts` (200 lines) - TypeScript interfaces
- `/src/api/protocols.ts` (150 lines) - Protocol endpoints
- `/src/api/simulations.ts` (150 lines) - Simulation endpoints

**Purpose:** Enable all API calls from frontend

---

### Component #3: Main Dashboard
**Files to create:**
- `/src/pages/Dashboard.tsx` (300 lines)
- `/src/components/DashboardHeader.tsx` (100 lines)
- `/src/components/DashboardSidebar.tsx` (150 lines)
- `/src/components/QuickActions.tsx` (100 lines)

**Purpose:** Main application layout

---

### Component #4: Protocol Management
**Files to create:**
- `/src/pages/Protocols.tsx` (250 lines) - Protocol list
- `/src/pages/ProtocolDetail.tsx` (300 lines) - Protocol viewer
- `/src/pages/CreateProtocol.tsx` (250 lines) - Creation wizard
- `/src/components/ProtocolCard.tsx` (100 lines)
- `/src/components/ProtocolForm.tsx` (200 lines)

**Purpose:** View and create protocols

---

### Component #5: Search Interface
**Files to create:**
- `/src/pages/Search.tsx` (300 lines)
- `/src/components/SearchBar.tsx` (100 lines)
- `/src/components/SearchResults.tsx` (200 lines)

**Purpose:** Search existing protocols

---

### Component #6: Simulation Results
**Files to create:**
- `/src/pages/SimulationResults.tsx` (300 lines)
- `/src/components/ResultsViewer.tsx` (200 lines)
- `/src/components/NotebookViewer.tsx` (200 lines)

**Purpose:** Display simulation results

---

## INTEGRATION TASKS (Hours 24-48)

### Task #1: Connect Authentication to Backend
**What to do:**
- Wire login form to `/api/auth/login` endpoint
- Store JWT token in localStorage
- Add token to all API requests
- Handle token refresh

**Files to modify:**
- `/src/context/AuthContext.tsx`
- `/src/api/client.ts`

---

### Task #2: Connect Protocols to Backend
**What to do:**
- Fetch protocol list from `/api/protocols`
- Fetch protocol detail from `/api/protocols/{id}`
- Create new protocol via POST `/api/protocols`
- Update protocol via PUT `/api/protocols/{id}`

**Files to modify:**
- `/src/pages/Protocols.tsx`
- `/src/pages/ProtocolDetail.tsx`
- `/src/api/protocols.ts`

---

### Task #3: Connect Search to Backend
**What to do:**
- Call `/api/search` endpoint with query
- Display search results
- Implement pagination

**Files to modify:**
- `/src/pages/Search.tsx`
- `/src/api/protocols.ts`

---

### Task #4: Connect Simulations to Backend
**What to do:**
- Run simulation via POST `/api/simulations`
- Poll `/api/simulations/{id}` for results
- Display execution progress
- Render results when complete

**Files to modify:**
- `/src/pages/SimulationResults.tsx`
- `/src/api/simulations.ts`

---

## TESTING STRATEGY (Hours 48-72)

### Manual Testing Checklist
- [ ] Login works with valid/invalid credentials
- [ ] Authentication token persists across page reloads
- [ ] Protocol list loads and displays
- [ ] Protocol detail page shows correct data
- [ ] Create protocol form submits successfully
- [ ] Search returns relevant results
- [ ] Run simulation and see real-time progress
- [ ] View final simulation results
- [ ] Export protocol in multiple formats
- [ ] Responsive design on mobile/tablet

### Automated Testing
- [ ] Unit tests for API client (50+ tests)
- [ ] Integration tests for components (100+ tests)
- [ ] E2E tests for user flows (20+ tests)

---

## ESTIMATED EFFORT BREAKDOWN

| Phase | Task | Hours | Developer |
|-------|------|-------|-----------|
| **Immediate Fixes** | Fix React errors | 2 | Anyone |
| | Reinst dependencies | 1 | Anyone |
| | Create config files | 1 | Anyone |
| **Subtotal** | | **4 hours** | |
| **Core Components** | Auth system | 4 | Frontend Dev |
| | API client | 4 | Full-stack Dev |
| | Dashboard | 6 | Frontend Dev |
| | Protocol mgmt | 8 | Frontend Dev |
| | Search | 4 | Frontend Dev |
| | Simulation results | 6 | Frontend Dev |
| **Subtotal** | | **32 hours** | |
| **Integration** | Connect all pieces | 16 | Full-stack Dev |
| **Subtotal** | | **16 hours** | |
| **Testing** | Manual + E2E | 12 | QA + Dev |
| **Subtotal** | | **12 hours** | |
| **TOTAL** | | **64 hours** | |

**= 2-3 days with 2 developers, or 8 days with 1 developer**

---

## SUCCESS CRITERIA

### Phase 1: Build Fixes (Must-Have)
- ✅ Dev server runs without errors
- ✅ Application loads in browser (shows something other than blank page)
- ✅ No React compilation errors in console

### Phase 2: Basic UI (Must-Have)
- ✅ User can login
- ✅ User can view protocol list
- ✅ User can view protocol details
- ✅ User can create new protocol
- ✅ User can search protocols
- ✅ User can run simulations
- ✅ User can view simulation results

### Phase 3: Quality (Nice-to-Have)
- ✅ Responsive design
- ✅ Error handling with user-friendly messages
- ✅ Loading states
- ✅ Dark mode support (optional)
- ✅ Keyboard accessibility

---

## RISK MITIGATION

**Risk:** Backend API not working  
**Mitigation:** Have backend team verify `/api` endpoints respond correctly before frontend integration

**Risk:** TypeScript type mismatches  
**Mitigation:** Generate API types from OpenAPI spec or share types between frontend/backend

**Risk:** Scope creep  
**Mitigation:** Focus on minimum viable components first, add polish later

**Risk:** Authentication token expiry  
**Mitigation:** Implement automatic token refresh before expiry

---

## DELIVERABLES CHECKLIST

### By End of Day 1
- [ ] React build errors fixed
- [ ] Dev server runs successfully
- [ ] Basic app shell in place (Router, Layout)
- [ ] Login page exists (even if not functional yet)

### By End of Day 2
- [ ] Authentication context implemented
- [ ] API client created and working
- [ ] Protocol list page connected to backend
- [ ] Protocol detail page connected to backend

### By End of Day 3
- [ ] Search functionality working
- [ ] Simulation execution working
- [ ] Results display working
- [ ] Core user flows end-to-end tested

### By End of Day 4
- [ ] All major features tested
- [ ] Performance optimized
- [ ] Responsive design verified
- [ ] Security audit completed

---

## DEPLOYMENT READINESS CHECKLIST

Before moving to production:
- [ ] All 500+ tests passing
- [ ] Performance benchmarks met (< 3s first paint)
- [ ] Security audit passed
- [ ] Accessibility audit passed (WCAG 2.1 AA)
- [ ] Browser compatibility verified (Chrome, Safari, Firefox)
- [ ] Mobile responsiveness verified
- [ ] Error handling tested for all failure scenarios
- [ ] Rate limiting verified on backend
- [ ] Authentication refresh tested
- [ ] Database backups automated
- [ ] Monitoring/alerting configured
- [ ] Load testing completed

---

## CONTACT & ESCALATION

- **Frontend Lead:** (TBD)
- **Backend Lead:** (TBD)
- **DevOps Lead:** (TBD)
- **QA Lead:** (TBD)

**Escalation Path:** Feature → Team Lead → Engineering Manager

---

**Document Version:** 1.0  
**Last Updated:** 2026-06-20  
**Next Review:** After Phase 1 completion
