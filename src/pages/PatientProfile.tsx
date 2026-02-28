import React from 'react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { 
  Activity, 
  FileText, 
  Calendar, 
  Plus, 
  Brain, 
  Download,
  Stethoscope,
  Clock,
  User
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function PatientProfile() {
  const { id } = useParams();
  const user = useAuthStore(state => state.user);
  const [patient, setPatient] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('history');
  
  // AI States
  const [symptoms, setSymptoms] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);

  // Prescription States
  const [showPrescriptionModal, setShowPrescriptionModal] = useState(false);
  const [medicines, setMedicines] = useState([{ name: '', dosage: '', duration: '' }]);
  const [instructions, setInstructions] = useState('');
  const [generateAiExplanation, setGenerateAiExplanation] = useState(false);

  const fetchPatient = async () => {
    try {
      const { data } = await api.get(`/patients/${id}`);
      setPatient(data);
    } catch (error) {
      toast.error('Failed to load patient profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatient();
  }, [id]);

  const handleAiCheck = async () => {
    if (!symptoms) return toast.error('Please enter symptoms');
    setAiLoading(true);
    try {
      const { data } = await api.post('/ai/symptom-checker', {
        symptoms,
        age: patient.age,
        gender: patient.gender,
        patientId: patient.id
      });
      setAiResult(data);
      toast.success('AI Analysis Complete');
      fetchPatient(); // Refresh logs
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'AI Analysis failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddPrescription = async () => {
    try {
      await api.post('/prescriptions', {
        patientId: patient.id,
        medicines,
        instructions,
        generateAiExplanation
      });
      toast.success('Prescription added');
      setShowPrescriptionModal(false);
      fetchPatient();
    } catch (error) {
      toast.error('Failed to add prescription');
    }
  };

  const downloadPdf = (prescription: any) => {
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text('Medical Prescription', 105, 20, { align: 'center' });
    
    doc.setFontSize(12);
    doc.text(`Patient: ${patient.name}`, 20, 40);
    doc.text(`Age/Gender: ${patient.age} / ${patient.gender}`, 20, 48);
    doc.text(`Date: ${new Date(prescription.createdAt).toLocaleDateString()}`, 20, 56);
    
    const meds = JSON.parse(prescription.medicines);
    autoTable(doc, {
      startY: 70,
      head: [['Medicine', 'Dosage', 'Duration']],
      body: meds.map((m: any) => [m.name, m.dosage, m.duration]),
    });
    
    doc.text('Instructions:', 20, (doc as any).lastAutoTable.finalY + 10);
    doc.text(prescription.instructions || 'N/A', 20, (doc as any).lastAutoTable.finalY + 18);
    
    doc.save(`Prescription_${patient.name}_${prescription.id}.pdf`);
  };

  if (loading) return <div className="p-8">Loading profile...</div>;

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      {/* Header Profile Card */}
      <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 flex flex-col md:flex-row gap-8 items-center">
        <div className="w-32 h-32 bg-emerald-100 rounded-full flex items-center justify-center text-4xl font-bold text-emerald-600 border-4 border-white shadow-lg">
          {patient.name[0]}
        </div>
        <div className="flex-1 text-center md:text-left">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">{patient.name}</h1>
          <div className="flex flex-wrap justify-center md:justify-start gap-4 text-slate-500">
            <span className="flex items-center gap-1"><User size={16} /> {patient.age} Years</span>
            <span className="flex items-center gap-1"><Activity size={16} /> {patient.gender}</span>
            <span className="flex items-center gap-1"><Clock size={16} /> Joined {new Date(patient.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
        <div className="flex gap-3">
          {user?.role !== 'Patient' && (
            <>
              <button 
                onClick={() => setShowPrescriptionModal(true)}
                className="bg-emerald-600 text-white px-6 py-2.5 rounded-xl font-semibold hover:bg-emerald-700 flex items-center gap-2"
              >
                <Plus size={18} /> Prescription
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-slate-200">
        <TabButton active={activeTab === 'history'} onClick={() => setActiveTab('history')} label="Medical History" icon={<Clock size={18} />} />
        {user?.role === 'Doctor' && (
          <TabButton active={activeTab === 'ai'} onClick={() => setActiveTab('ai')} label="AI Diagnostic" icon={<Brain size={18} />} />
        )}
        <TabButton active={activeTab === 'prescriptions'} onClick={() => setActiveTab('prescriptions')} label="Prescriptions" icon={<FileText size={18} />} />
      </div>

      {/* Tab Content */}
      <div className="min-h-[400px]">
        {activeTab === 'history' && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-slate-900">Timeline</h2>
            <div className="relative pl-8 border-l-2 border-slate-100 space-y-8">
              {patient.diagnosisLogs.map((log: any) => (
                <div key={log.id} className="relative">
                  <div className="absolute -left-[41px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-4 border-white shadow-sm" />
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-bold text-slate-900">AI Symptom Check</h4>
                      <span className="text-xs text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-sm text-slate-600 mb-4">Symptoms: {log.symptoms}</p>
                    {log.aiResponse && (
                      <div className="bg-slate-50 p-4 rounded-xl text-xs space-y-2">
                        <p className="font-bold text-emerald-700">AI Analysis:</p>
                        <p>{JSON.parse(log.aiResponse).riskLevel} Risk Level</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {patient.appointments.map((appt: any) => (
                <div key={appt.id} className="relative">
                  <div className="absolute -left-[41px] top-0 w-4 h-4 rounded-full bg-blue-500 border-4 border-white shadow-sm" />
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-bold text-slate-900">Appointment</h4>
                      <span className="text-xs text-slate-400">{new Date(appt.date).toLocaleString()}</span>
                    </div>
                    <p className="text-sm text-slate-600">Status: <span className="capitalize font-semibold">{appt.status}</span></p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center text-purple-600">
                <Brain />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Smart Symptom Checker</h2>
                <p className="text-sm text-slate-500">Powered by Gemini AI for clinical decision support.</p>
              </div>
            </div>

            <div className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">Describe Symptoms</label>
              <textarea 
                className="w-full p-4 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-purple-500 min-h-[120px]"
                placeholder="e.g. Persistent cough for 3 days, high fever, chest pain..."
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
              />
              <button 
                onClick={handleAiCheck}
                disabled={aiLoading}
                className="w-full bg-purple-600 text-white py-3 rounded-xl font-bold hover:bg-purple-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {aiLoading ? 'AI is analyzing...' : <><Stethoscope size={20} /> Analyze Symptoms</>}
              </button>
            </div>

            {aiResult && (
              <div className="mt-8 p-6 bg-purple-50 rounded-2xl border border-purple-100 space-y-4 animate-in fade-in slide-in-from-bottom-4">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-purple-900">Analysis Result</h3>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                    aiResult.riskLevel === 'High' ? 'bg-red-100 text-red-700' : 
                    aiResult.riskLevel === 'Medium' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {aiResult.riskLevel} Risk
                  </span>
                </div>
                <div>
                  <p className="text-sm font-bold text-purple-800 mb-1">Possible Conditions:</p>
                  <ul className="list-disc list-inside text-sm text-purple-700">
                    {aiResult.conditions?.map((c: string) => <li key={c}>{c}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="text-sm font-bold text-purple-800 mb-1">Suggested Tests:</p>
                  <p className="text-sm text-purple-700">{aiResult.suggestedTests}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'prescriptions' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {patient.prescriptions.map((pres: any) => (
              <div key={pres.id} className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h4 className="font-bold text-slate-900">Prescription #{pres.id}</h4>
                    <p className="text-xs text-slate-400">{new Date(pres.createdAt).toLocaleDateString()}</p>
                  </div>
                  <button 
                    onClick={() => downloadPdf(pres)}
                    className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                  >
                    <Download size={20} />
                  </button>
                </div>
                <div className="space-y-2 mb-4">
                  {JSON.parse(pres.medicines).map((m: any, i: number) => (
                    <div key={i} className="text-sm flex justify-between">
                      <span className="font-medium text-slate-700">{m.name}</span>
                      <span className="text-slate-500">{m.dosage} • {m.duration}</span>
                    </div>
                  ))}
                </div>
                {pres.notes && (
                  <div className="mt-4 pt-4 border-t border-slate-50">
                    <p className="text-xs text-slate-500 italic">{pres.notes}</p>
                  </div>
                )}
              </div>
            ))}
            {patient.prescriptions.length === 0 && <p className="col-span-full text-center text-slate-400 py-12">No prescriptions found.</p>}
          </div>
        )}
      </div>

      {/* Prescription Modal */}
      {showPrescriptionModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-8 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold text-slate-900 mb-6">New Prescription</h2>
            <div className="space-y-6">
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-bold text-slate-700">Medicines</label>
                  <button 
                    onClick={() => setMedicines([...medicines, { name: '', dosage: '', duration: '' }])}
                    className="text-emerald-600 text-sm font-bold flex items-center gap-1 hover:underline"
                  >
                    <Plus size={14} /> Add Medicine
                  </button>
                </div>
                {medicines.map((med, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-3">
                    <input 
                      placeholder="Medicine Name" 
                      className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500"
                      value={med.name}
                      onChange={(e) => {
                        const newMeds = [...medicines];
                        newMeds[idx].name = e.target.value;
                        setMedicines(newMeds);
                      }}
                    />
                    <input 
                      placeholder="Dosage (e.g. 1-0-1)" 
                      className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500"
                      value={med.dosage}
                      onChange={(e) => {
                        const newMeds = [...medicines];
                        newMeds[idx].dosage = e.target.value;
                        setMedicines(newMeds);
                      }}
                    />
                    <input 
                      placeholder="Duration" 
                      className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500"
                      value={med.duration}
                      onChange={(e) => {
                        const newMeds = [...medicines];
                        newMeds[idx].duration = e.target.value;
                        setMedicines(newMeds);
                      }}
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Instructions</label>
                <textarea 
                  className="w-full p-4 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 min-h-[80px]"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-3 p-4 bg-emerald-50 rounded-xl">
                <input 
                  type="checkbox" 
                  id="ai-explain"
                  className="w-5 h-5 accent-emerald-600"
                  checked={generateAiExplanation}
                  onChange={(e) => setGenerateAiExplanation(e.target.checked)}
                />
                <label htmlFor="ai-explain" className="text-sm font-medium text-emerald-900">
                  Generate AI Patient-Friendly Explanation (Pro Feature)
                </label>
              </div>

              <div className="flex gap-4 pt-4">
                <button 
                  onClick={() => setShowPrescriptionModal(false)}
                  className="flex-1 py-3 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleAddPrescription}
                  className="flex-1 py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 shadow-lg shadow-emerald-100"
                >
                  Save & Generate PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TabButton({ active, onClick, label, icon }: any) {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-2 px-6 py-4 font-bold transition-all border-b-2 ${
        active ? 'text-emerald-600 border-emerald-600' : 'text-slate-400 border-transparent hover:text-slate-600'
      }`}
    >
      {icon} {label}
    </button>
  );
}
