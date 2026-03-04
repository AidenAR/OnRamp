import { useEffect, useState } from 'react';
import {
  getLocations,
  createLocation,
  updateLocation,
  deleteLocation,
  type Location,
} from '../api/locations';
import Modal from '../components/ui/Modal';
import LocationForm from '../components/locations/LocationForm';

export default function LocationsPage() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);

  const load = () => getLocations().then(setLocations);

  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Locations</h1>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          + Add Location
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600">Name</th>
              <th className="px-4 py-3 font-medium text-gray-600">Type</th>
              <th className="px-4 py-3 font-medium text-gray-600">Description</th>
              <th className="px-4 py-3 font-medium text-gray-600 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {locations.map((l) => (
              <tr key={l.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{l.name}</td>
                <td className="px-4 py-3 text-gray-500 capitalize">{l.type ?? '—'}</td>
                <td className="px-4 py-3 text-gray-500 max-w-xs truncate">
                  {l.description ?? '—'}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => {
                      setEditing(l);
                      setShowForm(true);
                    }}
                    className="text-blue-600 hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    onClick={async () => {
                      if (confirm(`Deactivate location "${l.name}"?`)) {
                        await deleteLocation(l.id);
                        load();
                      }
                    }}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {locations.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-400">
                  No locations found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit Location' : 'New Location'}
      >
        <LocationForm
          initial={editing ?? undefined}
          onCancel={() => setShowForm(false)}
          onSubmit={async (data) => {
            if (editing) {
              await updateLocation(editing.id, data);
            } else {
              await createLocation(data);
            }
            setShowForm(false);
            load();
          }}
        />
      </Modal>
    </div>
  );
}
