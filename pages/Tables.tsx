
import React, { useState, useEffect, useRef } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { Calendar, Plus, Users, X, Utensils, Move, Trash2, RotateCw, Save, CheckSquare, Square, Loader2, QrCode, Map as MapIcon, List as ListIcon, Clock, Phone, StickyNote, ChevronRight, AlertTriangle, Receipt, Banknote, CreditCard } from 'lucide-react';
import { Reservation, Order, TableNode } from '../types';
import { api } from '../services/api';

export const Tables: React.FC = () => {
  const { orders, reservations, addReservation, updateReservationStatus, selectPosTable, currentTenant, showToast, refreshData } = useCafe();
  
  // View State
  const [activeView, setActiveView] = useState<'map' | 'list'>('map');
  
  // Layout State
  const [editMode, setEditMode] = useState(false);
  const [isLoadingLayout, setIsLoadingLayout] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [tables, setTables] = useState<TableNode[]>([]);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  
  // Interaction State
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Modals
  const [showResModal, setShowResModal] = useState(false);
  const [qrTable, setQrTable] = useState<TableNode | null>(null);
  const [tableDetailId, setTableDetailId] = useState<string | null>(null);
  
  // Data State
  const [activeTableOrders, setActiveTableOrders] = useState<Order[]>([]);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  // Reservation Form
  const [resForm, setResForm] = useState<Partial<Reservation>>({
      customerName: '',
      phone: '',
      guests: 2,
      time: Date.now(),
      notes: '',
      tableId: ''
  });

  // --- INITIALIZATION ---
  useEffect(() => {
      if (!currentTenant) return;
      setIsLoadingLayout(true);
      api.getLayout(currentTenant.id)
         .then(data => {
             setTables(data);
         })
         .finally(() => setIsLoadingLayout(false));
  }, [currentTenant]);

  // --- DATA COMPUTED ---
  // Fix: Explicitly use window.Map if needed, but renaming import to MapIcon resolves the shadowing of global Map
  const activeOrdersMap = new Map<string, Order[]>();
  orders.forEach(o => {
      if (o.status !== 'completed' && o.status !== 'cancelled' && o.status !== 'refunded' && o.orderType === 'dine-in' && o.tableId) {
          const existing = activeOrdersMap.get(o.tableId) || [];
          activeOrdersMap.set(o.tableId, [...existing, o]);
      }
  });

  const sortedReservations = [...reservations]
    .filter(r => r.status !== 'cancelled' && r.time > Date.now() - 24 * 60 * 60 * 1000) // Show last 24h + future
    .sort((a,b) => a.time - b.time);

  const selectedTotal = activeTableOrders
        .filter(o => selectedOrderIds.includes(o.id))
        .reduce((sum, o) => sum + o.total, 0);

  // --- LAYOUT ACTIONS ---
  const saveLayout = async () => {
      if (!currentTenant) return;
      setIsSaving(true);
      try {
          await api.saveLayout(currentTenant.id, tables);
          setEditMode(false);
          setSelectedTableId(null);
          showToast("Floor plan saved successfully.", "success");
      } catch (e) {
          showToast("Failed to save layout.", "error");
      } finally {
          setIsSaving(false);
      }
  };

  const handleAddTable = (type: 'square' | 'round' | 'rect') => {
      const nextNum = tables.length + 1;
      const newTable: TableNode = {
          id: `t${Date.now()}`,
          label: `T${nextNum}`,
          x: 100,
          y: 100,
          type,
          seats: type === 'rect' ? 6 : (type === 'round' ? 4 : 2),
          rotation: 0
      };
      setTables([...tables, newTable]);
  };

  const handleRemoveTable = () => {
      if (selectedTableId) {
          setTables(tables.filter(t => t.id !== selectedTableId));
          setSelectedTableId(null);
      }
  };

  const handleRotateTable = () => {
      if (selectedTableId) {
          setTables(tables.map(t => t.id === selectedTableId ? { ...t, rotation: (t.rotation + 45) % 360 } : t));
      }
  };

  // --- DRAG LOGIC ---
  const handleMouseDown = (e: React.MouseEvent, id: string) => {
      if (!editMode) return;
      e.stopPropagation();
      const table = tables.find(t => t.id === id);
      if (!table) return;
      
      setSelectedTableId(id);
      setIsDragging(true);
      
      if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const mouseX = e.clientX - rect.left;
          const mouseY = e.clientY - rect.top;
          dragOffset.current = { x: mouseX - table.x, y: mouseY - table.y };
      }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
      if (!isDragging || !editMode || !selectedTableId || !containerRef.current) return;
      
      const rect = containerRef.current.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      
      const newX = Math.max(0, Math.min(rect.width - 50, mouseX - dragOffset.current.x));
      const newY = Math.max(0, Math.min(rect.height - 50, mouseY - dragOffset.current.y));

      setTables(prev => prev.map(t => t.id === selectedTableId ? { ...t, x: newX, y: newY } : t));
  };

  const handleMouseUp = () => {
      setIsDragging(false);
  };

  // --- INTERACTION LOGIC ---
  const handleTableClick = (table: TableNode) => {
      if (editMode) return;
      
      const orders = activeOrdersMap.get(table.label);
      
      if (orders && orders.length > 0) {
          setActiveTableOrders(orders);
          setTableDetailId(table.label);
          setSelectedOrderIds(orders.map(o => o.id)); // Default select all
      } else {
          selectPosTable(table.label);
      }
  };

  const handleSettle = async (method: 'cash' | 'upi' | 'card') => {
      if (!tableDetailId || !currentTenant) return;
      try {
          await api.settleTableOrders(currentTenant.id, tableDetailId, method, selectedOrderIds);
          setTableDetailId(null);
          if (refreshData) await refreshData();
      } catch (e) {
          showToast("Failed to settle table.", "error");
      }
  };

  const toggleSelection = (id: string) => {
      if (selectedOrderIds.includes(id)) {
          setSelectedOrderIds(prev => prev.filter(oid => oid !== id));
      } else {
          setSelectedOrderIds(prev => [...prev, id]);
      }
  };

  // --- RESERVATION LOGIC ---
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

  const handleAddReservation = async (e: React.FormEvent) => {
      e.preventDefault();
      if(resForm.customerName && resForm.phone && resForm.guests && resForm.time && currentTenant) {
          try {
              await addReservation({
                  tenantId: currentTenant.id,
                  customerName: resForm.customerName,
                  phone: resForm.phone,
                  guests: resForm.guests,
                  time: new Date(resForm.time!).getTime(),
                  notes: resForm.notes,
                  tableId: resForm.tableId,
                  status: 'confirmed'
              });
              setShowResModal(false);
              setResForm({ customerName: '', phone: '', guests: 2, time: Date.now(), notes: '', tableId: '' });
              setConflictWarning(null);
              if (refreshData) await refreshData();
              showToast("Reservation added", "success");
          } catch (e) {
              showToast("Failed to add reservation", "error");
          }
      }
  };

  const handleSeating = (res: Reservation) => {
      if (res.tableId) {
          selectPosTable(res.tableId);
          updateReservationStatus(res.id, 'seated');
      } else {
          showToast("Please assign a table first.", "error");
      }
  };

  const handlePrintQR = () => {
      const printContent = document.getElementById('qr-print-area');
      if(printContent) {
          const win = window.open('', '', 'width=400,height=600');
          win?.document.write(`<html><head><title>QR Code</title><style>body{font-family:sans-serif;text-align:center;padding:20px;}</style></head><body>${printContent.innerHTML}<script>window.print();</script></body></html>`);
          win?.document.close();
      }
  };

  // --- RENDER HELPERS ---
  const renderChairs = (table: TableNode, status: 'free' | 'occupied' | 'reserved') => {
      const chairs = [];
      let chairColor = 'bg-white border-gray-300';
      if (status === 'occupied') chairColor = 'bg-red-50 border-red-300';
      if (status === 'reserved') chairColor = 'bg-blue-50 border-blue-300';
      const chairStyle = `absolute w-8 h-8 rounded-full border shadow-sm transition-colors ${chairColor}`;
      
      const render = (count: number, positions: any[]) => {
          for (let i = 0; i < Math.min(count, positions.length); i++) {
              chairs.push(<div key={i} className={chairStyle} style={positions[i]}></div>);
          }
      };

      if (table.type === 'square') {
          render(table.seats, [{left:24, top:-20}, {left:24, bottom:-20}, {top:24, left:-20}, {top:24, right:-20}]);
      } else if (table.type === 'rect') {
          render(table.seats, [{left:20, top:-20}, {left:60, top:-20}, {left:20, bottom:-20}, {left:60, bottom:-20}, {top:24, left:-20}, {top:24, right:-20}]);
      } else if (table.type === 'round') {
          const radius = 50;
          for (let i = 0; i < table.seats; i++) {
              const angle = (i * 2 * Math.PI) / table.seats;
              const top = 40 + radius * Math.sin(angle) - 16;
              const left = 40 + radius * Math.cos(angle) - 16;
              chairs.push(<div key={i} className={chairStyle} style={{ top, left }}></div>);
          }
      }
      return chairs;
  };

  const actions = (
      <div className="flex gap-4 items-center">
          {/* View Toggle */}
          <div className="flex bg-gray-200 p-1 rounded-xl">
              <button onClick={() => setActiveView('map')} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeView === 'map' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
                  <MapIcon size={16} /> <span className="hidden md:inline">Floor Plan</span>
              </button>
              <button onClick={() => setActiveView('list')} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeView === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
                  <ListIcon size={16} /> <span className="hidden md:inline">Reservations</span>
              </button>
          </div>

          <div className="h-8 w-[1px] bg-gray-300"></div>

          {activeView === 'map' && (
              editMode ? (
                  <div className="flex gap-2 animate-fade-in">
                      <button onClick={handleRemoveTable} disabled={!selectedTableId} className="p-2 bg-red-100 text-red-600 rounded-lg disabled:opacity-50"><Trash2 size={20}/></button>
                      <button onClick={handleRotateTable} disabled={!selectedTableId} className="p-2 bg-blue-100 text-blue-600 rounded-lg disabled:opacity-50"><RotateCw size={20}/></button>
                      <div className="hidden md:flex gap-2">
                          <button onClick={() => handleAddTable('square')} className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-bold hover:bg-gray-50">+ Square</button>
                          <button onClick={() => handleAddTable('round')} className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-bold hover:bg-gray-50">+ Round</button>
                          <button onClick={() => handleAddTable('rect')} className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-bold hover:bg-gray-50">+ Rect</button>
                      </div>
                      <button onClick={saveLayout} disabled={isSaving} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-bold shadow hover:bg-green-700 flex items-center gap-2">
                          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16}/>} <span className="hidden md:inline">Save</span>
                      </button>
                  </div>
              ) : (
                  <button onClick={() => setEditMode(true)} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-50 flex items-center gap-2"><Move size={16}/> <span className="hidden md:inline">Edit Layout</span></button>
              )
          )}

          <button onClick={() => setShowResModal(true)} className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-bold shadow hover:bg-black transition-colors">
              <Plus size={16} /> <span className="hidden md:inline">Booking</span>
          </button>
      </div>
  );

  return (
    <PageLayout title="Tables" subtitle="Manage layout and reservations" actions={actions} noPadding>
      <div className="flex h-full flex-col relative bg-gray-50/50">
          
          {/* MAP VIEW */}
          {activeView === 'map' && (
              <div className="flex-1 overflow-hidden relative select-none p-8">
                  {isLoadingLayout ? (
                      <div className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-gray-400" size={32} /></div>
                  ) : (
                      <div 
                        ref={containerRef}
                        className={`w-full h-full bg-white rounded-3xl shadow-sm border border-gray-200 relative overflow-hidden animate-fade-in ${editMode ? 'cursor-crosshair' : ''}`}
                        style={{ backgroundImage: 'radial-gradient(#e5e7eb 1px, transparent 1px)', backgroundSize: '20px 20px' }}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        onMouseLeave={handleMouseUp}
                        onClick={() => { if(editMode) setSelectedTableId(null); }}
                      >
                          {tables.map(table => {
                              const tableOrders = activeOrdersMap.get(table.label);
                              const isOccupied = tableOrders && tableOrders.length > 0;
                              const isSelected = selectedTableId === table.id;
                              const tableTotal = isOccupied ? tableOrders.reduce((sum, o) => sum + o.total, 0) : 0;
                              const startTime = isOccupied ? Math.min(...tableOrders.map(o => o.timestamp)) : 0;

                              let width = 80; let height = 80; let borderRadius = '12px';
                              if (table.type === 'rect') { width = 120; height = 80; }
                              if (table.type === 'round') { borderRadius = '50%'; }

                              return (
                                  <div
                                    key={table.id}
                                    onMouseDown={(e) => handleMouseDown(e, table.id)}
                                    onClick={(e) => { e.stopPropagation(); handleTableClick(table); }}
                                    style={{
                                        position: 'absolute',
                                        left: table.x,
                                        top: table.y,
                                        width: width,
                                        height: height,
                                        borderRadius: borderRadius,
                                        transform: `rotate(${table.rotation}deg)`,
                                        transition: isDragging ? 'none' : 'transform 0.2s',
                                        cursor: editMode ? (isDragging ? 'grabbing' : 'grab') : 'pointer',
                                        zIndex: isSelected ? 10 : 1
                                    }}
                                    className={`flex flex-col items-center justify-center border shadow-md group ${isOccupied ? 'bg-red-50 border-red-500 text-red-800' : 'bg-white border-gray-300 text-gray-700'} ${isSelected && editMode ? 'ring-2 ring-blue-500' : ''}`}
                                  >
                                      <div className="absolute inset-0 pointer-events-none opacity-50">{renderChairs(table, isOccupied ? 'occupied' : 'free')}</div>
                                      <span className="font-black text-lg z-10">{table.label}</span>
                                      {!editMode && isOccupied && (
                                          <div className="text-[10px] font-bold bg-white/80 px-1.5 rounded mt-1 z-10 flex flex-col items-center border border-black/5 shadow-sm">
                                              <span>₹{Math.round(tableTotal)}</span>
                                              <span className="text-[8px] opacity-75">{Math.floor((Date.now() - startTime)/60000)}m</span>
                                          </div>
                                      )}
                                      
                                      {/* QR Code Button */}
                                      {!editMode && (
                                          <button 
                                            onClick={(e) => { e.stopPropagation(); setQrTable(table); }} 
                                            className="absolute -top-3 -right-3 p-1.5 bg-gray-900 text-white rounded-full shadow-lg hover:scale-110 transition-transform z-20 opacity-0 group-hover:opacity-100"
                                            title="Print QR"
                                          >
                                              <QrCode size={12} />
                                          </button>
                                      )}
                                  </div>
                              );
                          })}
                      </div>
                  )}
              </div>
          )}

          {/* LIST VIEW (RESERVATIONS) */}
          {activeView === 'list' && (
              <div className="flex-1 overflow-y-auto p-8 animate-fade-in">
                  <div className="max-w-5xl mx-auto space-y-4">
                      {sortedReservations.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
                              <Calendar size={48} className="text-gray-300 mb-4" />
                              <h3 className="text-xl font-bold text-gray-900">No upcoming bookings</h3>
                              <p className="text-gray-500">Add a reservation to get started.</p>
                          </div>
                      ) : (
                          sortedReservations.map(res => {
                              const isToday = new Date(res.time).toDateString() === new Date().toDateString();
                              return (
                                  <div key={res.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:shadow-md transition-shadow">
                                      <div className="flex items-start gap-4">
                                          <div className={`flex flex-col items-center justify-center w-16 h-16 rounded-xl font-bold text-lg ${isToday ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600'}`}>
                                              <span>{new Date(res.time).getDate()}</span>
                                              <span className="text-[10px] uppercase">{new Date(res.time).toLocaleString('default', { month: 'short' })}</span>
                                          </div>
                                          <div>
                                              <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                                                  {res.customerName}
                                                  {res.status === 'seated' && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Seated</span>}
                                              </h3>
                                              <div className="flex flex-wrap gap-3 text-sm text-gray-500 mt-1">
                                                  <span className="flex items-center gap-1"><Clock size={14} /> {new Date(res.time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                                                  <span className="flex items-center gap-1"><Users size={14} /> {res.guests} Guests</span>
                                                  {res.tableId && <span className="flex items-center gap-1 font-bold text-gray-700"><Utensils size={14} /> Table {res.tableId}</span>}
                                                  <span className="flex items-center gap-1"><Phone size={14} /> {res.phone}</span>
                                              </div>
                                              {res.notes && <div className="mt-2 text-xs bg-yellow-50 text-yellow-800 px-2 py-1 rounded inline-flex items-center gap-1"><StickyNote size={12}/> {res.notes}</div>}
                                          </div>
                                      </div>
                                      
                                      {res.status === 'confirmed' && (
                                          <div className="flex gap-2 w-full md:w-auto">
                                              <button onClick={() => updateReservationStatus(res.id, 'cancelled')} className="flex-1 md:flex-none px-4 py-2 border border-gray-200 text-red-600 rounded-lg text-sm font-bold hover:bg-red-50 transition-colors">Cancel</button>
                                              <button onClick={() => handleSeating(res)} className="flex-1 md:flex-none px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700 transition-colors flex items-center justify-center gap-2">Check In <ChevronRight size={16} /></button>
                                          </div>
                                      )}
                                  </div>
                              )
                          })
                      )}
                  </div>
              </div>
          )}

          {/* SHARED: QR CODE MODAL */}
          {qrTable && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
                  <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                      <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                          <h3 className="text-xl font-bold text-gray-900">QR for {qrTable.label}</h3>
                          <button onClick={() => setQrTable(null)} className="p-2 hover:bg-gray-100 rounded-full"><X size={20} /></button>
                      </div>
                      <div className="p-8 flex flex-col items-center justify-center bg-gray-50" id="qr-print-area">
                          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 mb-4">
                              <img 
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`${window.location.origin}/menu/${currentTenant?.id}/${qrTable.label}`)}`}
                                alt={`QR for ${qrTable.label}`}
                                className="w-full h-full object-contain"
                              />
                          </div>
                          <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight mb-1">Scan to Order</h2>
                          <p className="text-sm font-medium text-gray-500">Table {qrTable.label}</p>
                          <p className="text-[10px] text-gray-400 mt-4">{currentTenant?.name}</p>
                      </div>
                      <div className="p-6 border-t border-gray-100 bg-white">
                          <button onClick={handlePrintQR} className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 hover:bg-black transition-colors">
                              <Receipt size={18} /> Print QR Card
                          </button>
                      </div>
                  </div>
              </div>
          )}

          {/* SHARED: ORDER DETAIL MODAL */}
          {tableDetailId && activeTableOrders.length > 0 && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
                  <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh]">
                      <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-2xl">
                          <div>
                              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Utensils size={20} /> Table {tableDetailId}</h3>
                              <p className="text-xs text-gray-500 font-bold uppercase mt-1">
                                  Select orders to pay • {selectedOrderIds.length}/{activeTableOrders.length} Selected
                              </p>
                          </div>
                          <button onClick={() => setTableDetailId(null)} className="p-2 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                      </div>
                      <div className="flex-1 overflow-y-auto p-6 space-y-6">
                          {activeTableOrders.map((order) => (
                              <div key={order.id} onClick={() => toggleSelection(order.id)} className={`border rounded-xl p-3 cursor-pointer transition-all ${selectedOrderIds.includes(order.id) ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:border-gray-300'}`}>
                                  <div className="flex justify-between mb-2">
                                      <div className="flex items-center gap-2">
                                          {selectedOrderIds.includes(order.id) ? <CheckSquare size={18} className="text-indigo-600" /> : <Square size={18} className="text-gray-400" />}
                                          <span className="text-xs font-bold bg-white px-2 py-0.5 rounded text-gray-600 border border-gray-100">Order #{order.id.slice(0,4)}</span>
                                          {order.orderSource === 'qr' && <span className="text-[10px] font-black bg-blue-100 text-blue-700 px-1.5 rounded uppercase">QR</span>}
                                      </div>
                                      <span className="text-xs text-gray-400">{new Date(order.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                                  </div>
                                  <div className="space-y-1 pl-6">
                                      {order.items.map((item, idx) => (
                                          <div key={idx} className="flex justify-between text-sm">
                                              <div className="flex-1"><span className="font-bold mr-2">{item.quantity}x</span> {item.name}</div>
                                              <span className="text-gray-900 font-medium">₹{(item.price + (item.modifiers?.reduce((s,m)=>s+m.price,0)||0)) * item.quantity}</span>
                                          </div>
                                      ))}
                                  </div>
                              </div>
                          ))}
                      </div>
                      <div className="p-6 border-t border-gray-100 bg-gray-50 rounded-b-2xl">
                          <div className="flex justify-between items-center mb-6">
                              <span className="text-gray-500 font-bold uppercase text-sm">Selected Total</span>
                              <span className="text-3xl font-black text-gray-900">₹{Math.round(selectedTotal * 1.05)}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                              <button onClick={() => handleSettle('cash')} disabled={selectedOrderIds.length === 0} className="py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 flex items-center justify-center gap-2 text-sm disabled:opacity-50"><Banknote size={16} /> Cash</button>
                              <button onClick={() => handleSettle('upi')} disabled={selectedOrderIds.length === 0} className="py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 flex items-center justify-center gap-2 text-sm disabled:opacity-50"><CreditCard size={16} /> UPI</button>
                              <button onClick={() => handleSettle('card')} disabled={selectedOrderIds.length === 0} className="py-3 bg-purple-600 text-white font-bold rounded-xl hover:bg-purple-700 flex items-center justify-center gap-2 text-sm disabled:opacity-50"><CreditCard size={16} /> Card</button>
                          </div>
                      </div>
                  </div>
              </div>
          )}

          {/* SHARED: NEW BOOKING MODAL */}
          {showResModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
                  <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
                      <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                          <h3 className="font-bold text-lg text-gray-900">New Booking</h3>
                          <button onClick={() => setShowResModal(false)} className="p-2 hover:bg-gray-200 rounded-full text-gray-500"><X size={24} /></button>
                      </div>
                      <form onSubmit={handleAddReservation} className="p-6 space-y-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Guest Name</label>
                              <input required className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={resForm.customerName} onChange={e => setResForm({...resForm, customerName: e.target.value})} placeholder="e.g. John Doe" />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Phone</label>
                                  <input required type="tel" className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={resForm.phone} onChange={e => setResForm({...resForm, phone: e.target.value})} placeholder="98765..." />
                              </div>
                              <div>
                                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Guests</label>
                                  <input required type="number" min="1" className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={resForm.guests} onChange={e => setResForm({...resForm, guests: parseInt(e.target.value)})} />
                              </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Date & Time</label>
                                  <input 
                                    required 
                                    type="datetime-local" 
                                    className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm" 
                                    onChange={e => {
                                        const time = new Date(e.target.value).getTime();
                                        setResForm({...resForm, time});
                                        if(resForm.tableId) checkConflict(resForm.tableId, time);
                                    }} 
                                  />
                              </div>
                              <div>
                                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Table (Opt)</label>
                                  <input 
                                    type="text" 
                                    className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" 
                                    placeholder="T1"
                                    value={resForm.tableId} 
                                    onChange={e => {
                                        setResForm({...resForm, tableId: e.target.value});
                                        if(resForm.time) checkConflict(e.target.value, resForm.time);
                                    }} 
                                  />
                              </div>
                          </div>
                          
                          {conflictWarning && (
                              <div className="p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2 text-xs text-red-700">
                                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                                  <p>{conflictWarning}</p>
                              </div>
                          )}

                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Notes</label>
                              <textarea className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 h-20 resize-none" value={resForm.notes} onChange={e => setResForm({...resForm, notes: e.target.value})} placeholder="Birthday, Allergies..." />
                          </div>

                          <button type="submit" className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-lg">Confirm Booking</button>
                      </form>
                  </div>
              </div>
          )}
      </div>
    </PageLayout>
  );
};
