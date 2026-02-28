import { useEffect, useState } from 'react';
import { useAuthStore } from '../store/authStore';
import api from '../services/api';
import { 
  Users, 
  Calendar, 
  TrendingUp, 
  DollarSign,
  Activity,
  Clock,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line
} from 'recharts';
import { toast } from 'react-hot-toast';

export default function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const [stats, setStats] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, apptRes] = await Promise.all([
          user?.plan === 'Pro' ? api.get('/analytics') : Promise.resolve({ data: null }),
          api.get('/appointments')
        ]);
        setStats(statsRes.data);
        setAppointments(apptRes.data);
      } catch (error: any) {
        if (error.response?.status !== 403) {
          toast.error('Failed to load dashboard data');
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [user]);

  if (loading) return <div className="p-8">Loading dashboard...</div>;

  return (
    <div className="p-8 space-y-8">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Welcome, {user?.name}</h1>
          <p className="text-slate-500">Here's what's happening in your clinic today.</p>
        </div>
        {user?.plan === 'Free' && (
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-center gap-3">
            <AlertCircle className="text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Free Plan Active</p>
              <p className="text-xs text-amber-700">Upgrade to Pro for AI & Analytics</p>
            </div>
            <button className="bg-amber-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-amber-700">
              Upgrade
            </button>
          </div>
        )}
      </div>

      {/* Stats Grid */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard icon={<Users className="text-blue-600" />} label="Total Patients" value={stats.totalPatients} color="bg-blue-50" />
          <StatCard icon={<Activity className="text-emerald-600" />} label="Total Doctors" value={stats.totalDoctors} color="bg-emerald-50" />
          <StatCard icon={<Calendar className="text-purple-600" />} label="Monthly Appts" value={stats.monthlyAppointments?.length || 0} color="bg-purple-50" />
          <StatCard icon={<DollarSign className="text-amber-600" />} label="Est. Revenue" value={`$${stats.simulatedRevenue}`} color="bg-amber-50" />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Appointments List */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Clock className="text-emerald-600" /> Recent Appointments
            </h2>
          </div>
          <div className="space-y-4">
            {appointments.slice(0, 5).map((appt) => (
              <div key={appt.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center font-bold text-slate-400 border border-slate-200">
                    {appt.patientName[0]}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{appt.patientName}</p>
                    <p className="text-xs text-slate-500">{new Date(appt.date).toLocaleString()}</p>
                  </div>
                </div>
                <StatusBadge status={appt.status} />
              </div>
            ))}
            {appointments.length === 0 && <p className="text-center text-slate-400 py-8">No appointments found.</p>}
          </div>
        </div>

        {/* Analytics Chart */}
        {stats && (
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <h2 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
              <TrendingUp className="text-emerald-600" /> Appointment Trends
            </h2>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.monthlyAppointments}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                  <Tooltip 
                    contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                  />
                  <Line type="monotone" dataKey="count" stroke="#10b981" strokeWidth={3} dot={{r: 4, fill: '#10b981'}} activeDot={{r: 6}} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: any) {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4">
      <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center`}>
        {icon}
      </div>
      <div>
        <p className="text-sm text-slate-500 font-medium">{label}</p>
        <p className="text-2xl font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: any = {
    pending: 'bg-amber-100 text-amber-700',
    confirmed: 'bg-blue-100 text-blue-700',
    completed: 'bg-emerald-100 text-emerald-700',
  };
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${styles[status]}`}>
      {status}
    </span>
  );
}
