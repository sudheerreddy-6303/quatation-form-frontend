import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { DEFAULT_ROOMS, calcArea, calcTotal, calcRoomTotal } from '../utils/roomData';
import './QuotationForm.css';

const API = 'https://quatation-form.onrender.com/api';

const ROOM_ICONS = {
  mbr: '🛏', cbr: '🛏', hall: '🛋', dining: '🍽', kitchen: '🍳', accessories: '🔧'
};

const ROOM_COLORS = ['#8B5CF6','#3B82F6','#10B981','#F59E0B','#EF4444','#C9A84C','#EC4899','#06B6D4','#84CC16','#F97316'];

const newTableRow = () => ({ name: '', width: 0, height: 0, nos: 1, type: 'FIXED', unitCost: 0, remarks: '' });

const INITIAL_SECTIONS = {
  ceiling: {
    label: 'Ceiling Work', badge: '🏛️ Ceiling', badgeClass: 'ceiling-badge', sectionNum: '04',
    items: [
      { name: 'Plain Area (sft)', width: 0, height: 0, nos: 700, type: 'FIXED', unitCost: 80, remarks: '' },
      { name: 'Strip Light Cutting (ft)', width: 0, height: 0, nos: 150, type: 'FIXED', unitCost: 30, remarks: '' },
      { name: 'Electrical Labour', width: 0, height: 0, nos: 1, type: 'FIXED', unitCost: 20000, remarks: '' },
    ]
  },
  electrical: {
    label: 'Electrical Accessories', badge: '⚡ Electrical', badgeClass: 'electrical-badge', sectionNum: '05',
    items: [{ name: 'Switch Board', width: 0, height: 0, nos: 1, type: 'FIXED', unitCost: 0, remarks: '' }]
  },
  wooden: {
    label: 'Wooden Accessories', badge: '🪵 Wooden', badgeClass: 'wooden-badge', sectionNum: '06',
    items: [{ name: 'Wooden Panel', width: 0, height: 0, nos: 1, type: 'FIXED', unitCost: 0, remarks: '' }]
  },
  marble: {
    label: 'Marble & Plumbing', badge: '🪨 Marble', badgeClass: 'marble-badge', sectionNum: '07',
    items: [{ name: 'Marble Flooring', width: 0, height: 0, nos: 1, type: 'FIXED', unitCost: 0, remarks: '' }]
  },
  general: {
    label: 'General', badge: '📦 General', badgeClass: 'general-badge', sectionNum: '08',
    items: [{ name: 'Miscellaneous', width: 0, height: 0, nos: 1, type: 'FIXED', unitCost: 0, remarks: '' }]
  }
};

// Convert File to base64
const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result); // includes data:...;base64, prefix
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

