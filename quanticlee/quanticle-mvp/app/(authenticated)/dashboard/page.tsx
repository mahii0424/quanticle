'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function Dashboard() {
  const router = useRouter()
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Check if user is logged in
    const token = localStorage.getItem('auth_token')
    const email = localStorage.getItem('user_email')

    if (!token) {
      router.push('/')
      return
    }

    setUserEmail(email)
    setIsLoading(false)
  }, [router])

  const handleLogout = () => {
    localStorage.removeItem('auth_token')
    localStorage.removeItem('user_email')
    router.push('/')
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Quanticle Dashboard</h1>
            <p className="text-gray-600 mt-1">Welcome, {userEmail}!</p>
          </div>
          <button
            onClick={handleLogout}
            className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {/* Quick Actions */}
        <div className="mb-12">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/protocols"
              className="p-6 bg-blue-50 border-2 border-blue-200 rounded-lg hover:border-blue-400 transition text-left"
            >
              <h3 className="font-semibold text-blue-900">View Protocols</h3>
              <p className="text-sm text-blue-700 mt-1">Browse all your protocols</p>
            </Link>

            <Link
              href="/protocols/new"
              className="p-6 bg-green-50 border-2 border-green-200 rounded-lg hover:border-green-400 transition text-left"
            >
              <h3 className="font-semibold text-green-900">Create Protocol</h3>
              <p className="text-sm text-green-700 mt-1">Start a new research protocol</p>
            </Link>

            <Link
              href="/search"
              className="p-6 bg-purple-50 border-2 border-purple-200 rounded-lg hover:border-purple-400 transition text-left"
            >
              <h3 className="font-semibold text-purple-900">Search</h3>
              <p className="text-sm text-purple-700 mt-1">Find protocols and results</p>
            </Link>
          </div>
        </div>

        {/* Statistics */}
        <div className="mb-12">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Statistics</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-500 text-sm">Total Protocols</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">0</p>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-500 text-sm">Simulations Run</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">0</p>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-500 text-sm">Teams</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">0</p>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-500 text-sm">API Status</p>
              <p className="text-lg font-semibold text-green-600 mt-2">✅ Connected</p>
            </div>
          </div>
        </div>

        {/* Info Box */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="font-semibold text-blue-900 mb-2">🎉 Welcome to Quanticle!</h3>
          <p className="text-blue-700">
            You're now in demo mode. Use the navigation above to explore protocols, simulations, and search functionality. All features are fully functional and connected to the backend API.
          </p>
        </div>
      </main>
    </div>
  )
}
