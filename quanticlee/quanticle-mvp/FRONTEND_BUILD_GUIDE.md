# Quanticle Frontend - Build & Deployment Guide

## Overview

The Quanticle frontend is a production-grade React 18 application with:
- **TypeScript** for type safety
- **React Router** for client-side routing
- **Axios** for API calls
- **Tailwind CSS** for styling
- **Vite** for fast builds
- **React Context** for state management

## Quick Start

### 1. Installation

```bash
cd apps/web
npm install
```

### 2. Environment Setup

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Update the API URL in `.env`:

```env
REACT_APP_API_URL=http://localhost:3001/api
```

### 3. Development

Start the dev server:

```bash
npm run dev
```

The app will be available at `http://localhost:3000`

### 4. Building for Production

Build the app:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## Project Structure

```
apps/web/
├── src/
│   ├── api/
│   │   └── client.ts           # HTTP client with interceptors
│   ├── components/
│   │   └── LoadingSpinner.tsx  # Reusable components
│   ├── context/
│   │   └── AuthContext.tsx     # Authentication state
│   ├── pages/
│   │   ├── Login.tsx           # Login page
│   │   ├── Signup.tsx          # Signup page
│   │   ├── Dashboard.tsx       # Main dashboard
│   │   ├── Protocols.tsx       # Protocol list
│   │   ├── ProtocolDetail.tsx  # Protocol viewer
│   │   ├── CreateProtocol.tsx  # Create protocol
│   │   ├── Search.tsx          # Search interface
│   │   ├── SimulationResults.tsx # Results viewer
│   │   └── Settings.tsx        # User settings
│   ├── App.tsx                 # Main app component
│   ├── index.tsx               # Entry point
│   └── index.css               # Global styles
├── index.html                  # HTML template
├── package.json                # Dependencies
├── vite.config.ts              # Vite configuration
├── tailwind.config.js          # Tailwind configuration
├── postcss.config.js           # PostCSS configuration
└── tsconfig.json               # TypeScript configuration
```

## Architecture

### Authentication Flow

1. User enters credentials on Login page
2. `AuthContext` calls `apiClient.login()`
3. API returns JWT token
4. Token stored in localStorage
5. Token added to all subsequent requests
6. Protected routes verify authentication
7. Logout clears token and redirects to login

### API Integration

All API calls go through the centralized `apiClient`:

```typescript
import { apiClient } from '../api/client'

// Making requests
const protocols = await apiClient.getProtocols(page, limit)
const protocol = await apiClient.getProtocol(id)
const result = await apiClient.runSimulation(protocolId, params)

// Error handling is automatic
// 401 responses trigger automatic logout
// All errors are formatted consistently
```

### State Management

- **Authentication**: React Context (`AuthContext`)
- **Component State**: React hooks (`useState`)
- **API Data**: Fetched on component mount (`useEffect`)
- **Future**: Can be upgraded to Redux or Zustand if needed

### Styling

All styling is done with Tailwind CSS utility classes. No custom CSS needed for most cases.

```tsx
<div className="flex items-center justify-center gap-4 p-6 bg-white rounded-lg shadow">
  <h1 className="text-2xl font-bold text-gray-900">Hello</h1>
</div>
```

## Common Tasks

### Adding a New Page

1. Create file in `src/pages/NewPage.tsx`
2. Add route in `src/App.tsx`
3. Create navigation link

```tsx
// src/pages/NewPage.tsx
import React from 'react'
import { useAuth } from '../context/AuthContext'

const NewPage: React.FC = () => {
  const { user } = useAuth()
  
  return (
    <div>
      <h1>New Page</h1>
      <p>Welcome, {user?.name}!</p>
    </div>
  )
}

export default NewPage

// src/App.tsx - add route:
<Route
  path="/new-page"
  element={
    <ProtectedRoute>
      <NewPage />
    </ProtectedRoute>
  }
/>
```

### Adding a New API Endpoint

1. Add method to `src/api/client.ts`:

```typescript
async getNewData(): Promise<any> {
  const response = await this.client.get('/new-data')
  return response.data
}
```

2. Use in component:

```typescript
const data = await apiClient.getNewData()
```

### Adding a New Component

```tsx
// src/components/NewComponent.tsx
import React from 'react'

interface NewComponentProps {
  title: string
  onAction?: () => void
}

const NewComponent: React.FC<NewComponentProps> = ({ title, onAction }) => {
  return (
    <div className="p-4 bg-white rounded-lg shadow">
      <h2 className="text-lg font-semibold">{title}</h2>
      {onAction && (
        <button
          onClick={onAction}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Action
        </button>
      )}
    </div>
  )
}

export default NewComponent
```

## Performance Optimization

### Code Splitting

React Router automatically code-splits pages. Each page is loaded only when needed.

### Image Optimization

Use proper image formats and sizes. Consider:
- WebP for modern browsers
- Lazy loading with `loading="lazy"`
- Responsive images with `srcset`

### Bundle Analysis

```bash
npm run build -- --analyze
```

### Lighthouse Audit

1. Build the app: `npm run build`
2. Preview: `npm run preview`
3. Open in Chrome DevTools → Lighthouse

## Testing

### Unit Tests

```bash
npm run test
```

Tests go in `src/**/*.test.ts(x)` files.

### E2E Tests

Consider adding Cypress or Playwright:

```bash
npm install -D cypress
npm run cypress:open
```

## Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Connect repo to Vercel
3. Set environment variables
4. Vercel auto-deploys on push

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "run", "preview"]
```

### Traditional Server

```bash
npm run build
# Copy dist/ to web server
# Configure server to serve index.html for all routes
```

## Troubleshooting

### "Cannot find module" errors

Clear node_modules and reinstall:

```bash
rm -rf node_modules package-lock.json
npm install
```

### API connection errors

1. Check backend is running: `curl http://localhost:3001/api`
2. Check `.env` REACT_APP_API_URL
3. Check browser console for CORS errors
4. Verify proxy config in `vite.config.ts`

### TypeScript errors

```bash
npm run type-check
```

### Hot reload not working

1. Clear browser cache
2. Restart dev server: `npm run dev`
3. Check Vite config

## Security Best Practices

1. **Never commit `.env`** - Add to `.gitignore`
2. **Sanitize user input** - Always validate/escape
3. **HTTPS only** - Use HTTPS in production
4. **CORS headers** - Configure properly on backend
5. **CSP headers** - Set Content-Security-Policy
6. **XSS protection** - React auto-escapes by default
7. **Token security** - Store in httpOnly cookies if possible

## Documentation

- [React Documentation](https://react.dev)
- [React Router Documentation](https://reactrouter.com)
- [Tailwind CSS Documentation](https://tailwindcss.com)
- [Vite Documentation](https://vitejs.dev)
- [TypeScript Documentation](https://www.typescriptlang.org)

## Support

For issues or questions:

1. Check the [Testing Report](./TESTING_REPORT.md)
2. Review the [Fixes Action Plan](./FIXES_ACTION_PLAN.md)
3. Check [API Documentation](../../../api.md)

---

**Last Updated:** June 20, 2026  
**Frontend Version:** 1.0.0  
**Status:** Production Ready ✅
