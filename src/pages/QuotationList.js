import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { pdf } from '@react-pdf/renderer';
import { QuotationPDF } from '../components/QuotationPDF';
import { DEFAULT_ROOMS, calcArea, calcTotal } from '../utils/roomData';
import { printQuotation } from '../utils/printQuotation';
import './QuotationList.css';

const API = 'https://quatation-form.onrender.com/api';
const LOGO_URL = 'https://img1.wsimg.com/isteam/ip/e7e3142b-3f26-4173-bc29-b2315178edb8/DI%20logo%20(2).png/:/rs=w:559,h:192,cg:true,m/cr=w:559,h:192/qt=q:95';

const SECTION_META = {
  ceiling:    { label: 'Ceiling Work',           color: '#1D4ED8', bg: '#EFF6FF' },
  electrical: { label: 'Electrical Accessories', color: '#A16207', bg: '#FEFCE8' },
  wooden:     { label: 'Wooden Accessories',     color: '#9A3412', bg: '#FFF7ED' },
  marble:     { label: 'Marble & Plumbing',      color: '#166534', bg: '#F0FDF4' },
  general:    { label: 'General',                color: '#6D28D9', bg: '#F5F3FF' },
};

const INITIAL_SECTIONS = {
  ceiling:    { label:'Ceiling Work',           badge:'🏛️ Ceiling',    badgeClass:'ceiling-badge',    sectionNum:'04', items:[{name:'Plain Area (sft)',width:0,height:0,nos:700,type:'FIXED',unitCost:80,remarks:''},{name:'Strip Light Cutting (ft)',width:0,height:0,nos:150,type:'FIXED',unitCost:30,remarks:''},{name:'Electrical Labour',width:0,height:0,nos:1,type:'FIXED',unitCost:20000,remarks:''}] },
  electrical: { label:'Electrical Accessories', badge:'⚡ Electrical', badgeClass:'electrical-badge', sectionNum:'05', items:[{name:'Switch Board',width:0,height:0,nos:1,type:'FIXED',unitCost:0,remarks:''}] },
  wooden:     { label:'Wooden Accessories',     badge:'🪵 Wooden',     badgeClass:'wooden-badge',     sectionNum:'06', items:[{name:'Wooden Panel',width:0,height:0,nos:1,type:'FIXED',unitCost:0,remarks:''}] },
  marble:     { label:'Marble & Plumbing',      badge:'🪨 Marble',     badgeClass:'marble-badge',     sectionNum:'07', items:[{name:'Marble Flooring',width:0,height:0,nos:1,type:'FIXED',unitCost:0,remarks:''}] },
  general:    { label:'General',                badge:'📦 General',    badgeClass:'general-badge',    sectionNum:'08', items:[{name:'Miscellaneous',width:0,height:0,nos:1,type:'FIXED',unitCost:0,remarks:''}] },
};

const ROOM_COLORS = ['#8B5CF6','#3B82F6','#10B981','#F59E0B','#EF4444','#C9A84C','#EC4899','#06B6D4','#84CC16','#F97316'];
const ROOM_ICONS  = { mbr:'🛏', cbr:'🛏', hall:'🛋', dining:'🍽', kitchen:'🍳', accessories:'🔧' };

const DEFAULT_TC = [
  'Payment Terms: Invoice must be paid within 25 days from the issue date.',
  'Delivery Estimate: Orders will be delivered within 45–60 business days after confirmation.',
  'Warranty: Hardware includes a standard one year warranty.',
  'Cost is inclusive of all channels, Hinges and Handles.',
  'Shipping Policy: Shipping fees may vary based on destination.',
  'The payment received corresponds to the specific items or milestones listed in this quotation.',
  'Any changes to the design or materials requested after payment will incur additional costs.',
];

const DEFAULT_PAY_STAGES = [
  {stage:'Booking Advance',       amount:''},
  {stage:'After Design',          amount:''},
  {stage:'Material Purchase time',amount:''},
  {stage:'Carcas Installation',   amount:''},
  {stage:'Doors Fitting',         amount:''},
  {stage:'Handles Fitting',       amount:''},
  {stage:'Finishing and Hand Over',amount:''},
  {stage:'',                      amount:''},
];

/* Normalise pay_stages from DB — old data may be plain strings */
const normalisePayStages = (raw) => {
  if (!raw) return DEFAULT_PAY_STAGES.map(r=>({...r}));
  let arr = raw;
  if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch { return DEFAULT_PAY_STAGES.map(r=>({...r})); } }
  if (!Array.isArray(arr) || !arr.length) return DEFAULT_PAY_STAGES.map(r=>({...r}));
  return arr.map(r => typeof r === 'string' ? {stage:r, amount:'', notes:''} : {stage:r.stage||'', amount:r.amount||'', notes:r.notes||''});
};

const newTableRow = () => ({name:'',width:0,height:0,nos:1,type:'FIXED',unitCost:0,remarks:''});
const fileToBase64 = (file) => new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); });

/* ─── Unified item calc (same formula as roomData.js) ─── */
const calcItemTotal = (it) => calcTotal(it);
const calcItemArea  = (it) => calcArea(it);