function RoomItemTableWithRemove({ items, onUpdate, onRemove }) {
  return (
    <div className="item-table-wrap">
      <table className="item-table">
        <thead>
          <tr>
            <th>Particulars</th><th>W (in)</th><th>H (in)</th><th>Nos</th>
            <th>Area sft</th><th>Type</th><th>Rate (₹)</th><th>Total (₹)</th><th>Remarks</th><th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr key={idx} className="item-row">
              <td><input className="cell-input" value={item.name} onChange={e => onUpdate(idx, 'name', e.target.value)} /></td>
              <td>{item.type !== 'FIXED' && <input type="text" inputMode="numeric" className="cell-input num" value={item.width} onChange={e => onUpdate(idx, 'width', +e.target.value)} />}</td>
              <td>{item.type !== 'FIXED' && <input type="text" inputMode="numeric" className="cell-input num" value={item.height} onChange={e => onUpdate(idx, 'height', +e.target.value)} />}</td>
              <td><input type="text" inputMode="numeric" className="cell-input num" value={item.nos} onChange={e => onUpdate(idx, 'nos', +e.target.value)} /></td>
              <td className="calc-cell">{calcArea(item) || '—'}</td>
              <td>
                <select className="cell-select" value={item.type} onChange={e => onUpdate(idx, 'type', e.target.value)}>
                  {['BOX','FRAME','PANELLING','GLASS','FIXED'].map(t => <option key={t}>{t}</option>)}
                </select>
              </td>
              <td><input type="text" inputMode="numeric" className="cell-input num" value={item.unitCost} onChange={e => onUpdate(idx, 'unitCost', +e.target.value)} /></td>
              <td className="total-cell">₹{calcTotal(item).toLocaleString('en-IN')}</td>
              <td><input className="cell-input" value={item.remarks} onChange={e => onUpdate(idx, 'remarks', e.target.value)} /></td>
              <td><button type="button" className="btn-remove" onClick={() => onRemove(idx)}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionTable({ items, onUpdate, onRemove }) {
  return (
    <div className="item-table-wrap">
      <table className="item-table">
        <thead>
          <tr>
            <th>Particulars</th><th>W (in)</th><th>H (in)</th><th>Nos</th>
            <th>Area sft</th><th>Type</th><th>Rate (₹)</th><th>Total (₹)</th><th>Remarks</th><th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr key={idx} className="item-row">
              <td><input className="cell-input" value={item.name} onChange={e => onUpdate(idx, 'name', e.target.value)} /></td>
              <td>{item.type !== 'FIXED' && <input type="text" inputMode="numeric" className="cell-input num" value={item.width} onChange={e => onUpdate(idx, 'width', +e.target.value)} />}</td>
              <td>{item.type !== 'FIXED' && <input type="text" inputMode="numeric" className="cell-input num" value={item.height} onChange={e => onUpdate(idx, 'height', +e.target.value)} />}</td>
              <td><input type="text" inputMode="numeric" className="cell-input num" value={item.nos} onChange={e => onUpdate(idx, 'nos', +e.target.value)} /></td>
              <td className="calc-cell">{calcArea(item) || '—'}</td>
              <td>
                <select className="cell-select" value={item.type} onChange={e => onUpdate(idx, 'type', e.target.value)}>
                  {['BOX','FRAME','PANELLING','GLASS','FIXED'].map(t => <option key={t}>{t}</option>)}
                </select>
              </td>
              <td><input type="text" inputMode="numeric" className="cell-input num" value={item.unitCost} onChange={e => onUpdate(idx, 'unitCost', +e.target.value)} /></td>
              <td className="total-cell">₹{calcTotal(item).toLocaleString('en-IN')}</td>
              <td><input className="cell-input" value={item.remarks} onChange={e => onUpdate(idx, 'remarks', e.target.value)} /></td>
              <td><button type="button" className="btn-remove" onClick={() => onRemove(idx)}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function QuotationForm() {
  const navigate = useNavigate();
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [location, setLocation] = useState('');
  const [smName, setSmName] = useState('');
  const [smPhone, setSmPhone] = useState('');
  const [smDesignation, setSmDesignation] = useState('');
  const [activeRoom, setActiveRoom] = useState('mbr');
  const [rooms, setRooms] = useState(() => {
    const r = {};
    Object.entries(DEFAULT_ROOMS).forEach(([k, v]) => {
      r[k] = {
        ...v,
        items: v.items.map(i => ({ ...i, width: 0, height: 0, nos: 0, unitCost: 0, remarks: '' })),
        pdfFile: null,
        pdfName: '',
      };
    });
    return r;
  });
  const [sections, setSections] = useState(() => {
    const s = {};
    Object.entries(INITIAL_SECTIONS).forEach(([k, v]) => {
      s[k] = { ...v, items: v.items.map(i => ({ ...i, nos: 0, unitCost: 0 })) };
    });
    return s;
  });
  const [gstPercent, setGstPercent] = useState(18);
  const [loading, setLoading] = useState(false);
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const fileInputRefs = useRef({});

  const updateItem = (roomKey, idx, field, val) => {
    setRooms(prev => ({ ...prev, [roomKey]: { ...prev[roomKey], items: prev[roomKey].items.map((it, i) => i === idx ? { ...it, [field]: val } : it) } }));
  };
  const addItem = (roomKey) => {
    setRooms(prev => ({ ...prev, [roomKey]: { ...prev[roomKey], items: [...prev[roomKey].items, { name: 'New Item', width: 0, height: 0, nos: 1, type: 'BOX', unitCost: 1300, remarks: '' }] } }));
  };
  const removeItem = (roomKey, idx) => {
    setRooms(prev => ({ ...prev, [roomKey]: { ...prev[roomKey], items: prev[roomKey].items.filter((_, i) => i !== idx) } }));
  };
  const updateRoomLabel = (roomKey, newLabel) => {
    setRooms(prev => ({ ...prev, [roomKey]: { ...prev[roomKey], label: newLabel } }));
  };

  const updateSectionItem = (secKey, idx, field, val) => {
    setSections(prev => ({ ...prev, [secKey]: { ...prev[secKey], items: prev[secKey].items.map((it, i) => i === idx ? { ...it, [field]: val } : it) } }));
  };
  const addSectionItem = (secKey) => {
    setSections(prev => ({ ...prev, [secKey]: { ...prev[secKey], items: [...prev[secKey].items, newTableRow()] } }));
  };
  const removeSectionItem = (secKey, idx) => {
    setSections(prev => ({ ...prev, [secKey]: { ...prev[secKey], items: prev[secKey].items.filter((_, i) => i !== idx) } }));
  };

  const addNewRoom = () => {
    if (!newRoomName.trim()) { toast.error('Enter a room name'); return; }
    const key = `custom_${Date.now()}`;
    const colorIdx = Object.keys(rooms).length % ROOM_COLORS.length;
    setRooms(prev => ({
      ...prev,
      [key]: {
        label: newRoomName.trim(), color: ROOM_COLORS[colorIdx], isCustom: true,
        pdfFile: null, pdfName: '',
        items: [
          { name: 'New Item', width: 0, height: 0, nos: 0, type: 'BOX', unitCost: 0, remarks: '' },
        ]
      }
    }));
    setActiveRoom(key);
    setNewRoomName('');
    setShowAddRoom(false);
  };

  const deleteRoom = (roomKey) => {
    const keys = Object.keys(rooms).filter(k => k !== roomKey);
    setRooms(prev => { const updated = { ...prev }; delete updated[roomKey]; return updated; });
    setActiveRoom(keys[0] || 'mbr');
  };

  const handlePdfUpload = (roomKey, file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') { toast.error('Only PDF files are allowed'); return; }
    setRooms(prev => ({ ...prev, [roomKey]: { ...prev[roomKey], pdfFile: file, pdfName: file.name } }));
    toast.success(`PDF attached to ${rooms[roomKey].label}`);
  };

  const totalInterior = Object.values(rooms).reduce((s, r) => s + calcRoomTotal(r.items), 0);
  const sectionTotals = {};
  Object.entries(sections).forEach(([k, sec]) => { sectionTotals[k] = sec.items.reduce((s, it) => s + calcTotal(it), 0); });
  const totalAllSections = Object.values(sectionTotals).reduce((s, v) => s + v, 0);
  const subtotal = totalInterior + totalAllSections;
  const gstAmount = Math.round(subtotal * gstPercent / 100);
  const grandTotal = subtotal + gstAmount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!clientName || !clientPhone) { toast.error('Please fill client name and phone number'); return; }
    setLoading(true);
    try {
      // Convert PDF files to base64 for storage
      const roomsToSave = {};
      for (const [k, v] of Object.entries(rooms)) {
        const { pdfFile, ...rest } = v;
        if (pdfFile) {
          rest.pdfBase64 = await fileToBase64(pdfFile);
        }
        roomsToSave[k] = rest;
      }

      const payload = {
        customer_name: clientName, customer_phone: clientPhone,
        location, mobile: clientPhone,
        site_manager_name: smName, site_manager_phone: smPhone, site_manager_designation: smDesignation,
        rooms: roomsToSave, accessories: roomsToSave.accessories,
        ceiling_data: sections, gst_percent: gstPercent, gst_amount: gstAmount,
        total_interior: totalInterior, total_ceiling: totalAllSections, grand_total: grandTotal
      };
      const res = await axios.post(`${API}/quotations`, payload);
      toast.success(`Quotation #${res.data.quotation_id||res.data.id} saved successfully!`);
      setClientName(''); setClientPhone(''); setSmName(''); setSmPhone(''); setSmDesignation(''); setLocation('');
      setRooms(() => { const r = {}; Object.entries(DEFAULT_ROOMS).forEach(([k, v]) => { r[k] = { ...v, items: v.items.map(i => ({ ...i, width:0, height:0, nos:0, unitCost:0, remarks:'' })), pdfFile: null, pdfName: '' }; }); return r; });
      setSections(() => { const s = {}; Object.entries(INITIAL_SECTIONS).forEach(([k, v]) => { s[k] = { ...v, items: v.items.map(i => ({ ...i })) }; }); return s; });
      setGstPercent(18);
      navigate('/quotations');
    } catch { toast.error('Failed to save. Is the backend running?'); }
    setLoading(false);
  };

  const activeRoomData = rooms[activeRoom];
  const isAccessory = activeRoom === 'accessories';

  return (
    <div className="form-page fade-up">
      <div className="page-header">
        <div style={{display:'flex',alignItems:'flex-start',gap:'16px'}}>
          <button
            type="button"
            onClick={() => navigate('/quotations')}
            style={{
              display:'flex',alignItems:'center',gap:'6px',padding:'9px 16px',
              background:'transparent',border:'1.5px solid #E5E5E5',borderRadius:'9px',
              fontFamily:"'DM Sans',sans-serif",fontSize:'13px',fontWeight:'600',
              color:'#555',cursor:'pointer',transition:'all 0.2s',marginTop:'4px',flexShrink:0,
            }}
            onMouseEnter={e=>{e.currentTarget.style.borderColor='#E8471C';e.currentTarget.style.color='#E8471C';}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor='#E5E5E5';e.currentTarget.style.color='#555';}}
          >
            <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M8.5 2L3.5 6.5L8.5 11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
            Back
          </button>
          <div>
            <h1 className="page-title">New Quotation</h1>
            <p className="page-subtitle">Create a detailed interior work estimation</p>
          </div>
        </div>
        <div className="grand-total-badge">
          <span className="gt-label">Grand Total</span>
          <span className="gt-amount">₹{grandTotal.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {/* Customer name display above form */}
      {clientName && (
        <div style={{
          marginBottom: '24px',
          padding: '16px 24px',
          background: 'linear-gradient(135deg, #1A1A1A 0%, #2d1200 100%)',
          borderRadius: '14px',
          borderLeft: '4px solid #E8471C',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          boxShadow: '0 4px 20px rgba(232,71,28,0.15)',
        }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '12px',
            background: '#E8471C', display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: '22px', fontWeight: '800',
            color: '#fff', fontFamily: "'Playfair Display', serif", flexShrink: 0,
          }}>
            {clientName.charAt(0).toUpperCase()}
          </div>
          <div>
            <div style={{fontSize:'11px', color:'#aaa', letterSpacing:'1.5px', textTransform:'uppercase', fontFamily:"'DM Sans',sans-serif", marginBottom:'3px'}}>Quotation For</div>
            <div style={{fontSize:'26px', fontWeight:'800', color:'#fff', fontFamily:"'Playfair Display', serif", lineHeight:'1.1', letterSpacing:'-0.3px'}}>
              {clientName}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit}>

        {/* CLIENT */}
        <section className="form-section fade-up-delay">
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-badge client-badge">👤 Client</span>
              <span className="section-num">01</span>
              Client Details
            </h2>
          </div>
          <div className="person-grid">
            <div className="field-group">
              <label className="field-label">Full Name <span className="req">*</span></label>
              <input className="field-input" placeholder="Mr. Sudharshan" value={clientName} onChange={e => setClientName(e.target.value)} required />
            </div>
            <div className="field-group">
              <label className="field-label">Phone Number <span className="req">*</span></label>
              <input className="field-input" placeholder="9000700930" value={clientPhone} onChange={e => setClientPhone(e.target.value)} required />
            </div>
            <div className="field-group">
              <label className="field-label">Location / Project</label>
              <input className="field-input" placeholder="Aparna Palm Woods" value={location} onChange={e => setLocation(e.target.value)} />
            </div>
          </div>
        </section>

        {/* SITE MANAGER */}
        <section className="form-section fade-up-delay">
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-badge sm-badge">🏗️ Manager</span>
              <span className="section-num">02</span>
              Site Manager Details
            </h2>
          </div>
          <div className="person-grid three-col">
            <div className="field-group">
              <label className="field-label">Full Name</label>
              <input className="field-input" placeholder="e.g. Chandu" value={smName} onChange={e => setSmName(e.target.value)} />
            </div>
            <div className="field-group">
              <label className="field-label">Phone Number</label>
              <input className="field-input" placeholder="9000700910" value={smPhone} onChange={e => setSmPhone(e.target.value)} />
            </div>
            <div className="field-group">
              <label className="field-label">Designation</label>
              <input className="field-input" placeholder="e.g. Site Manager" value={smDesignation} onChange={e => setSmDesignation(e.target.value)} />
            </div>
          </div>
        </section>

        {/* ROOMS */}
        <section className="form-section fade-up-delay-2">
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-badge room-badge">🏠 Rooms</span>
              <span className="section-num">03</span>
              Interior Work
            </h2>
            <div className="section-total">Total: <strong>₹{totalInterior.toLocaleString('en-IN')}</strong></div>
          </div>

          <div className="room-tabs">
            {Object.entries(rooms).map(([key, room]) => {
              const roomTotal = calcRoomTotal(room.items);
              return (
                <label key={key} className={`room-tab ${activeRoom === key ? 'active' : ''}`} style={{ '--room-color': room.color }}>
                  <input type="radio" name="room" value={key} checked={activeRoom === key} onChange={() => setActiveRoom(key)} />
                  <span className="room-icon">{ROOM_ICONS[key] || '🚪'}</span>
                  <span className="room-name">{room.label}</span>
                  <span className="room-amount">₹{(roomTotal/1000).toFixed(0)}K</span>
                  {room.pdfName && <span className="room-pdf-badge" title={room.pdfName}>📎</span>}
                </label>
              );
            })}
            {!showAddRoom ? (
              <button type="button" className="btn-add-room" onClick={() => setShowAddRoom(true)}>＋ Add Room</button>
            ) : (
              <div className="add-room-inline">
                <input className="add-room-input" placeholder="Room name…" value={newRoomName}
                  onChange={e => setNewRoomName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addNewRoom())} autoFocus />
                <button type="button" className="btn-confirm-room" onClick={addNewRoom}>✓</button>
                <button type="button" className="btn-cancel-room" onClick={() => { setShowAddRoom(false); setNewRoomName(''); }}>✕</button>
              </div>
            )}
          </div>

          {activeRoomData && (
            <div className="room-panel">
              <div className="room-panel-header">
                <div className="room-panel-title-wrap">
                  <span className="room-panel-icon" style={{ color: activeRoomData.color }}>{ROOM_ICONS[activeRoom] || '🚪'}</span>
                  {activeRoomData.isCustom ? (
                    <input className="room-name-edit" value={activeRoomData.label} onChange={e => updateRoomLabel(activeRoom, e.target.value)} style={{ borderColor: activeRoomData.color }} />
                  ) : (
                    <span className="room-panel-label">{activeRoomData.label}</span>
                  )}
                  <span className="room-panel-total" style={{ color: activeRoomData.color }}>
                    ₹{calcRoomTotal(activeRoomData.items).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="room-panel-actions">
                  <div className="pdf-upload-wrap">
                    <input type="file" accept=".pdf" style={{ display: 'none' }}
                      ref={el => fileInputRefs.current[activeRoom] = el}
                      onChange={e => handlePdfUpload(activeRoom, e.target.files[0])} />
                    <button type="button" className={`btn-upload-pdf ${activeRoomData.pdfName ? 'has-file' : ''}`}
                      onClick={() => fileInputRefs.current[activeRoom]?.click()}>
                      📎 {activeRoomData.pdfName ? activeRoomData.pdfName.slice(0, 16) + (activeRoomData.pdfName.length > 16 ? '…' : '') : 'Attach PDF'}
                    </button>
                    {activeRoomData.pdfName && (
                      <button type="button" className="btn-remove-pdf"
                        onClick={() => setRooms(prev => ({ ...prev, [activeRoom]: { ...prev[activeRoom], pdfFile: null, pdfName: '' } }))}>✕</button>
                    )}
                  </div>
                  <button type="button" className="btn-add-item" onClick={() => addItem(activeRoom)}>+ Add Item</button>
                  {activeRoomData.isCustom && (
                    <button type="button" className="btn-delete-room"
                      onClick={() => { if (window.confirm(`Delete room "${activeRoomData.label}"?`)) deleteRoom(activeRoom); }}>
                      🗑 Delete
                    </button>
                  )}
                </div>
              </div>

              {isAccessory ? (
                <div className="item-table-wrap">
                  <table className="item-table">
                    <thead>
                      <tr><th>Item</th><th>Nos / Qty</th><th>Unit Cost (₹)</th><th>Total (₹)</th><th>Remarks</th><th></th></tr>
                    </thead>
                    <tbody>
                      {rooms.accessories.items.map((item, idx) => (
                        <tr key={idx} className="item-row">
                          <td><input className="cell-input" value={item.name} onChange={e => updateItem('accessories', idx, 'name', e.target.value)} /></td>
                          <td><input type="text" inputMode="numeric" className="cell-input num" value={item.nos} onChange={e => updateItem('accessories', idx, 'nos', +e.target.value)} /></td>
                          <td><input type="text" inputMode="numeric" className="cell-input num" value={item.unitCost} onChange={e => updateItem('accessories', idx, 'unitCost', +e.target.value)} /></td>
                          <td className="total-cell">₹{(item.nos * item.unitCost).toLocaleString('en-IN')}</td>
                          <td><input className="cell-input" value={item.remarks} onChange={e => updateItem('accessories', idx, 'remarks', e.target.value)} /></td>
                          <td><button type="button" className="btn-remove" onClick={() => removeItem('accessories', idx)}>✕</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <RoomItemTableWithRemove items={activeRoomData.items}
                  onUpdate={(idx, f, v) => updateItem(activeRoom, idx, f, v)}
                  onRemove={(idx) => removeItem(activeRoom, idx)} />
              )}
            </div>
          )}
        </section>

        {/* DYNAMIC SECTIONS */}
        {Object.entries(sections).map(([secKey, sec]) => (
          <section key={secKey} className="form-section">
            <div className="section-header">
              <h2 className="section-title">
                <span className={`section-badge ${sec.badgeClass}`}>{sec.badge}</span>
                <span className="section-num">{sec.sectionNum}</span>
                {sec.label}
              </h2>
              <div className="section-header-right">
                <div className="section-total">Total: <strong>₹{sectionTotals[secKey].toLocaleString('en-IN')}</strong></div>
                <button type="button" className="btn-add-item section-add-btn" onClick={() => addSectionItem(secKey)}>
                  + Add Row
                </button>
              </div>
            </div>
            <SectionTable items={sec.items}
              onUpdate={(idx, f, v) => updateSectionItem(secKey, idx, f, v)}
              onRemove={(idx) => removeSectionItem(secKey, idx)} />
          </section>
        ))}

        {/* SUMMARY */}
        <section className="form-section summary-section">
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-badge summary-badge">📊 Summary</span>
              <span className="section-num">09</span>
              Cost Summary
            </h2>
          </div>
          <div className="summary-grid">
            {Object.entries(rooms).map(([key, room]) => (
              <div key={key} className="summary-item" style={{ '--color': room.color }}>
                <span className="summary-room">{room.label}</span>
                <span className="summary-val">₹{calcRoomTotal(room.items).toLocaleString('en-IN')}</span>
              </div>
            ))}
            {Object.entries(sections).map(([key, sec]) => (
              <div key={key} className={`summary-item summary-${key}-item`}>
                <span className="summary-room">{sec.label}</span>
                <span className="summary-val">₹{sectionTotals[key].toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
          <div className="totals-block">
            <div className="total-row subtotal-row">
              <span>Subtotal</span><span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="total-row gst-row">
              <span className="gst-label-wrap">
                GST
                <div className="gst-edit-wrap">
                  <input type="text" inputMode="numeric" className="gst-input" value={gstPercent} min="0" max="100" onChange={e => setGstPercent(+e.target.value)} />
                  <span className="gst-pct-sym">%</span>
                </div>
              </span>
              <span className="gst-amount-val">+ ₹{gstAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="total-row grand-total-row">
              <span>Grand Total <span className="gst-incl-note">(incl. {gstPercent}% GST)</span></span>
              <span className="gt-number">₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </section>

        <div className="form-actions">
          <button type="submit" className="btn-submit" disabled={loading}>
            {loading ? (
              <span className="btn-loading"><span className="spinner"></span> Saving...</span>
            ) : (
              <><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M13 5L6.5 11.5L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> Save Quotation</>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
