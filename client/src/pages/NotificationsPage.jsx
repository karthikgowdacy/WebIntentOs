import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';

export function NotificationsPage() {
  const { toast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data || []);
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchNotifications(); }, []);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`, {});
      setNotifications((items) => items.map((item) => item._id === id ? { ...item, read: true } : item));
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-primary">Notifications</h1>
        <p className="text-xs text-secondary mt-1">Workspace approvals, assignments, comments and account activity.</p>
      </div>
      <div className="surface-card rounded-lg divide-y divide-[var(--border-subtle)]">
        {loading ? (
          <p className="p-5 text-xs text-muted">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            <Bell className="w-5 h-5 mx-auto mb-2" />
            No notifications.
          </div>
        ) : notifications.map((item) => (
          <button
            key={item._id}
            type="button"
            onClick={() => markRead(item._id)}
            className={`w-full text-left p-4 flex items-start gap-3 ${item.read ? 'opacity-70' : 'bg-violet-500/5'}`}
          >
            <CheckCheck className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-primary">{item.title}</div>
              <div className="text-[11px] text-secondary mt-1">{item.message}</div>
              <div className="text-[10px] text-muted mt-1">{new Date(item.createdAt).toLocaleString()}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
