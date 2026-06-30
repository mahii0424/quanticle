import React, { useState, useEffect, useCallback } from "react";
import { 
  FlaskConical, Plus, Trash2, AlertTriangle, ShieldAlert, 
  RefreshCw, X, Search
} from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { apiFetch } from "../lib/apiFetch";
import SonarLoader from "./SonarLoader";

interface InventoryItem {
  id: string;
  name: string;
  quantity: string;
  location: string;
}

interface SafetyNotes {
  main_hazards: string;
  safe_handling: string;
  storage: string;
  emergency: string;
}

function loadInventory(): InventoryItem[] {
  try {
    const raw = localStorage.getItem("quanticle_inventory");
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return [];
}

function saveInventory(items: InventoryItem[]) {
  localStorage.setItem("quanticle_inventory", JSON.stringify(items));
}

function getSafetyCacheKey(itemName: string): string {
  return `quanticle_safety_${itemName.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
}

function loadSafetyCache(itemName: string): SafetyNotes | null {
  try {
    const raw = localStorage.getItem(getSafetyCacheKey(itemName));
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return null;
}

function saveSafetyCache(itemName: string, notes: SafetyNotes) {
  localStorage.setItem(getSafetyCacheKey(itemName), JSON.stringify(notes));
}

export default function Inventory() {
  const { accessToken } = useAuth();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Safety notes state
  const [safetyModalItem, setSafetyModalItem] = useState<InventoryItem | null>(null);
  const [safetyNotes, setSafetyNotes] = useState<SafetyNotes | null>(null);
  const [safetyLoading, setSafetyLoading] = useState(false);
  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [safetyFromCache, setSafetyFromCache] = useState(false);

  // Load inventory from API on mount
  useEffect(() => {
    if (!accessToken) return;
    setLoading(true);
    apiFetch("/api/inventory", {}, accessToken)
      .then(r => r.json())
      .then(data => {
        setItems(data || []);
      })
      .catch(() => {
        setItems(loadInventory());
      })
      .finally(() => setLoading(false));
  }, [accessToken]);

  // Sync items to localStorage as backup cache
  useEffect(() => {
    if (items.length > 0) {
      localStorage.setItem("quanticle_inventory", JSON.stringify(items));
    }
  }, [items]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setNewName("");
    setNewQuantity("");
    setNewLocation("");

    // POST to server — use real ID from Supabase response
    try {
      const res = await apiFetch("/api/inventory", {
        method: "POST",
        body: JSON.stringify({ name: newName.trim(), quantity: newQuantity.trim(), location: newLocation.trim() })
      }, accessToken);
      const saved = await res.json();
      const item: InventoryItem = {
        id: saved.id,
        name: newName.trim(),
        quantity: newQuantity.trim(),
        location: newLocation.trim()
      };
      const updated = [item, ...items];
      setItems(updated);
      saveInventory(updated);
    } catch (err: any) {
      console.error("Failed to add inventory item:", err);
    }
  };

  const handleDeleteItem = (id: string) => {
    const updated = items.filter(i => i.id !== id);
    setItems(updated);
    saveInventory(updated);

    apiFetch(`/api/inventory/${id}`, { method: "DELETE" }, accessToken).catch(() => {});
  };

  const filteredItems = items.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q)
    );
  });

  const openSafetyNotes = useCallback(async (item: InventoryItem) => {
    if (!item.name.trim()) return;

    setSafetyModalItem(item);
    setSafetyError(null);

    // Check cache first
    const cached = loadSafetyCache(item.name);
    if (cached) {
      setSafetyNotes(cached);
      setSafetyFromCache(true);
      setSafetyLoading(false);
      return;
    }

    setSafetyLoading(true);
    setSafetyNotes(null);
    setSafetyFromCache(false);

    try {
      const result = await fetchWithErrorHandling<SafetyNotes>("/api/ai/inventory/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: item.name,
          quantity: item.quantity,
          location: item.location
        })
      }, accessToken);

      if (result.success) {
        setSafetyNotes(result.data);
        saveSafetyCache(item.name, result.data);
      } else {
        setSafetyError(result.userMessage);
      }
    } catch (err: any) {
      setSafetyError(err.message || "Couldn't load safety notes. Please try again.");
    } finally {
      setSafetyLoading(false);
    }
  }, []);

  const refreshSafetyNotes = async () => {
    if (!safetyModalItem) return;
    // Clear cache for this item
    localStorage.removeItem(getSafetyCacheKey(safetyModalItem.name));
    setSafetyFromCache(false);
    setSafetyLoading(true);
    setSafetyError(null);
    setSafetyNotes(null);

    try {
      const result = await fetchWithErrorHandling<SafetyNotes>("/api/ai/inventory/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: safetyModalItem.name,
          quantity: safetyModalItem.quantity,
          location: safetyModalItem.location
        })
      }, accessToken);

      if (result.success) {
        setSafetyNotes(result.data);
        saveSafetyCache(safetyModalItem.name, result.data);
      } else {
        setSafetyError(result.userMessage);
      }
    } catch (err: any) {
      setSafetyError(err.message || "Couldn't load safety notes. Please try again.");
    } finally {
      setSafetyLoading(false);
    }
  };

  const closeSafetyModal = () => {
    setSafetyModalItem(null);
    setSafetyNotes(null);
    setSafetyError(null);
    setSafetyLoading(false);
    setSafetyFromCache(false);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SonarLoader message="Loading inventory from lab database..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-emerald-400" />
          Lab Inventory
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Track your lab materials, chemicals, and reagents. Get AI-powered safety notes for any item.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        {/* Add Item Form */}
        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleAddItem} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-xs text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-800/80">
              Add Inventory Item
            </h3>

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Item Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Sodium Chloride"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              />
              {!newName.trim() && (
                <p className="text-[9px] text-slate-600 font-mono mt-0.5">Enter an item name first.</p>
              )}
            </div>

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Quantity</label>
              <input
                type="text"
                placeholder="e.g. 500 mL, 1 kg"
                value={newQuantity}
                onChange={(e) => setNewQuantity(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Storage Location</label>
              <input
                type="text"
                placeholder="e.g. Cabinet B3, Fume Hood"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              />
            </div>

            <button
              type="submit"
              className="w-full py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded text-xs cursor-pointer transition-colors flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add to Inventory
            </button>
          </form>
        </div>

        {/* Inventory List */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-xs text-slate-400 uppercase tracking-wider">
                Inventory Items ({items.length})
              </h3>
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-48 bg-slate-950 border border-slate-800 rounded pl-8 pr-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none"
                />
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="text-center py-8 text-slate-500 bg-slate-950/20 rounded-xl border border-dashed border-slate-800">
                {items.length === 0 ? (
                  <div className="space-y-2">
                    <FlaskConical className="w-8 h-8 mx-auto text-slate-700" />
                    <p className="text-xs font-semibold">No inventory items yet</p>
                    <p className="text-[10px]">Add your first lab material to get started.</p>
                  </div>
                ) : (
                  <p className="text-xs font-semibold">No items match your search.</p>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                {filteredItems.map(item => (
                  <div
                    key={item.id}
                    className="bg-slate-950/60 border border-slate-800 rounded-lg p-3 flex items-center justify-between hover:border-emerald-500/20 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <FlaskConical className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                        <span className="text-xs font-bold text-slate-200 truncate">{item.name}</span>
                      </div>
                      <div className="flex gap-3 mt-1 text-[10px] text-slate-500 font-mono">
                        {item.quantity && <span>Qty: {item.quantity}</span>}
                        {item.location && <span>Loc: {item.location}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => openSafetyNotes(item)}
                        className="px-2 py-1 text-[9px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 rounded flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        Safety Notes
                      </button><button onClick={() => handleDeleteItem(item.id)} className="p-1 min-h-[44px] min-w-[44px] text-slate-500 hover:text-rose-400 transition-colors cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Safety Notes Modal */}
      {safetyModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/20 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl text-left">
            {/* Header */}
            <div className="bg-slate-950 p-4 border-b border-slate-800 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-100">Safety Notes</h3>
                  <p className="text-[10px] text-slate-500 font-mono">{safetyModalItem.name}</p>
                </div>
              </div>
              <button
                onClick={closeSafetyModal}
                className="p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4">
              {safetyLoading && !safetyNotes ? (
                <div className="flex items-center justify-center py-10">
                  <div className="flex items-center gap-2 text-[10px] text-amber-400 font-mono">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Loading safety information...
                  </div>
                </div>
              ) : safetyError ? (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-lg text-[10px] text-rose-300 text-center">
                  <AlertTriangle className="w-5 h-5 mx-auto mb-2" />
                  {safetyError}
                </div>
              ) : safetyNotes ? (
                <div className="space-y-3">
                  {safetyFromCache && (
                    <div className="flex items-center justify-between p-2 bg-slate-950 rounded border border-slate-700/50">
                      <span className="text-[9px] text-slate-500 font-mono">Showing cached version</span>
                      <button
                        onClick={refreshSafetyNotes}
                        className="px-2 py-0.5 text-[9px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh
                      </button>
                    </div>
                  )}

                  {/* Main hazards — amber */}
                  <div className="p-3 bg-slate-950 border-l-2 border-amber-500 rounded">
                    <span className="text-[9px] font-bold text-amber-400 uppercase tracking-wider font-mono block mb-1">⚠ Main Hazards</span>
                    <p className="text-[10.5px] text-slate-300 leading-relaxed">{safetyNotes.main_hazards}</p>
                  </div>

                  {/* Safe handling — green */}
                  <div className="p-3 bg-slate-950 border-l-2 border-emerald-500 rounded">
                    <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wider font-mono block mb-1">✓ Safe Handling</span>
                    <p className="text-[10.5px] text-slate-300 leading-relaxed">{safetyNotes.safe_handling}</p>
                  </div>

                  {/* Storage — blue */}
                  <div className="p-3 bg-slate-950 border-l-2 border-blue-500 rounded">
                    <span className="text-[9px] font-bold text-blue-400 uppercase tracking-wider font-mono block mb-1">✦ Storage</span>
                    <p className="text-[10.5px] text-slate-300 leading-relaxed">{safetyNotes.storage}</p>
                  </div>

                  {/* Emergency — red */}
                  <div className="p-3 bg-slate-950 border-l-2 border-red-500 rounded">
                    <span className="text-[9px] font-bold text-red-400 uppercase tracking-wider font-mono block mb-1">❗ Emergency</span>
                    <p className="text-[10.5px] text-slate-300 leading-relaxed">{safetyNotes.emergency}</p>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