/* ══════════════════════════════════════════════════════════════
   VIEW MODAL
══════════════════════════════════════════════════════════════ */
function ViewModal({ data, onClose }) {
  const overlayRef = useRef();
  const bodyRef    = useRef();
  const [activeTab, setActiveTab] = useState('quotation');
  const [viewingPdf, setViewingPdf] = useState(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const update = () => { if (bodyRef.current) { const w = bodyRef.current.clientWidth - 48; setScale(Math.min(1, w/794)); } };
    update(); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update);
  }, []);

  const rooms    = data.rooms || {};
  const rawCd    = data.ceiling_data || {};
  const isNewFmt = rawCd.ceiling||rawCd.electrical||rawCd.wooden||rawCd.marble||rawCd.general;
  const sections = isNewFmt ? rawCd : null;
  const cd       = !isNewFmt ? rawCd : {};

  /* ── Use stored totals from DB — same values as list column ── */
  const totalInterior = Number(data.total_interior || 0);
  const totalCeiling  = Number(data.total_ceiling  || 0);
  const subtotal      = totalInterior + totalCeiling;
  const gstPercent    = Number(data.gst_percent || 0);
  const gstAmount     = Number(data.gst_amount  || 0);
  const grandTotal    = Number(data.grand_total  || 0);

  const smName  = data.site_manager_name || '';
  const smDesig = data.site_manager_designation || 'Site Manager';
  const smPhone = data.site_manager_phone || '';
  const createdAt   = new Date(data.created_at);
  const invoiceDate = createdAt.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});
  const validDate   = new Date(createdAt.getTime()+30*24*60*60*1000).toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});

  const tcItems = Array.isArray(data.tc_items) ? data.tc_items
    : (typeof data.tc_items === 'string' && data.tc_items ? JSON.parse(data.tc_items) : DEFAULT_TC);
  const payStages   = normalisePayStages(data.pay_stages);

  const roomEntries  = Object.entries(rooms);
  const attachedPdfs = roomEntries.filter(([,r])=>r&&r.pdfBase64&&r.pdfName).map(([k,r])=>({key:k,name:r.pdfName,base64:r.pdfBase64,roomLabel:r.label||k}));
  const hasPdfs      = attachedPdfs.length > 0;

  const handleDownload = async () => {
    toast.loading('Generating PDF…',{id:'pdf'});
    try { const blob=await pdf(<QuotationPDF data={data}/>).toBlob(); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`Deeraj_Quotation_${data.customer_name.replace(/\s+/g,'_')}_${data.id}.pdf`; a.click(); URL.revokeObjectURL(url); toast.success('Downloaded!',{id:'pdf'}); }
    catch { toast.error('Failed',{id:'pdf'}); }
  };
  const handlePrint = () => { printQuotation(data); };

  const C = { gold:'#E8471C', dark:'#1A1A1A', gray:'#555', lightGray:'#F5F5F5', border:'#E0E0E0', white:'#fff', rowAlt:'#FAFAFA', sectionBg:'#FFF0EC' };
  const thBase = { padding:'5px 8px', textAlign:'left', color:C.white, fontSize:10, fontWeight:700, letterSpacing:0.4, border:'1px solid #111', background:C.dark };
  const tdBase = { padding:'6px 8px', border:`1px solid ${C.border}`, color:C.dark, verticalAlign:'top', fontSize:10 };
  const tdGold = { ...tdBase, color:C.gold, fontWeight:700 };
  const COL = { name:'26%', w:'6%', h:'6%', nos:'5%', area:'7%', type:'9%', rate:'12%', total:'13%', remark:'16%' };

  const NOTES = [
    'Sylvan 30 years for Kitchen and 21 years BWP 710 for other areas will be Provided.',
    'Hardware Hinges "Hettich Brand" Total House Soft closing will be Provided.',
    'Kitchen Tandem Baskets will be Provided Hettich brand.',
    'All civil works, granite & tiles will be extra costing.',
    'All electrical fittings and accessories not included in above quotation.',
    'Handles 4" & 6" and 8" (price range upto Rs.500 per Handle) will be provided.',
    'Only kitchen base will be g-profile or gola profile.',
    'Laminates (Price Range from Rs.2000 to Rs.2500) will be provided.',
    'It will be approximate estimation, based on actual Designs & dimensions it will be changed.',
    'Fully Factory finishing Except TV Unit, Partition, Wall Elevation.',
    'Booking Advance 10%.',
  ];

  const TableSection = ({ label, items, isAccessory, sectionColor, sectionBg }) => {
    if (!items||!items.length) return null;
    const total = isAccessory
      ? items.reduce((s,it)=>s+(it.nos*it.unitCost),0)
      : items.reduce((s,it)=>s+calcItemTotal(it),0);
    const bg    = sectionBg || C.sectionBg;
    const color = sectionColor || C.gold;
    return (
      <div style={{marginBottom:2}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:bg,borderLeft:`3px solid ${color}`,padding:'6px 12px',margin:'10px 0 0'}}>
          <span style={{fontSize:10,fontWeight:700,color:C.dark,letterSpacing:0.4}}>{label.toUpperCase()}</span>
          <span style={{fontSize:10,fontWeight:700,color}}>Rs. {total.toLocaleString('en-IN')}</span>
        </div>
        <div style={{overflowX:'auto'}}>
          {isAccessory ? (
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:10,tableLayout:'fixed'}}>
              <colgroup><col style={{width:'38%'}}/><col style={{width:'12%'}}/><col style={{width:'20%'}}/><col style={{width:'14%'}}/><col style={{width:'16%'}}/></colgroup>
              <thead><tr>{[['ITEM','left'],['QTY','center'],['UNIT COST (Rs.)','right'],['TOTAL (Rs.)','right'],['REMARKS','left']].map(([h,a])=><th key={h} style={{...thBase,textAlign:a}}>{h}</th>)}</tr></thead>
              <tbody>{items.map((it,i)=>(
                <tr key={i} style={{background:i%2===1?C.rowAlt:C.white}}>
                  <td style={tdBase}>{it.name}</td>
                  <td style={{...tdBase,textAlign:'center'}}>{it.nos}</td>
                  <td style={{...tdBase,textAlign:'right'}}>{(it.unitCost||0).toLocaleString('en-IN')}</td>
                  <td style={{...tdGold,textAlign:'right'}}>{(it.nos*it.unitCost).toLocaleString('en-IN')}</td>
                  <td style={tdBase}>{it.remarks}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : (
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:10,tableLayout:'fixed'}}>
              <colgroup><col style={{width:COL.name}}/><col style={{width:COL.w}}/><col style={{width:COL.h}}/><col style={{width:COL.nos}}/><col style={{width:COL.area}}/><col style={{width:COL.type}}/><col style={{width:COL.rate}}/><col style={{width:COL.total}}/><col style={{width:COL.remark}}/></colgroup>
              <thead><tr>{[['PARTICULARS','left'],['W(in)','center'],['H(in)','center'],['NOS','center'],['AREA sft','center'],['TYPE','center'],['RATE(Rs.)','right'],['TOTAL(Rs.)','right'],['REMARKS','left']].map(([h,a])=><th key={h} style={{...thBase,textAlign:a}}>{h}</th>)}</tr></thead>
              <tbody>{items.map((it,i)=>{
                const area=calcItemArea(it); const tot=calcItemTotal(it);
                return (
                  <tr key={i} style={{background:i%2===1?C.rowAlt:C.white}}>
                    <td style={tdBase}>{it.name}</td>
                    <td style={{...tdBase,textAlign:'center'}}>{it.type!=='FIXED'?it.width:''}</td>
                    <td style={{...tdBase,textAlign:'center'}}>{it.type!=='FIXED'?it.height:''}</td>
                    <td style={{...tdBase,textAlign:'center'}}>{it.nos}</td>
                    <td style={{...tdBase,textAlign:'center'}}>{area||'—'}</td>
                    <td style={{...tdBase,textAlign:'center'}}>{it.type}</td>
                    <td style={{...tdBase,textAlign:'right'}}>{(it.unitCost||0).toLocaleString('en-IN')}</td>
                    <td style={{...tdGold,textAlign:'right'}}>{tot.toLocaleString('en-IN')}</td>
                    <td style={tdBase}>{it.remarks}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
        </div>
      </div>
    );
  };

  const A4_W = 794;
  const modalContent = (
    <div className="modal-overlay" ref={overlayRef} onClick={e=>e.target===overlayRef.current&&onClose()}>
      <div className="modal-box">
        <div className="modal-header">
          <div><h2 className="modal-title">Quotation Preview</h2><p className="modal-sub">QID #{data.quotation_id||data.id} — {new Date(data.created_at).toLocaleDateString('en-IN')}</p></div>
          <div className="modal-actions">
            <button className="action-btn download" onClick={handleDownload}>⬇ Download PDF</button>
            <button className="action-btn print" onClick={handlePrint}>🖨 Print</button>
            <button className="modal-close" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="modal-tabs">
          <button className={`modal-tab ${activeTab==='quotation'?'active':''}`} onClick={()=>setActiveTab('quotation')}>📋 Quotation</button>
          <button className={`modal-tab ${activeTab==='pdfs'?'active':''}`} onClick={()=>{setActiveTab('pdfs');setViewingPdf(null);}}>
            📎 Attached PDFs {hasPdfs&&<span className="pdf-count-badge">{attachedPdfs.length}</span>}
          </button>
        </div>
        <div className="modal-body" ref={bodyRef}>
          {activeTab==='quotation' && (
            <div className="vp-wrap">
              <div style={{width:'100%',display:'flex',flexDirection:'column',alignItems:'center'}}>
              <div style={{transformOrigin:'top center',transform:`scale(${scale})`,width:A4_W,display:'flex',flexDirection:'column',gap:28,marginBottom:`calc((${scale}-1)*100%)`}}>

              {/* PAGE 1 — QUOTATION */}
              <div style={{background:C.white,fontFamily:'Arial,sans-serif',fontSize:10,width:'100%',minHeight:1123,boxShadow:'0 2px 20px rgba(0,0,0,.15)',border:'1px solid #E8E8E8'}}>
                <div style={{padding:'16px 32px',display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:`1px solid ${C.border}`}}>
                  <img src={LOGO_URL} alt="" style={{height:52,width:'auto'}}/>
                  <div style={{textAlign:'right'}}>
                    <div style={{fontSize:13,color:C.gold,fontWeight:700,letterSpacing:2}}>QUOTATION #{data.quotation_id||data.id}</div>
                    <div style={{fontSize:9,color:'#AAA',marginTop:3}}>Date: {invoiceDate}</div>
                    <div style={{fontSize:9,color:'#AAA'}}>{smPhone?`Mobile: ${smPhone}`:'Mobile: 9000700930 / 910'}</div>
                    <div style={{fontSize:9,color:'#AAA'}}>Interior work Estimation</div>
                  </div>
                </div>
                <div style={{height:3,background:C.gold}}/>
                <div style={{display:'flex',background:C.lightGray,borderBottom:`1px solid ${C.border}`,padding:'12px 32px',gap:0}}>
                  <div style={{flex:1,paddingRight:20}}>
                    <div style={{fontSize:8,fontWeight:700,color:'#AAA',letterSpacing:1,textTransform:'uppercase',marginBottom:6,borderBottom:`1px solid ${C.border}`,paddingBottom:3}}>Client Information</div>
                    <div style={{display:'flex',gap:6,marginBottom:3}}><span style={{fontSize:8,color:C.gray,minWidth:52}}>Name</span><span style={{fontSize:11,fontWeight:700}}>{data.customer_name}</span></div>
                    <div style={{display:'flex',gap:6,marginBottom:3}}><span style={{fontSize:8,color:C.gray,minWidth:52}}>Phone</span><span style={{fontSize:11,fontWeight:700}}>{data.customer_phone||data.mobile||'—'}</span></div>
                    <div style={{display:'flex',gap:6}}><span style={{fontSize:8,color:C.gray,minWidth:52}}>Location</span><span style={{fontSize:11,fontWeight:700}}>{data.location||'—'}</span></div>
                  </div>
                  <div style={{width:1,background:C.border,margin:'0 16px'}}/>
                  <div style={{flex:1,paddingLeft:8}}>
                    <div style={{fontSize:8,fontWeight:700,color:'#AAA',letterSpacing:1,textTransform:'uppercase',marginBottom:6,borderBottom:`1px solid ${C.border}`,paddingBottom:3}}>Site Manager Information</div>
                    <div style={{display:'flex',gap:6,marginBottom:3}}><span style={{fontSize:8,color:C.gray,minWidth:65}}>Name</span><span style={{fontSize:11,fontWeight:700}}>{smName||'—'}</span></div>
                    <div style={{display:'flex',gap:6,marginBottom:3}}><span style={{fontSize:8,color:C.gray,minWidth:65}}>Designation</span><span style={{fontSize:11,fontWeight:700}}>{smDesig}</span></div>
                    <div style={{display:'flex',gap:6}}><span style={{fontSize:8,color:C.gray,minWidth:65}}>Phone</span><span style={{fontSize:11,fontWeight:700}}>{smPhone||'—'}</span></div>
                  </div>
                </div>
                <div style={{padding:'4px 24px 28px'}}>
                  {roomEntries.map(([k,room])=>room?(<TableSection key={k} label={room.label||k} items={room.items} isAccessory={k==='accessories'}/>):null)}
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:'rgba(232,71,28,.10)',borderRadius:3,padding:'7px 12px',margin:'10px 0 0'}}>
                    <span style={{fontWeight:700,color:C.dark,fontSize:11}}>Total 1 — Interior Work</span>
                    <span style={{fontWeight:700,color:C.gold,fontSize:12}}>Rs. {totalInterior.toLocaleString('en-IN')}</span>
                  </div>
                  {isNewFmt
                    ? Object.entries(sections).map(([k,sec])=>{const meta=SECTION_META[k]||{label:k,color:'#888',bg:'#F5F5F5'};return <TableSection key={k} label={meta.label} items={sec&&sec.items} isAccessory={false} sectionColor={meta.color} sectionBg={meta.bg}/>;})
                    : null
                  }
                  <div style={{margin:'12px 0',border:`1px solid ${C.border}`,borderRadius:4,overflow:'hidden'}}>
                    <div style={{display:'flex',justifyContent:'space-between',padding:'7px 14px',background:C.lightGray,borderBottom:`1px solid ${C.border}`}}><span style={{fontSize:10,fontWeight:600}}>Subtotal</span><span style={{fontSize:10,fontWeight:600}}>Rs. {subtotal.toLocaleString('en-IN')}</span></div>
                    {gstPercent>0&&<div style={{display:'flex',justifyContent:'space-between',padding:'7px 14px',background:'#FFF0EC',borderBottom:`1px solid ${C.border}`}}><span style={{fontSize:10,fontWeight:600,color:'#92400E'}}>GST ({gstPercent}%)</span><span style={{fontSize:10,fontWeight:600,color:'#92400E'}}>+ Rs. {gstAmount.toLocaleString('en-IN')}</span></div>}
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:C.dark,padding:'9px 14px'}}>
                      <span style={{fontSize:12,color:C.gold,fontWeight:700,letterSpacing:1}}>GRAND TOTAL {gstPercent>0?`(incl. ${gstPercent}% GST)`:''}</span>
                      <span style={{fontSize:16,color:C.gold,fontWeight:700}}>Rs. {grandTotal.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  <div style={{background:C.lightGray,border:`0.5px solid ${C.border}`,borderRadius:3,padding:'9px 12px',marginTop:8}}>
                    <div style={{fontSize:9,fontWeight:700,marginBottom:4}}>NOTE:</div>
                    {NOTES.map((n,i)=><div key={i} style={{fontSize:8,color:C.gray,lineHeight:1.5,marginBottom:2}}>{i+1}. {n}</div>)}
                  </div>
                  <div style={{display:'flex',justifyContent:'space-between',marginTop:24,paddingTop:10,borderTop:`0.5px solid ${C.border}`}}>
                    <div style={{textAlign:'center',minWidth:110}}><div style={{height:32}}/><div style={{height:1,background:C.dark,marginBottom:4}}/><div style={{fontSize:8,color:C.gray}}>CUSTOMER SIGN</div><div style={{fontSize:9,fontWeight:700}}>{data.customer_name}</div></div>
                    <div style={{textAlign:'center',minWidth:110}}><div style={{height:32}}/><div style={{height:1,background:C.dark,marginBottom:4}}/><div style={{fontSize:8,color:C.gray}}>SITE MANAGER SIGN</div><div style={{fontSize:9,fontWeight:700}}>{smName}</div><div style={{fontSize:8,color:C.gray}}>{smDesig}</div></div>
                  </div>
                </div>
              </div>

              {/* PAGE 2 — T&C */}
              <div style={{background:C.white,width:'100%',minHeight:1123,boxShadow:'0 2px 20px rgba(0,0,0,.15)',border:'1px solid #E8E8E8'}}>
                <div style={{padding:'16px 32px',display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:`1px solid ${C.border}`}}><img src={LOGO_URL} alt="" style={{height:52,width:'auto'}}/><div style={{textAlign:'right'}}><div style={{fontSize:9,color:'#AAA'}}>Date: {invoiceDate}</div><div style={{fontSize:9,color:'#AAA'}}>{smPhone?`Mobile: ${smPhone}`:'Mobile: 9000700930 / 910'}</div></div></div>
                <div style={{height:3,background:C.gold}}/>
                <div style={{padding:'24px 32px'}}>
                  <div style={{fontSize:14,fontWeight:900,color:C.dark,marginBottom:12}}>TERMS AND CONDITIONS</div>
                  <div style={{background:'#FFF0EC',border:'1px solid #FDE8E2',borderRadius:5,padding:'12px 16px',marginBottom:8}}>
                    <ul style={{margin:0,paddingLeft:16,listStyle:'disc'}}>
                      {tcItems.map((t,i)=><li key={i} style={{fontSize:10,color:'#333',lineHeight:1.65,marginBottom:3}}>{t}</li>)}
                      <li style={{fontSize:10,color:'#333',lineHeight:1.65,marginBottom:3}}>Quotation Validity: This quotation remains valid until {validDate}.</li>
                    </ul>
                  </div>
                  <div style={{display:'flex',justifyContent:'space-between',marginTop:36}}>
                    <div style={{minWidth:130}}><div style={{fontSize:9,color:'#888'}}>Prepared By</div><div style={{height:36}}/><div style={{height:1,background:'#AAA',marginBottom:4}}/><div style={{fontSize:10,fontWeight:700}}>{smName}</div><div style={{fontSize:9,color:'#888'}}>{smDesig}</div></div>
                    <div style={{minWidth:130,textAlign:'right'}}><div style={{fontSize:9,color:'#888'}}>Customer Sign</div><div style={{height:36}}/><div style={{height:1,background:'#AAA',marginBottom:4}}/><div style={{fontSize:10,fontWeight:700}}>{data.customer_name}</div></div>
                  </div>
                </div>
              </div>

              {/* PAGE 3 — STAGE WISE PAYMENT */}
              <div style={{background:C.white,width:'100%',minHeight:1123,boxShadow:'0 2px 20px rgba(0,0,0,.15)',border:'1px solid #E8E8E8'}}>
                <div style={{padding:'16px 32px',display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:`1px solid ${C.border}`}}><img src={LOGO_URL} alt="" style={{height:52,width:'auto'}}/><div style={{textAlign:'right'}}><div style={{fontSize:9,color:'#AAA'}}>Date: {invoiceDate}</div></div></div>
                <div style={{height:3,background:C.gold}}/>
                <div style={{padding:'24px 32px'}}>
                  <div style={{textAlign:'center',fontSize:13,fontWeight:800,letterSpacing:1,textTransform:'uppercase',marginBottom:14}}>STAGE WISE PAYMENT SCHEDULE</div>
                  <div style={{overflowX:'auto'}}>
                    <table style={{width:'100%',minWidth:600,borderCollapse:'collapse',fontSize:9}}>
                      <thead><tr>{['Payment Stages','Payment Amt','Payment Date','Paid Amt','Paid Date','Payment Type','Payment Details','Received By'].map(h=>(<th key={h} style={{...thBase,fontSize:8,padding:'6px 7px'}}>{h}</th>))}</tr></thead>
                      <tbody>{payStages.map((row,i)=>(
                        <tr key={i} style={{background:i%2===1?C.rowAlt:C.white}}>
                          <td style={{padding:'9px 7px',border:`1px solid ${C.border}`,fontWeight:600,fontSize:9}}>{row.stage||''}</td>
                          <td style={{padding:'9px 7px',border:`1px solid ${C.border}`,fontSize:9,fontWeight:row.amount?700:400,color:row.amount?C.gold:'inherit'}}>{row.amount?`₹${Number(row.amount).toLocaleString('en-IN')}`:''}</td>
                          {[...Array(6)].map((_,j)=><td key={j} style={{padding:'9px 7px',border:`1px solid ${C.border}`,height:28}}/>)}
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* PAGE 4 — PAYMENT T&C */}
              <div style={{background:C.white,width:'100%',minHeight:1123,boxShadow:'0 2px 20px rgba(0,0,0,.15)',border:'1px solid #E8E8E8'}}>
                <div style={{padding:'16px 32px',display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:`1px solid ${C.border}`}}><img src={LOGO_URL} alt="" style={{height:52,width:'auto'}}/><div style={{textAlign:'right'}}><div style={{fontSize:9,color:'#AAA'}}>Date: {invoiceDate}</div></div></div>
                <div style={{height:3,background:C.gold}}/>
                <div style={{padding:'24px 32px'}}>
                  <div style={{fontSize:13,fontWeight:800,letterSpacing:1,textTransform:'uppercase',marginBottom:10}}>STAGE WISE PAYMENT — TERMS & CONDITIONS</div>
                  <ul style={{margin:0,paddingLeft:16,listStyle:'disc'}}>
                    {[['Booking Advance:','A non-refundable commitment fee required to initiate the project.'],['Post-Design Payment:','Due upon final approval of 2D/3D designs. Procurement begins only after this is cleared.'],['Material Procurement:','Covers raw materials and hardware. Vendor orders placed only after funds are credited.'],['Carcass Installation:','Due upon completion of basic structure. Finishing works commence after this payment.'],['Work Suspension:','Work suspended if a stage payment is delayed by more than 3 business days.'],['Material Price Escalation:','If "Material Purchase" is deferred 15+ days, any price increase will be billed additionally.'],['Storage Charges:','If handover is deferred, a storage fee of 1% of invoice value per week applies.'],['Warranty:','The 6-month hardware warranty is valid only after full payment.']].map(([b,r],i)=>(
                      <li key={i} style={{fontSize:10,color:'#333',lineHeight:1.65,marginBottom:3}}><strong>{b}</strong> {r}</li>
                    ))}
                  </ul>
                  <div style={{display:'flex',justifyContent:'space-between',marginTop:36}}>
                    <div style={{minWidth:130}}><div style={{fontSize:9,color:'#888'}}>Prepared By</div><div style={{height:36}}/><div style={{height:1,background:'#AAA',marginBottom:4}}/><div style={{fontSize:10,fontWeight:700}}>{smName}</div><div style={{fontSize:9,color:'#888'}}>{smDesig}</div></div>
                    <div style={{minWidth:130,textAlign:'right'}}><div style={{fontSize:9,color:'#888'}}>Customer Sign</div><div style={{height:36}}/><div style={{height:1,background:'#AAA',marginBottom:4}}/><div style={{fontSize:10,fontWeight:700}}>{data.customer_name}</div></div>
                  </div>
                </div>
              </div>

              </div></div>
            </div>
          )}
          {activeTab==='pdfs'&&(
            <div className="pdf-viewer-tab">
              {!hasPdfs?(<div className="pdf-empty-state"><div className="pdf-empty-icon">📎</div><h3>No PDFs Attached</h3><p>Attach PDFs to rooms when creating a quotation.</p></div>)
              :viewingPdf?(<div className="pdf-fullview"><div className="pdf-fullview-header"><button className="pdf-back-btn" onClick={()=>setViewingPdf(null)}>← Back</button><span className="pdf-fullview-name">📄 {viewingPdf.name}</span><a className="pdf-download-btn" href={viewingPdf.base64} download={viewingPdf.name}>⬇ Download</a></div><iframe src={viewingPdf.base64} title={viewingPdf.name} className="pdf-iframe"/></div>)
              :(<div className="pdf-list"><p className="pdf-list-hint">Click a PDF to view.</p>{attachedPdfs.map((p,i)=>(<div key={i} className="pdf-list-item" onClick={()=>setViewingPdf(p)}><div className="pdf-list-icon">📄</div><div className="pdf-list-info"><div className="pdf-list-name">{p.name}</div><div className="pdf-list-room">Room: {p.roomLabel}</div></div><button className="pdf-open-btn">Open →</button></div>))}</div>)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return ReactDOM.createPortal(modalContent, document.body);
}

/* ══════════════════════════════════════════════════════════════
   EDIT MODAL
══════════════════════════════════════════════════════════════ */
function EditModal({ data, onClose, onSaved }) {
  const overlayRef = useRef();

  const [clientName,    setClientName]    = useState(data.customer_name || '');
  const [clientPhone,   setClientPhone]   = useState(data.customer_phone || data.mobile || '');
  const [location,      setLocation]      = useState(data.location || '');
  const [smName,        setSmName]        = useState(data.site_manager_name || '');
  const [smPhone,       setSmPhone]       = useState(data.site_manager_phone || '');
  const [smDesignation, setSmDesignation] = useState(data.site_manager_designation || '');
  const [gstPercent,    setGstPercent]    = useState(Number(data.gst_percent) || 18);
  const [saving,        setSaving]        = useState(false);
  const [activeRoom,    setActiveRoom]    = useState(Object.keys(data.rooms || {})[0] || 'mbr');
  const [activeTab,     setActiveTab]     = useState('rooms'); // rooms | tc | payment

  /* T&C */
  const [tcItems, setTcItems] = useState(() => {
    if (Array.isArray(data.tc_items)) return data.tc_items;
    if (typeof data.tc_items === 'string' && data.tc_items) {
      try { const p = JSON.parse(data.tc_items); return Array.isArray(p) ? p : [...DEFAULT_TC]; } catch {}
    }
    return [...DEFAULT_TC];
  });
  const [newTcItem, setNewTcItem] = useState('');

  /* Payment stages */
  const [payStages, setPayStages] = useState(() => {
    let raw = data.pay_stages;
    if (typeof raw === 'string' && raw) { try { raw = JSON.parse(raw); } catch {} }
    return normalisePayStages(raw);
  });

  /* Rooms — load saved items exactly (no overwrite with defaults) */
  const [rooms, setRooms] = useState(() => {
    const saved = data.rooms || {};
    const r = {};
    Object.entries(saved).forEach(([k, v]) => {
      r[k] = { ...v, items: (v.items||[]).map(i=>({...i})), pdfFile: null };
    });
    Object.entries(DEFAULT_ROOMS).forEach(([k, v]) => {
      if (!r[k]) r[k] = { ...v, items: v.items.map(i=>({...i,width:0,height:0,nos:0,unitCost:0,remarks:''})), pdfFile: null, pdfName: '' };
    });
    return r;
  });
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');

  /* Sections */
  const [sections, setSections] = useState(() => {
    const rawCd = data.ceiling_data || {};
    const isNewFmt = rawCd.ceiling||rawCd.electrical||rawCd.wooden||rawCd.marble||rawCd.general;
    const s = {};
    Object.entries(INITIAL_SECTIONS).forEach(([k, v]) => {
      s[k] = (isNewFmt && rawCd[k]) ? { ...v, items: rawCd[k].items.map(i=>({...i})) } : { ...v, items: v.items.map(i=>({...i})) };
    });
    return s;
  });

  /* Helpers */
  const updateItem  = (rk,idx,f,v) => setRooms(p=>({...p,[rk]:{...p[rk],items:p[rk].items.map((it,i)=>i===idx?{...it,[f]:v}:it)}}));
  const addItem     = (rk)          => setRooms(p=>({...p,[rk]:{...p[rk],items:[...p[rk].items,{name:'New Item',width:0,height:0,nos:1,type:'BOX',unitCost:0,remarks:''}]}}));
  const removeItem  = (rk,idx)      => setRooms(p=>({...p,[rk]:{...p[rk],items:p[rk].items.filter((_,i)=>i!==idx)}}));
  const updateSec   = (sk,idx,f,v)  => setSections(p=>({...p,[sk]:{...p[sk],items:p[sk].items.map((it,i)=>i===idx?{...it,[f]:v}:it)}}));
  const addSecRow   = (sk)          => setSections(p=>({...p,[sk]:{...p[sk],items:[...p[sk].items,newTableRow()]}}));
  const removeSecRow= (sk,idx)      => setSections(p=>({...p,[sk]:{...p[sk],items:p[sk].items.filter((_,i)=>i!==idx)}}));

  const addNewRoom = () => {
    if (!newRoomName.trim()) { toast.error('Enter a room name'); return; }
    const key = `custom_${Date.now()}`;
    const colorIdx = Object.keys(rooms).length % ROOM_COLORS.length;
    setRooms(prev=>({...prev,[key]:{label:newRoomName.trim(),color:ROOM_COLORS[colorIdx],isCustom:true,pdfFile:null,pdfName:'',items:[{name:'New Item',width:0,height:0,nos:0,type:'BOX',unitCost:0,remarks:''}]}}));
    setActiveRoom(key); setNewRoomName(''); setShowAddRoom(false);
  };
  const deleteRoom = (rk) => {
    const keys = Object.keys(rooms).filter(k=>k!==rk);
    setRooms(prev=>{ const u={...prev}; delete u[rk]; return u; });
    setActiveRoom(keys[0]||'mbr');
  };

  /* Live totals — uses same calcTotal as roomData.js */
  const totalInterior    = Object.values(rooms).reduce((s,r)=>s+r.items.reduce((ss,it)=>ss+calcItemTotal(it),0),0);
  const sectionTotals    = {};
  Object.entries(sections).forEach(([k,sec])=>{ sectionTotals[k]=sec.items.reduce((s,it)=>s+calcItemTotal(it),0); });
  const totalAllSections = Object.values(sectionTotals).reduce((s,v)=>s+v,0);
  const subtotal         = totalInterior + totalAllSections;
  const gstAmount        = Math.round(subtotal * gstPercent / 100);
  const grandTotal       = subtotal + gstAmount;

  const handleSave = async () => {
    if (!clientName||!clientPhone) { toast.error('Name and phone are required'); return; }
    setSaving(true);
    try {
      const roomsToSave = {};
      for (const [k,v] of Object.entries(rooms)) {
        const { pdfFile, ...rest } = v;
        if (pdfFile) rest.pdfBase64 = await fileToBase64(pdfFile);
        roomsToSave[k] = rest;
      }
      const payload = {
        customer_name: clientName, customer_phone: clientPhone, location, mobile: clientPhone,
        site_manager_name: smName, site_manager_phone: smPhone, site_manager_designation: smDesignation,
        rooms: roomsToSave, accessories: roomsToSave.accessories,
        ceiling_data: sections, gst_percent: gstPercent, gst_amount: gstAmount,
        total_interior: totalInterior, total_ceiling: totalAllSections, grand_total: grandTotal,
        tc_items: tcItems, pay_stages: payStages,
      };
      await axios.put(`${API}/quotations/${data.id}`, payload);
      toast.success('Quotation updated!');
      // Re-fetch fresh data so View shows updated tc_items & pay_stages
      const fresh = await axios.get(`${API}/quotations/${data.id}`);
      onSaved(fresh.data.data);
      onClose();
    } catch(err) { toast.error('Failed to save'); console.error(err); }
    setSaving(false);
  };

  const activeRoomData = rooms[activeRoom];
  const isAccessory    = activeRoom === 'accessories';
  const th = { padding:'5px 8px', background:'#1A1A1A', color:'#fff', fontSize:11, fontWeight:700, border:'1px solid #111', textAlign:'left', whiteSpace:'nowrap' };
  const td = { padding:'4px 6px', border:'1px solid #E0E0E0', fontSize:11, verticalAlign:'middle' };

  const modalContent = (
    <div className="modal-overlay" ref={overlayRef} onClick={e=>e.target===overlayRef.current&&onClose()}>
      <div className="modal-box">
        <div className="modal-header">
          <div>
            <h2 className="modal-title" style={{color:'#3B82F6'}}>✏️ Edit Quotation #{data.quotation_id||data.id}</h2>
            <p className="modal-sub">{data.customer_name}</p>
          </div>
          <div className="modal-actions">
            <div className="edit-grand-total-badge"><span>Grand Total</span><strong>₹{grandTotal.toLocaleString('en-IN')}</strong></div>
            <button className="action-btn download" style={{background:'#3B82F6'}} onClick={handleSave} disabled={saving}>{saving?'⏳ Saving…':'💾 Save Changes'}</button>
            <button className="modal-close" onClick={onClose}>✕</button>
          </div>
        </div>

        {/* Edit sub-tabs */}
        <div className="modal-tabs">
          {[['rooms','🏠 Rooms & Pricing'],['tc','📄 Terms & Conditions'],['payment','💳 Payment Schedule']].map(([t,l])=>(
            <button key={t} className={`modal-tab ${activeTab===t?'active':''}`} onClick={()=>setActiveTab(t)}>{l}</button>
          ))}
        </div>

        <div className="modal-body" style={{background:'#F7F6F3',padding:'24px'}}>

          {/* ── ROOMS TAB ── */}
          {activeTab==='rooms' && <>
            <div className="edit-section">
              <div className="edit-section-title">👤 Client Details</div>
              <div className="edit-grid-3">
                <div className="edit-field"><label>Full Name *</label><input value={clientName} onChange={e=>setClientName(e.target.value)} placeholder="Client Name"/></div>
                <div className="edit-field"><label>Phone *</label><input value={clientPhone} onChange={e=>setClientPhone(e.target.value)} placeholder="Phone Number"/></div>
                <div className="edit-field"><label>Location</label><input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Location / Project"/></div>
              </div>
            </div>
            <div className="edit-section">
              <div className="edit-section-title">🏗️ Site Manager</div>
              <div className="edit-grid-3">
                <div className="edit-field"><label>Name</label><input value={smName} onChange={e=>setSmName(e.target.value)} placeholder="Manager Name"/></div>
                <div className="edit-field"><label>Phone</label><input value={smPhone} onChange={e=>setSmPhone(e.target.value)} placeholder="Manager Phone"/></div>
                <div className="edit-field"><label>Designation</label><input value={smDesignation} onChange={e=>setSmDesignation(e.target.value)} placeholder="e.g. Site Manager"/></div>
              </div>
            </div>
            <div className="edit-section">
              <div className="edit-section-title">🏠 Interior Rooms</div>
              <div className="room-tabs" style={{marginBottom:16}}>
                {Object.entries(rooms).map(([k,room])=>(
                  <label key={k} className={`room-tab ${activeRoom===k?'active':''}`} style={{'--room-color':room.color||'#888'}}>
                    <input type="radio" name="editRoom" value={k} checked={activeRoom===k} onChange={()=>setActiveRoom(k)}/>
                    <span className="room-icon">{ROOM_ICONS[k]||'🚪'}</span>
                    <span className="room-name">{room.label}</span>
                  </label>
                ))}
                {!showAddRoom
                  ? <button type="button" className="btn-add-room" onClick={()=>setShowAddRoom(true)}>＋ Add Room</button>
                  : <div className="add-room-inline">
                      <input className="add-room-input" placeholder="Room name…" value={newRoomName} onChange={e=>setNewRoomName(e.target.value)} onKeyDown={e=>e.key==='Enter'&&(e.preventDefault(),addNewRoom())} autoFocus/>
                      <button type="button" className="btn-confirm-room" onClick={addNewRoom}>✓</button>
                      <button type="button" className="btn-cancel-room" onClick={()=>{setShowAddRoom(false);setNewRoomName('');}}>✕</button>
                    </div>
                }
              </div>
              {activeRoomData&&(
                <div>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
                    {activeRoomData.isCustom&&<button type="button" className="btn-delete-room" onClick={()=>{if(window.confirm(`Delete room "${activeRoomData.label}"?`))deleteRoom(activeRoom);}}>🗑 Delete Room</button>}
                    <button className="btn-add-item" type="button" style={{marginLeft:'auto'}} onClick={()=>addItem(activeRoom)}>+ Add Item</button>
                  </div>
                  <div style={{overflowX:'auto'}}>
                    {isAccessory?(
                      <table style={{width:'100%',borderCollapse:'collapse',fontSize:11}}>
                        <thead><tr><th style={th}>Item</th><th style={th}>Qty</th><th style={th}>Unit Cost</th><th style={th}>Total</th><th style={th}>Remarks</th><th style={th}></th></tr></thead>
                        <tbody>{rooms.accessories.items.map((it,i)=>(
                          <tr key={i} style={{background:i%2===1?'#FAFAFA':'#fff'}}>
                            <td style={td}><input className="cell-input" value={it.name} onChange={e=>updateItem('accessories',i,'name',e.target.value)}/></td>
                            <td style={td}><input type="text" inputMode="numeric" className="cell-input num" value={it.nos} onChange={e=>updateItem('accessories',i,'nos',+e.target.value)}/></td>
                            <td style={td}><input type="text" inputMode="numeric" className="cell-input num" value={it.unitCost} onChange={e=>updateItem('accessories',i,'unitCost',+e.target.value)}/></td>
                            <td style={{...td,color:'#E8471C',fontWeight:700,textAlign:'right'}}>₹{(it.nos*it.unitCost).toLocaleString('en-IN')}</td>
                            <td style={td}><input className="cell-input" value={it.remarks} onChange={e=>updateItem('accessories',i,'remarks',e.target.value)}/></td>
                            <td style={td}><button type="button" className="btn-remove" onClick={()=>removeItem('accessories',i)}>✕</button></td>
                          </tr>
                        ))}</tbody>
                      </table>
                    ):(
                      <table style={{width:'100%',borderCollapse:'collapse',fontSize:11}}>
                        <thead><tr><th style={th}>Particulars</th><th style={th}>W(in)</th><th style={th}>H(in)</th><th style={th}>Nos</th><th style={th}>Area sft</th><th style={th}>Type</th><th style={th}>Rate(₹)</th><th style={th}>Total(₹)</th><th style={th}>Remarks</th><th style={th}></th></tr></thead>
                        <tbody>{activeRoomData.items.map((it,i)=>{
                          const area=calcItemArea(it); const tot=calcItemTotal(it);
                          return (
                            <tr key={i} style={{background:i%2===1?'#FAFAFA':'#fff'}}>
                              <td style={td}><input className="cell-input" value={it.name} onChange={e=>updateItem(activeRoom,i,'name',e.target.value)}/></td>
                              <td style={td}>{it.type!=='FIXED'&&<input type="text" inputMode="numeric" className="cell-input num" value={it.width} onChange={e=>updateItem(activeRoom,i,'width',+e.target.value)}/>}</td>
                              <td style={td}>{it.type!=='FIXED'&&<input type="text" inputMode="numeric" className="cell-input num" value={it.height} onChange={e=>updateItem(activeRoom,i,'height',+e.target.value)}/>}</td>
                              <td style={td}><input type="text" inputMode="numeric" className="cell-input num" value={it.nos} onChange={e=>updateItem(activeRoom,i,'nos',+e.target.value)}/></td>
                              <td style={{...td,textAlign:'center',color:'#888'}}>{area||'—'}</td>
                              <td style={td}><select className="cell-select" value={it.type} onChange={e=>updateItem(activeRoom,i,'type',e.target.value)}>{['BOX','FRAME','PANELLING','GLASS','FIXED'].map(t=><option key={t}>{t}</option>)}</select></td>
                              <td style={td}><input type="text" inputMode="numeric" className="cell-input num" value={it.unitCost} onChange={e=>updateItem(activeRoom,i,'unitCost',+e.target.value)}/></td>
                              <td style={{...td,color:'#E8471C',fontWeight:700,textAlign:'right'}}>₹{tot.toLocaleString('en-IN')}</td>
                              <td style={td}><input className="cell-input" value={it.remarks} onChange={e=>updateItem(activeRoom,i,'remarks',e.target.value)}/></td>
                              <td style={td}><button type="button" className="btn-remove" onClick={()=>removeItem(activeRoom,i)}>✕</button></td>
                            </tr>
                          );
                        })}</tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
            {Object.entries(sections).map(([sk,sec])=>{
              const meta=SECTION_META[sk]||{label:sk,color:'#888',bg:'#F5F5F5'};
              const total=sectionTotals[sk]||0;
              return (
                <div key={sk} className="edit-section">
                  <div className="edit-section-title" style={{color:meta.color}}>
                    {sec.badge||meta.label} — <span style={{fontSize:13,color:'#E8471C'}}>₹{total.toLocaleString('en-IN')}</span>
                    <button type="button" className="btn-add-item" style={{marginLeft:'auto',fontSize:12}} onClick={()=>addSecRow(sk)}>+ Add Row</button>
                  </div>
                  <div style={{overflowX:'auto'}}>
                    <table style={{width:'100%',borderCollapse:'collapse',fontSize:11}}>
                      <thead><tr><th style={th}>Particulars</th><th style={th}>W(in)</th><th style={th}>H(in)</th><th style={th}>Nos</th><th style={th}>Area sft</th><th style={th}>Type</th><th style={th}>Rate(₹)</th><th style={th}>Total(₹)</th><th style={th}>Remarks</th><th style={th}></th></tr></thead>
                      <tbody>{sec.items.map((it,i)=>{
                        const area=calcItemArea(it); const tot=calcItemTotal(it);
                        return (
                          <tr key={i} style={{background:i%2===1?'#FAFAFA':'#fff'}}>
                            <td style={td}><input className="cell-input" value={it.name} onChange={e=>updateSec(sk,i,'name',e.target.value)}/></td>
                            <td style={td}>{it.type!=='FIXED'&&<input type="text" inputMode="numeric" className="cell-input num" value={it.width} onChange={e=>updateSec(sk,i,'width',+e.target.value)}/>}</td>
                            <td style={td}>{it.type!=='FIXED'&&<input type="text" inputMode="numeric" className="cell-input num" value={it.height} onChange={e=>updateSec(sk,i,'height',+e.target.value)}/>}</td>
                            <td style={td}><input type="text" inputMode="numeric" className="cell-input num" value={it.nos} onChange={e=>updateSec(sk,i,'nos',+e.target.value)}/></td>
                            <td style={{...td,textAlign:'center',color:'#888'}}>{area||'—'}</td>
                            <td style={td}><select className="cell-select" value={it.type} onChange={e=>updateSec(sk,i,'type',e.target.value)}>{['BOX','FRAME','PANELLING','GLASS','FIXED'].map(t=><option key={t}>{t}</option>)}</select></td>
                            <td style={td}><input type="text" inputMode="numeric" className="cell-input num" value={it.unitCost} onChange={e=>updateSec(sk,i,'unitCost',+e.target.value)}/></td>
                            <td style={{...td,color:'#E8471C',fontWeight:700,textAlign:'right'}}>₹{tot.toLocaleString('en-IN')}</td>
                            <td style={td}><input className="cell-input" value={it.remarks} onChange={e=>updateSec(sk,i,'remarks',e.target.value)}/></td>
                            <td style={td}><button type="button" className="btn-remove" onClick={()=>removeSecRow(sk,i)}>✕</button></td>
                          </tr>
                        );
                      })}</tbody>
                    </table>
                  </div>
                </div>
              );
            })}
            <div className="edit-section">
              <div className="edit-section-title">📊 GST & Totals</div>
              <div className="edit-grid-3">
                <div className="edit-field"><label>GST %</label><input type="text" inputMode="numeric" value={gstPercent} onChange={e=>setGstPercent(+e.target.value)}/></div>
              </div>
              <div className="edit-totals-row">
                <div><span>Subtotal</span><strong>₹{subtotal.toLocaleString('en-IN')}</strong></div>
                <div><span>GST ({gstPercent}%)</span><strong>₹{gstAmount.toLocaleString('en-IN')}</strong></div>
                <div className="grand"><span>Grand Total</span><strong>₹{grandTotal.toLocaleString('en-IN')}</strong></div>
              </div>
            </div>
          </>}

          {/* ── T&C TAB ── */}
          {activeTab==='tc' && (
            <div className="edit-section">
              <div className="edit-section-title">📄 Terms & Conditions
                <span style={{fontSize:12,fontWeight:400,color:'#888',marginLeft:8}}>These appear in the PDF & print</span>
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:10,marginBottom:16}}>
                {tcItems.map((item,i)=>(
                  <div key={i} style={{display:'flex',alignItems:'center',gap:8,background:'#fff',border:'1px solid #E5E5E5',borderRadius:8,padding:'8px 12px'}}>
                    <span style={{fontSize:13,color:'#888',fontWeight:700,minWidth:22}}>{i+1}.</span>
                    <input
                      style={{flex:1,border:'none',outline:'none',fontSize:13,fontFamily:"'DM Sans',sans-serif",color:'#1A1A1A',background:'transparent'}}
                      value={item}
                      onChange={e=>setTcItems(prev=>prev.map((t,j)=>j===i?e.target.value:t))}
                    />
                    <button type="button" onClick={()=>setTcItems(prev=>prev.filter((_,j)=>j!==i))}
                      style={{background:'#FEE2E2',border:'none',borderRadius:6,color:'#EF4444',fontWeight:700,padding:'4px 9px',cursor:'pointer',fontSize:13,flexShrink:0}}>✕</button>
                  </div>
                ))}
              </div>
              <div style={{display:'flex',gap:10,alignItems:'center',marginTop:8}}>
                <input
                  style={{flex:1,padding:'10px 14px',border:'1.5px solid #E8471C',borderRadius:8,fontSize:13,fontFamily:"'DM Sans',sans-serif",outline:'none'}}
                  placeholder="Type new term and press Add…"
                  value={newTcItem}
                  onChange={e=>setNewTcItem(e.target.value)}
                  onKeyDown={e=>{ if(e.key==='Enter'&&newTcItem.trim()){setTcItems(p=>[...p,newTcItem.trim()]);setNewTcItem('');} }}
                />
                <button type="button"
                  onClick={()=>{if(newTcItem.trim()){setTcItems(p=>[...p,newTcItem.trim()]);setNewTcItem('');}}}
                  style={{padding:'10px 18px',background:'#E8471C',color:'#fff',border:'none',borderRadius:8,fontWeight:700,cursor:'pointer',fontSize:13,whiteSpace:'nowrap'}}>
                  + Add
                </button>
              </div>
              <p style={{fontSize:11,color:'#aaa',marginTop:8}}>Press Enter or click Add. Edit inline. Click ✕ to remove.</p>
            </div>
          )}

          {/* ── PAYMENT SCHEDULE TAB ── */}
          {activeTab==='payment' && (
            <div className="edit-section">
              <div className="edit-section-title">💳 Stage Wise Payment Schedule
                <span style={{fontSize:12,fontWeight:400,color:'#888',marginLeft:8}}>Stage names &amp; amounts shown in View / PDF / Print</span>
              </div>
              <div style={{overflowX:'auto'}}>
                <table style={{width:'100%',borderCollapse:'collapse',fontSize:12,minWidth:560}}>
                  <thead>
                    <tr>
                      <th style={{...th,width:'38%'}}>Payment Stage</th>
                      <th style={{...th,width:'28%'}}>Payment Amount (₹)</th>
                      <th style={{...th,width:'28%'}}>Notes / Remarks</th>
                      <th style={{...th,width:'6%'}}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {payStages.map((row,i)=>(
                      <tr key={i} style={{background:i%2===1?'#FAFAFA':'#fff'}}>
                        <td style={td}>
                          <input className="cell-input" value={row.stage||''}
                            onChange={e=>setPayStages(prev=>prev.map((r,j)=>j===i?{...r,stage:e.target.value}:r))}
                            placeholder={`Stage ${i+1} name…`}
                          />
                        </td>
                        <td style={td}>
                          <input type="text" inputMode="numeric" className="cell-input num"
                            value={row.amount||''}
                            onChange={e=>setPayStages(prev=>prev.map((r,j)=>j===i?{...r,amount:e.target.value}:r))}
                            placeholder="0"
                            style={{textAlign:'right',color:'#E8471C',fontWeight:row.amount?700:400}}
                          />
                        </td>
                        <td style={td}>
                          <input className="cell-input"
                            value={row.notes||''}
                            onChange={e=>setPayStages(prev=>prev.map((r,j)=>j===i?{...r,notes:e.target.value}:r))}
                            placeholder="Optional…"
                          />
                        </td>
                        <td style={td}>
                          <button type="button" className="btn-remove" onClick={()=>setPayStages(prev=>prev.filter((_,j)=>j!==i))}>✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button type="button"
                onClick={()=>setPayStages(prev=>[...prev,{stage:'',amount:'',notes:''}])}
                style={{marginTop:12,padding:'8px 18px',background:'#1A1A1A',color:'#fff',border:'none',borderRadius:8,fontWeight:700,cursor:'pointer',fontSize:13}}>
                + Add Stage
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return ReactDOM.createPortal(modalContent, document.body);
}

/* ══════════════════════════════════════════════════════════════
   MAIN LIST
══════════════════════════════════════════════════════════════ */
export default function QuotationList() {
  const navigate = useNavigate();
  const [quotations, setQuotations] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [selected,   setSelected]   = useState(null);
  const [editing,    setEditing]    = useState(null);
  const [search,     setSearch]     = useState('');

  const fetchAll = async () => {
    try { const res=await axios.get(`${API}/quotations`); setQuotations(res.data.data||[]); } catch { toast.error('Failed to fetch'); }
    setLoading(false);
  };
  useEffect(()=>{ fetchAll(); },[]);

  const handleView     = async (id) => { try { const res=await axios.get(`${API}/quotations/${id}`); setSelected(res.data.data); } catch { toast.error('Failed to load'); } };
  const handleEdit     = async (id) => { try { const res=await axios.get(`${API}/quotations/${id}`); setEditing(res.data.data);  } catch { toast.error('Failed to load'); } };
  const handleEditSaved= (freshData) => { fetchAll(); if (freshData) setSelected(freshData); };
  const handleDelete   = async (id) => { if (!window.confirm('Delete this quotation?')) return; await axios.delete(`${API}/quotations/${id}`); toast.success('Deleted'); fetchAll(); };
  const handleDownload = async (id) => {
    const res=await axios.get(`${API}/quotations/${id}`); const d=res.data.data;
    toast.loading('Generating…',{id:'dl'});
    try { const blob=await pdf(<QuotationPDF data={d}/>).toBlob(); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`Deeraj_Quotation_${d.customer_name.replace(/\s+/g,'_')}_${id}.pdf`; a.click(); URL.revokeObjectURL(url); toast.success('Downloaded!',{id:'dl'}); } catch { toast.error('Failed',{id:'dl'}); }
  };
  const handlePrint    = async (id) => { try { const res=await axios.get(`${API}/quotations/${id}`); printQuotation(res.data.data); } catch { toast.error('Failed to load'); } };

  const filtered = quotations.filter(q=>
    q.customer_name.toLowerCase().includes(search.toLowerCase())||
    (q.location||'').toLowerCase().includes(search.toLowerCase())||
    (q.mobile||'').includes(search)
  );

  return (
    <div className="list-page fade-up">
      {selected && <ViewModal data={selected} onClose={()=>setSelected(null)}/>}
      {editing  && <EditModal data={editing}  onClose={()=>setEditing(null)} onSaved={handleEditSaved}/>}

      <div className="list-header">
        <div><h1 className="page-title">All Quotations</h1><p className="page-subtitle">{quotations.length} total records</p></div>
        <div style={{display:'flex',alignItems:'center',gap:'14px',flexWrap:'wrap'}}>
          <div className="list-search-wrap">
            <svg className="search-icon" width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="6" cy="6" r="4" stroke="#888" strokeWidth="1.3"/><path d="M9.5 9.5L12 12" stroke="#888" strokeWidth="1.3" strokeLinecap="round"/></svg>
            <input className="list-search" placeholder="Search by name, location or mobile…" value={search} onChange={e=>setSearch(e.target.value)}/>
          </div>
          <button onClick={()=>navigate('/new')}
            style={{display:'flex',alignItems:'center',gap:'7px',padding:'11px 20px',background:'#E8471C',color:'#fff',border:'none',borderRadius:'10px',fontFamily:"'DM Sans',sans-serif",fontSize:'14px',fontWeight:'700',cursor:'pointer',whiteSpace:'nowrap',boxShadow:'0 4px 14px rgba(232,71,28,0.35)',transition:'all 0.2s',flexShrink:0}}
            onMouseEnter={e=>{e.currentTarget.style.background='#C73A14';e.currentTarget.style.transform='translateY(-1px)';}}
            onMouseLeave={e=>{e.currentTarget.style.background='#E8471C';e.currentTarget.style.transform='none';}}>
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M7.5 2V13M2 7.5H13" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            New Quotation
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading-state"><div className="loading-spinner"/><p>Loading quotations…</p></div>
      ) : filtered.length===0 ? (
        <div className="empty-state"><div className="empty-icon">📋</div><h3>No quotations found</h3><p>{search?'Try a different search':'Create your first quotation using the button above'}</p></div>
      ) : (
        <div className="table-card">
          <table className="list-table">
            <colgroup><col className="col-id"/><col className="col-name"/><col className="col-loc"/><col className="col-mobile"/><col className="col-total"/><col className="col-date"/><col className="col-actions"/></colgroup>
            <thead><tr><th className="col-id">QID</th><th className="col-name">Customer</th><th className="col-loc">Location</th><th className="col-mobile">Mobile</th><th className="col-total">Grand Total</th><th className="col-date">Date</th><th className="col-actions">Actions</th></tr></thead>
            <tbody>
              {filtered.map((q,idx)=>(
                <tr key={q.id} className="list-row" style={{animationDelay:`${idx*0.04}s`}}>
                  <td className="id-cell col-id" style={{fontWeight:700,color:'#E8471C'}}>#{q.quotation_id||q.id}</td>
                  <td className="name-cell col-name"><div className="name-inner"><div className="name-avatar">{q.customer_name.charAt(0).toUpperCase()}</div><span>{q.customer_name}</span></div></td>
                  <td className="loc-cell col-loc"><span className="loc-text">{q.location||'—'}</span></td>
                  <td className="phone-cell col-mobile">{q.mobile}</td>
                  <td className="total-cell col-total">₹{Number(q.grand_total).toLocaleString('en-IN')}</td>
                  <td className="date-cell col-date">{new Date(q.created_at).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</td>
                  <td className="actions-cell col-actions">
                    <div className="actions-inner">
                      <button className="tbl-btn view"     onClick={()=>handleView(q.id)}>👁 View</button>
                      <button className="tbl-btn edit"     onClick={()=>handleEdit(q.id)}>✏️ Edit</button>
                      <button className="tbl-btn download" onClick={()=>handleDownload(q.id)}>⬇ PDF</button>
                      <button className="tbl-btn print"    onClick={()=>handlePrint(q.id)}>🖨 Print</button>
                      <button className="tbl-btn delete"   onClick={()=>handleDelete(q.id)}>🗑</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mobile-cards">
            {filtered.map((q,idx)=>(
              <div key={q.id} className="mobile-card" style={{animationDelay:`${idx*0.04}s`}}>
                <div className="mc-top"><div className="mc-avatar">{q.customer_name.charAt(0).toUpperCase()}</div><div className="mc-info"><div className="mc-name">{q.customer_name}</div><div className="mc-id">QID #{q.quotation_id||q.id}</div></div><div className="mc-total">₹{Number(q.grand_total).toLocaleString('en-IN')}</div></div>
                <div className="mc-meta">{q.location&&<div className="mc-meta-item">{q.location}</div>}<div className="mc-meta-item">{q.mobile}</div><div className="mc-meta-item">{new Date(q.created_at).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</div></div>
                <div className="mc-actions">
                  <button className="tbl-btn view" onClick={()=>handleView(q.id)}>View</button>
                  <button className="tbl-btn edit" onClick={()=>handleEdit(q.id)}>Edit</button>
                  <button className="tbl-btn download" onClick={()=>handleDownload(q.id)}>PDF</button>
                  <button className="tbl-btn print" onClick={()=>handlePrint(q.id)}>Print</button>
                  <button className="tbl-btn delete" onClick={()=>handleDelete(q.id)}>🗑</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
