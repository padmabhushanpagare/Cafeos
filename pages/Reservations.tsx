
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { Calendar, Plus, Users, Clock, CheckCircle2, XCircle, Utensils, Phone, StickyNote, AlertTriangle, ChevronRight } from 'lucide-react';
import { Reservation, AppView } from '../types';
import { api } from '../services/api';

export const Reservations: React.FC = () => {
  const { currentTenant, addReservation, updateReservationStatus, selectPosTable, reservations: contextReservations, refreshData, setView } = useCafe();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  
  const [formData, setFormData] = useState<Partial<Reservation>>({
      customerName: '',
      phone: '',
      guests: 2,
      time: Date.now(),
      notes: '',
      tableId: ''
  });

  const fetchReservations = async () => {
      if (!currentTenant) return;
      setLoading(true);
      const data = await api.getReservations(currentTenant.id);
      setReservations(data);
      setLoading(false);
  };

  useEffect(() => {
      fetchReservations();
  }, [currentTenant?.id, contextReservations]); // Reload when context updates (e.g. from Tables page)

  const checkConflict = (tableId: string, time: number) => {
      if (!tableId) return;
      const windowStart = time - (2 * 60 * 60 * 1000); // -2 hours
      const windowEnd = time + (2 * 60 * 60 * 1000); // +2 hours
      
      const conflict = reservations.find(r => 
          r.tableId === tableId && 
          r.status === 'confirmed' && 
          r.time > windowStart && 
          r.time < windowEnd
      );

      if (conflict) {
          setConflictWarning(`Table ${tableId} is booked by ${conflict.customerName} at ${new Date(conflict.time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}.`);
      } else {
          setConflictWarning(null);
      }
  };

  const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!currentTenant || !formData.customerName || !formData.phone || !formData.time) return;
      
      try {
          await addReservation({
              customerName: formData.customerName,
              phone: formData.phone,
              guests: formData.guests || 2,
              time: new Date(formData.time).getTime(),
              notes: formData.notes || '',
              tableId: formData.tableId,
              status: 'confirmed',
              tenantId: currentTenant.id
          });
          setIsModalOpen(false);
          setFormData({ customerName: '', phone: '', guests: 2, time: Date.now(), notes: '', tableId: '' });
          setConflictWarning(null);
          refreshData(); // Updates global context
      } catch (e) {
          alert("Failed to create booking.");
      }
  };

  const handleSeating = (res: Reservation) => {
      if (res.tableId) {
          selectPosTable(res.tableId);
          updateReservationStatus(res.id, 'seated');
      } else {
          alert("Please assign a table first.");
      }
  };

  const sortedReservations = [...reservations].sort((a,b) => a.time - b.time);

  const actions = (
      <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 rounded-xl font-bold hover:opacity-90 transition-opacity shadow-lg">
          <Plus size={18} /> New Booking
      </button>
  );

  return (
    <PageLayout title="Reservations" subtitle="Manage bookings and guest list" actions={actions}>
      {/* List View */}
      <div className="space-y-4 max-w-5xl mx-auto pb-20">
          {loading ? (
              <div className="text-center py-20 text-gray-400 dark:text-gray-500">Loading schedule...</div>
          ) : sortedReservations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-gray-800 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700">
                  <Calendar size={48} className="text-gray-300 dark:text-gray-600 mb-4" />
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">No upcoming bookings</h3>
                  <p className="text-gray-500 dark:text-gray-400">Add a reservation to get started.</p>
              </div>
          ) : (
              sortedReservations.map(res => {
                  const isToday = new Date(res.time).toDateString() === new Date().toDateString();
                  return (
                      <div key={res.id} className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start gap-4">
                              <div className={`flex flex-col items-center justify-center w-16 h-16 rounded-xl font-bold text-lg ${isToday ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
                                  <span>{new Date(res.time).getDate()}</span>
                                  <span className="text-[10px] uppercase">{new Date(res.time).toLocaleString('default', { month: 'short' })}</span>
                              </div>
                              <div>
                                  <h3 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2">
                                      {res.customerName}
                                      {res.status === 'seated' && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Seated</span>}
                                      {res.status === 'cancelled' && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">Cancelled</span>}
                                  </h3>
                                  <div className="flex flex-wrap gap-3 text-sm text-gray-500 dark:text-gray-400 mt-1">
                                      <span className="flex items-center gap-1"><Clock size={14} /> {new Date(res.time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                                      <span className="flex items-center gap-1"><Users size={14} /> {res.guests} Guests</span>
                                      {res.tableId && <span className="flex items-center gap-1 font-bold text-gray-700 dark:text-gray-300"><Utensils size={14} /> Table {res.tableId}</span>}
                                      <span className="flex items-center gap-1"><Phone size={14} /> {res.phone}</span>
                                  </div>
                                  {res.notes && <div className="mt-2 text-xs bg-yellow-50 dark:bg-yellow-900/20 text-yellow-800 dark:text-yellow-200 px-2 py-1 rounded inline-flex items-center gap-1"><StickyNote size={12}/> {res.notes}</div>}
                              </div>
                          </div>
                          
                          {res.status === 'confirmed' && (
                              <div className="flex gap-2 w-full md:w-auto">
                                  <button onClick={() => updateReservationStatus(res.id, 'cancelled')} className="flex-1 md:flex-none px-4 py-2 border border-gray-200 dark:border-gray-600 text-red-600 dark:text-red-400 rounded-lg text-sm font-bold hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">Cancel</button>
                                  <button onClick={() => handleSeating(res)} className="flex-1 md:flex-none px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700 transition-colors flex items-center justify-center gap-2">Check In <ChevronRight size={16} /></button>
                              </div>
                          )}
                      </div>
                  )
              })
          )}
      </div>

      {/* Booking Modal */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
                  <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900">
                      <h3 className="font-bold text-lg text-gray-900 dark:text-white">New Booking</h3>
                      <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full text-gray-500"><XCircle size={24} /></button>
                  </div>
                  <form onSubmit={handleSubmit} className="p-6 space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">Guest Name</label>
                          <input required className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white" value={formData.customerName} onChange={e => setFormData({...formData, customerName: e.target.value})} placeholder="e.g. John Doe" />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">Phone</label>
                              <input required type="tel" className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="98765..." />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">Guests</label>
                              <input required type="number" min="1" className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white" value={formData.guests} onChange={e => setFormData({...formData, guests: parseInt(e.target.value)})} />
                          </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">Date & Time</label>
                              <input 
                                required 
                                type="datetime-local" 
                                className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white text-sm" 
                                onChange={e => {
                                    const time = new Date(e.target.value).getTime();
                                    setFormData({...formData, time});
                                    if(formData.tableId) checkConflict(formData.tableId, time);
                                }} 
                              />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">Table (Opt)</label>
                              <input 
                                type="text" 
                                className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white" 
                                placeholder="T1"
                                value={formData.tableId} 
                                onChange={e => {
                                    setFormData({...formData, tableId: e.target.value});
                                    if(formData.time) checkConflict(e.target.value, formData.time);
                                }} 
                              />
                          </div>
                      </div>
                      
                      {conflictWarning && (
                          <div className="p-3 bg-red-50 dark:bg-red-900/30 border border-red-100 dark:border-red-800 rounded-xl flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                              <p>{conflictWarning}</p>
                          </div>
                      )}

                      <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-1">Notes</label>
                          <textarea className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white h-20 resize-none" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} placeholder="Birthday, Allergies..." />
                      </div>

                      <button type="submit" className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-lg">Confirm Booking</button>
                  </form>
              </div>
          </div>
      )}
    </PageLayout>
  );
};
