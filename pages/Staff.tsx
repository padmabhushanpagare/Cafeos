
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { User, Clock, Trash2, Plus, Edit2, CheckCircle2, XCircle, Shield, CreditCard, Calendar, ArrowRight, Filter } from 'lucide-react';
import { Employee, TimeEntry } from '../types';
import { PinPad } from '../components/PinPad';
import { api } from '../services/api';

export const Staff: React.FC = () => {
  const { employees, timeEntries: contextTimeEntries, addEmployee, updateEmployee, deleteEmployee, performClockAction, currentTenant } = useCafe();
  const [activeTab, setActiveTab] = useState<'team' | 'timesheet' | 'payroll'>('team');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [showClockPad, setShowClockPad] = useState(false);
  const [clockMessage, setClockMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  
  // Payroll Date State
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [fetchedTimeEntries, setFetchedTimeEntries] = useState<TimeEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);

  // Form State
  const [formData, setFormData] = useState<Partial<Employee>>({
      name: '',
      role: 'Server',
      pin: '',
      hourlyRate: 0
  });

  // Fetch entries when month changes
  useEffect(() => {
      if (currentTenant && (activeTab === 'payroll' || activeTab === 'timesheet')) {
          setLoadingEntries(true);
          const start = new Date(selectedMonth + '-01').getTime();
          const end = new Date(new Date(selectedMonth + '-01').setMonth(new Date(selectedMonth).getMonth() + 1)).getTime();
          
          api.getTimeEntries(currentTenant.id, start, end)
             .then(setFetchedTimeEntries)
             .finally(() => setLoadingEntries(false));
      }
  }, [selectedMonth, currentTenant, activeTab]);

  // Use fetched entries for payroll/timesheet, fall back to context for recent updates if needed
  // Note: Context usually holds "recent" entries. For accurate payroll we MUST use the fetched range.
  const displayEntries = (activeTab === 'payroll' || activeTab === 'timesheet') ? fetchedTimeEntries : contextTimeEntries;

  const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!formData.name || !formData.pin || !formData.role) return;
      
      if (isEditMode && formData.id) {
          await updateEmployee(formData as Employee);
      } else {
          await addEmployee(formData as any);
      }
      setIsModalOpen(false);
      resetForm();
  };

  const resetForm = () => {
      setFormData({ name: '', role: 'Server', pin: '', hourlyRate: 0 });
      setIsEditMode(false);
  };

  const openEdit = (emp: Employee) => {
      setFormData(emp);
      setIsEditMode(true);
      setIsModalOpen(true);
  };

  const handleClockAction = async (pin: string) => {
      const result = await performClockAction(pin);
      setClockMessage({ type: result.success ? 'success' : 'error', text: result.message });
      setTimeout(() => setClockMessage(null), 3000);
  };

  // Payroll Calculation
  const payrollSummary = employees.map(emp => {
      const empEntries = displayEntries.filter(t => t.employeeId === emp.id);
      const totalHours = empEntries.reduce((sum, t) => sum + (t.duration || 0), 0) / 60;
      const totalPay = empEntries.reduce((sum, t) => sum + (t.earned || 0), 0);
      return { ...emp, totalHours, totalPay, shifts: empEntries.length };
  });

  const actions = (
      <div className="flex gap-2">
          <button onClick={() => setShowClockPad(true)} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-all font-bold shadow-lg">
              <Clock size={18} /> Time Clock
          </button>
      </div>
  );

  return (
    <PageLayout title="Staff Management" subtitle="Manage team, schedules, and payroll" actions={actions}>
      
      {/* Clock Message Toast */}
      {clockMessage && (
          <div className={`fixed top-6 right-6 z-[120] px-6 py-4 rounded-xl shadow-2xl font-bold flex items-center gap-3 animate-slide-left ${clockMessage.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
              {clockMessage.type === 'success' ? <CheckCircle2 size={24} /> : <XCircle size={24} />}
              {clockMessage.text}
          </div>
      )}

      <PinPad 
          isOpen={showClockPad} 
          onClose={() => setShowClockPad(false)} 
          onSuccess={handleClockAction}
          title="Staff Time Clock"
          description="Enter your PIN to Clock In / Out"
          validate={(pin) => employees.some(e => e.pin === pin)} 
      />

      <div className="mb-6 flex flex-col sm:flex-row gap-4 sm:items-center justify-between border-b border-gray-200 pb-4">
          <div className="flex gap-4">
            <button onClick={() => setActiveTab('team')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'team' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Team Directory</button>
            <button onClick={() => setActiveTab('timesheet')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'timesheet' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Timesheets</button>
            <button onClick={() => setActiveTab('payroll')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'payroll' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Payroll Estimate</button>
          </div>

          {(activeTab === 'payroll' || activeTab === 'timesheet') && (
              <div className="flex items-center gap-2">
                  <Filter size={14} className="text-gray-400" />
                  <input 
                    type="month" 
                    value={selectedMonth} 
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="p-2 bg-white border border-gray-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-gray-200"
                  />
              </div>
          )}
      </div>

      {/* TEAM TAB */}
      {activeTab === 'team' && (
          <div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {/* Add Card */}
                  <div onClick={() => { resetForm(); setIsModalOpen(true); }} className="border-2 border-dashed border-gray-200 rounded-2xl flex flex-col items-center justify-center p-8 cursor-pointer hover:border-indigo-400 hover:bg-indigo-50 transition-all group h-full min-h-[200px]">
                      <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform"><Plus size={24} /></div>
                      <h3 className="font-bold text-gray-600 group-hover:text-indigo-700">Add Team Member</h3>
                  </div>

                  {employees.map(emp => (
                      <div key={emp.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col relative group">
                          <div className="flex justify-between items-start mb-4">
                              <div className="flex items-center gap-4">
                                  <div className={`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold ${emp.isClockedIn ? 'bg-green-100 text-green-700 ring-2 ring-green-500 ring-offset-2' : 'bg-gray-100 text-gray-600'}`}>
                                      {emp.name.charAt(0)}
                                  </div>
                                  <div>
                                      <h3 className="font-bold text-gray-900 text-lg">{emp.name}</h3>
                                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">{emp.role}</span>
                                  </div>
                              </div>
                              <button onClick={() => openEdit(emp)} className="p-2 text-gray-400 hover:text-indigo-600 rounded-full hover:bg-indigo-50 transition-colors"><Edit2 size={16}/></button>
                          </div>
                          
                          <div className="mt-auto space-y-3 pt-4 border-t border-gray-50">
                              <div className="flex justify-between text-sm">
                                  <span className="text-gray-500">Hourly Rate</span>
                                  <span className="font-bold text-gray-900">₹{emp.hourlyRate}/hr</span>
                              </div>
                              <div className="flex justify-between text-sm">
                                  <span className="text-gray-500">Status</span>
                                  <span className={`font-bold px-2 py-0.5 rounded text-xs ${emp.isClockedIn ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                                      {emp.isClockedIn ? 'Working Now' : 'Off Duty'}
                                  </span>
                              </div>
                              {emp.isClockedIn && emp.lastClockIn && (
                                  <div className="text-xs text-center text-green-600 font-bold bg-green-50 py-1.5 rounded-lg">
                                      Since {new Date(emp.lastClockIn).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                                  </div>
                              )}
                          </div>
                      </div>
                  ))}
              </div>
          </div>
      )}

      {/* TIMESHEET TAB */}
      {activeTab === 'timesheet' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                          <th className="p-4 text-xs font-bold text-gray-500 uppercase">Employee</th>
                          <th className="p-4 text-xs font-bold text-gray-500 uppercase">Date</th>
                          <th className="p-4 text-xs font-bold text-gray-500 uppercase">Clock In</th>
                          <th className="p-4 text-xs font-bold text-gray-500 uppercase">Clock Out</th>
                          <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Duration</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                      {loadingEntries ? (
                          <tr><td colSpan={5} className="p-8 text-center text-gray-400">Loading records...</td></tr>
                      ) : displayEntries.map(entry => (
                          <tr key={entry.id} className="hover:bg-gray-50">
                              <td className="p-4 font-bold text-gray-900">{entry.employeeName}</td>
                              <td className="p-4 text-sm text-gray-600">{new Date(entry.clockIn).toLocaleDateString()}</td>
                              <td className="p-4 text-sm text-gray-600 font-mono">{new Date(entry.clockIn).toLocaleTimeString()}</td>
                              <td className="p-4 text-sm text-gray-600 font-mono">
                                  {entry.clockOut ? new Date(entry.clockOut).toLocaleTimeString() : <span className="text-green-600 font-bold italic">Active</span>}
                              </td>
                              <td className="p-4 text-right font-bold text-gray-800">
                                  {entry.duration ? `${(entry.duration / 60).toFixed(1)} hrs` : '-'}
                              </td>
                          </tr>
                      ))}
                      {!loadingEntries && displayEntries.length === 0 && (
                          <tr><td colSpan={5} className="p-8 text-center text-gray-400">No time entries recorded for {selectedMonth}.</td></tr>
                      )}
                  </tbody>
              </table>
          </div>
      )}

      {/* PAYROLL TAB */}
      {activeTab === 'payroll' && (
          <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {payrollSummary.map(p => (
                      <div key={p.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                          <div className="flex justify-between items-start mb-4">
                              <div>
                                  <h3 className="font-bold text-lg text-gray-900">{p.name}</h3>
                                  <span className="text-xs text-gray-500">{p.role}</span>
                              </div>
                              <div className="text-right">
                                  <div className="font-black text-2xl text-green-600">₹{p.totalPay.toFixed(0)}</div>
                                  <div className="text-xs text-gray-400 font-bold uppercase">Est. Pay</div>
                              </div>
                          </div>
                          <div className="space-y-2 border-t border-gray-100 pt-4 text-sm">
                              <div className="flex justify-between"><span>Period</span><span className="font-bold">{selectedMonth}</span></div>
                              <div className="flex justify-between"><span>Total Shifts</span><span className="font-bold">{p.shifts}</span></div>
                              <div className="flex justify-between"><span>Total Hours</span><span className="font-bold">{p.totalHours.toFixed(1)} hrs</span></div>
                              <div className="flex justify-between"><span>Rate</span><span className="font-bold">₹{p.hourlyRate}/hr</span></div>
                          </div>
                      </div>
                  ))}
                  {payrollSummary.length === 0 && (
                      <div className="col-span-3 text-center py-12 text-gray-400">
                          No employees found.
                      </div>
                  )}
              </div>
          </div>
      )}

      {/* EMPLOYEE MODAL */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95">
                  <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <h3 className="font-bold text-lg">{isEditMode ? 'Edit Employee' : 'New Employee'}</h3>
                      <button onClick={() => setIsModalOpen(false)}><XCircle size={24} className="text-gray-400 hover:text-gray-600" /></button>
                  </div>
                  <form onSubmit={handleSave} className="p-6 space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Full Name</label>
                          <input required className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g. John Doe" />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Role</label>
                              <select className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={formData.role} onChange={e => setFormData({...formData, role: e.target.value as any})}>
                                  <option value="Manager">Manager</option>
                                  <option value="Server">Server</option>
                                  <option value="Chef">Chef</option>
                                  <option value="Barista">Barista</option>
                              </select>
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Hourly Rate (₹)</label>
                              <input type="number" required className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={formData.hourlyRate} onChange={e => setFormData({...formData, hourlyRate: parseFloat(e.target.value)})} />
                          </div>
                      </div>
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Access PIN (4 Digits)</label>
                          <input type="password" maxLength={4} required className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-mono tracking-widest text-center text-xl" value={formData.pin} onChange={e => setFormData({...formData, pin: e.target.value.replace(/[^0-9]/g, '')})} placeholder="0000" />
                          <p className="text-xs text-gray-400 mt-1">Used for Clock In/Out access.</p>
                      </div>
                      
                      <div className="flex gap-3 pt-2">
                          {isEditMode && formData.id && (
                              <button type="button" onClick={() => { deleteEmployee(formData.id!); setIsModalOpen(false); }} className="px-4 py-3 bg-red-50 text-red-600 font-bold rounded-xl hover:bg-red-100 transition-colors"><Trash2 size={20} /></button>
                          )}
                          <button type="submit" className="flex-1 py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-colors">Save Employee</button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </PageLayout>
  );
};
