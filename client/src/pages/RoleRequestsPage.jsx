import { useEffect, useState } from 'react';
import { ShieldCheck, UserRound, CheckCircle2, XCircle, Clock3 } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { RoleBadge } from '../components/ui/Badges.jsx';

const TABS = ['pending', 'approved', 'rejected'];

export function RoleRequestsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState('pending');
  const [requests, setRequests] = useState([]);
  const [mine, setMine] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState({});
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [mineRes, adminRes, membershipRes] = await Promise.all([
        api.get('/role-requests/mine'),
        user?.role === 'Admin' ? api.get('/role-requests', { params: { status: tab } }) : Promise.resolve(null),
        user?.role === 'Admin' ? api.get('/memberships', { params: { status: 'pending' } }) : Promise.resolve(null),
      ]);
      setMine(mineRes.data.data || []);
      if (adminRes) setRequests(adminRes.data.data || []);
      if (membershipRes) setMemberships(membershipRes.data.data || []);
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [tab, user?.role]);

  const submitRequest = async (event) => {
    event.preventDefault();
    try {
      await api.post('/role-requests/request', { reason });
      setReason('');
      toast('Manager role request submitted.', { type: 'success' });
      fetchData();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  const review = async (requestId, action) => {
    const adminComment = String(comment[requestId] || '').trim();
    if (adminComment.length < 3) {
      toast('Provide a short review comment.', { type: 'error' });
      return;
    }
    if (!window.confirm(`${action === 'approve' ? 'Approve' : 'Reject'} this role request?`)) return;
    try {
      await api.post(`/role-requests/${requestId}/${action}`, { adminComment });
      toast(`Role request ${action === 'approve' ? 'approved' : 'rejected'}.`, { type: 'success' });
      fetchData();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  const reviewMembership = async (membershipId, action) => {
    const membershipComment = String(comment[`membership-${membershipId}`] || '').trim();
    if (membershipComment.length < 3) {
      toast('Provide a membership review comment.', { type: 'error' });
      return;
    }
    if (!window.confirm(`${action === 'approve' ? 'Approve' : 'Reject'} this membership request?`)) return;
    try {
      await api.post(`/memberships/${membershipId}/${action}`, { comment: membershipComment });
      toast(`Membership ${action === 'approve' ? 'approved' : 'rejected'}.`, { type: 'success' });
      fetchData();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-primary">Role Requests</h1>
        <p className="text-xs text-secondary mt-1">Request Manager access or review employee upgrade requests.</p>
      </div>

      {user?.role === 'Member' && (
        <div className="surface-card rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <ShieldCheck className="w-4 h-4 text-violet-400" />
            Request Role Upgrade
          </div>
          <form onSubmit={submitRequest} className="space-y-3">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={10}
              maxLength={1000}
              required
              placeholder="Explain why you need Manager access..."
              className="w-full min-h-24 px-3 py-2 rounded-md text-xs surface-elevated border border-subtle text-primary placeholder:text-muted"
            />
            <button type="submit" className="px-4 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white">
              Request Manager Access
            </button>
          </form>

          <div className="pt-2 space-y-2">
            <p className="text-xs font-semibold text-primary">Request History</p>
            {mine.map((item) => (
              <div key={item._id} className="p-3 rounded-lg surface-elevated border border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="text-xs text-primary font-medium">Member → {item.requestedRole}</div>
                  <div className="text-[11px] text-muted mt-1">{item.reason}</div>
                </div>
                <span className={`text-[11px] px-2 py-1 rounded-md border self-start sm:self-auto ${item.status === 'approved' ? 'text-emerald-400 border-emerald-500/30' : item.status === 'rejected' ? 'text-rose-400 border-rose-500/30' : 'text-amber-400 border-amber-500/30'}`}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {user?.role === 'Admin' && (
        <div className="surface-card rounded-lg p-5 space-y-4">
          {memberships.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-primary">Pending Membership Requests</p>
              {memberships.map((membership) => (
                <div key={membership._id} className="p-4 rounded-lg surface-elevated border border-subtle space-y-2">
                  <div className="text-xs text-primary font-semibold">{membership.userId?.name} · {membership.userId?.email}</div>
                  <div className="text-[11px] text-secondary">Requested: {membership.requestedRole}</div>
                  {membership.reviewComment && <div className="text-[11px] text-muted">Reason: {membership.reviewComment}</div>}
                  <input
                    value={comment[`membership-${membership._id}`] || ''}
                    onChange={(e) => setComment((state) => ({ ...state, [`membership-${membership._id}`]: e.target.value }))}
                    placeholder="Review comment (required)"
                    className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary"
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => reviewMembership(membership._id, 'approve')} className="px-3 py-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300">Approve</button>
                    <button type="button" onClick={() => reviewMembership(membership._id, 'reject')} className="px-3 py-2 rounded-md border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300">Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 p-1 rounded-lg surface-elevated border border-subtle">
            {TABS.map((value) => (
              <button key={value} type="button" onClick={() => setTab(value)} className={`py-2 rounded-md text-xs font-medium capitalize ${tab === value ? 'bg-violet-600 text-white' : 'text-secondary'}`}>
                {value}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-xs text-muted">Loading role requests...</p>
          ) : requests.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">No {tab} role requests.</p>
          ) : requests.map((item) => (
            <div key={item._id} className="p-4 rounded-lg surface-elevated border border-subtle space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center"><UserRound className="w-4 h-4 text-violet-400" /></div>
                  <div>
                    <div className="text-xs text-primary font-semibold">{item.userId?.name}</div>
                    <div className="text-[11px] text-muted">{item.userId?.email} · {item.userId?.department}</div>
                    <div className="mt-1"><RoleBadge role={item.currentRole} /></div>
                  </div>
                </div>
                <span className={`text-[11px] px-2 py-1 rounded-md border ${item.status === 'approved' ? 'text-emerald-400 border-emerald-500/30' : item.status === 'rejected' ? 'text-rose-400 border-rose-500/30' : 'text-amber-400 border-amber-500/30'}`}>
                  {item.status}
                </span>
              </div>
              <div className="text-xs text-secondary"><span className="text-muted">Reason:</span> {item.reason}</div>
              {item.adminComment && <div className="text-xs text-secondary"><span className="text-muted">Admin comment:</span> {item.adminComment}</div>}

              {item.status === 'pending' && (
                <div className="space-y-2">
                  <input
                    value={comment[item._id] || ''}
                    onChange={(e) => setComment((state) => ({ ...state, [item._id]: e.target.value }))}
                    placeholder="Review comment (required)"
                    className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary"
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => review(item._id, 'approve')} className="px-3 py-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300"><CheckCircle2 className="w-3 h-3 inline mr-1" />Approve</button>
                    <button type="button" onClick={() => review(item._id, 'reject')} className="px-3 py-2 rounded-md border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300"><XCircle className="w-3 h-3 inline mr-1" />Reject</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
