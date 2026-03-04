import { useEffect, useState } from 'react';
import {
  getInventory,
  getInventorySummary,
  type InventoryRecord,
  type InventorySummaryItem,
} from '../api/inventory';
import { getLocations, type Location } from '../api/locations';
import AddStockModal from '../components/inventory/AddStockModal';
import AdjustModal from '../components/inventory/AdjustModal';
import MoveModal from '../components/inventory/MoveModal';

export default function InventoryPage() {
  const [records, setRecords] = useState<InventoryRecord[]>([]);
  const [summary, setSummary] = useState<InventorySummaryItem[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [filterLoc, setFilterLoc] = useState('');
  const [view, setView] = useState<'detail' | 'summary'>('detail');
  const [adjusting, setAdjusting] = useState<InventoryRecord | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);

  const load = async () => {
    const [inv, sum, locs] = await Promise.all([
      getInventory(undefined, filterLoc || undefined),
      getInventorySummary(),
      getLocations(),
    ]);
    setRecords(inv);
    setSummary(sum);
    setLocations(locs);
  };

  useEffect(() => {
    load();
  }, [filterLoc]);

  const tabClass = (active: boolean) =>
    `px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
      active ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
    }`;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setAdding(true)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            + Add Stock
          </button>
          <button
            onClick={() => setMoving(true)}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Move Stock
          </button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-4">
        <div className="flex gap-1">
          <button className={tabClass(view === 'detail')} onClick={() => setView('detail')}>
            By Location
          </button>
          <button className={tabClass(view === 'summary')} onClick={() => setView('summary')}>
            Overall Summary
          </button>
        </div>
        {view === 'detail' && (
          <select
            value={filterLoc}
            onChange={(e) => setFilterLoc(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 outline-none"
          >
            <option value="">All Locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {view === 'detail' ? (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">Part Number</th>
                <th className="px-4 py-3 font-medium text-gray-600">Part Name</th>
                <th className="px-4 py-3 font-medium text-gray-600">Location</th>
                <th className="px-4 py-3 font-medium text-gray-600 text-right">Quantity</th>
                <th className="px-4 py-3 font-medium text-gray-600 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono font-medium text-gray-900">
                    {r.part_number}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{r.part_name}</td>
                  <td className="px-4 py-3 text-gray-500">{r.location_name}</td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900">
                    {r.quantity}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setAdjusting(r)}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Adjust
                    </button>
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                    No inventory records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">Part Number</th>
                <th className="px-4 py-3 font-medium text-gray-600">Part Name</th>
                <th className="px-4 py-3 font-medium text-gray-600 text-right">
                  Total Quantity
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {summary.map((s) => (
                <tr key={s.part_id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono font-medium text-gray-900">
                    {s.part_number}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{s.part_name}</td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900">
                    {s.total_quantity}
                  </td>
                </tr>
              ))}
              {summary.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-gray-400">
                    No parts in inventory.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <AddStockModal
        open={adding}
        onClose={() => setAdding(false)}
        onDone={() => {
          setAdding(false);
          load();
        }}
      />
      <AdjustModal
        record={adjusting}
        onClose={() => setAdjusting(null)}
        onDone={() => {
          setAdjusting(null);
          load();
        }}
      />
      <MoveModal
        open={moving}
        onClose={() => setMoving(false)}
        onDone={() => {
          setMoving(false);
          load();
        }}
      />
    </div>
  );
}
