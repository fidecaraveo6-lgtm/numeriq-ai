// Limpieza diaria del Centro de Aciertos: conserva únicamente jugadas del día y aciertos históricos.
(()=>{
 'use strict';
 const STORAGE_KEY='numeriq_ai_combos_v1';
 const TIME_ZONE='America/Cancun';
 const originalGet=Storage.prototype.getItem;
 const originalSet=Storage.prototype.setItem;
 const dayKey=(date=new Date())=>{
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const v=Object.fromEntries(p.filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  return v.year+'-'+v.month+'-'+v.day;
 };
 const createdDay=value=>{
  const d=new Date(value);
  return Number.isNaN(d.getTime())?'':dayKey(d);
 };
 const compact=raw=>{
  try{
   const list=JSON.parse(raw||'[]');
   if(!Array.isArray(list))return raw;
   const today=dayKey();
   const kept=list.filter(item=>item&&(
    item.hit&&typeof item.hit==='object' ||
    createdDay(item.createdAt)===today
   ));
   return JSON.stringify(kept);
  }catch(_){return raw}
 };
 Storage.prototype.getItem=function(key){
  const value=originalGet.call(this,key);
  if(key!==STORAGE_KEY||value===null||this!==localStorage)return value;
  const cleaned=compact(value);
  if(cleaned!==value){
   try{originalSet.call(this,STORAGE_KEY,cleaned)}catch(_){}
  }
  return cleaned;
 };
 let lastDay=dayKey();
 // Si la app permanece abierta, recarga al cambiar el día local; al iniciar, el filtro
 // anterior ya habrá retirado las jugadas pendientes del día que terminó.
 window.setInterval(()=>{
  const current=dayKey();
  if(current!==lastDay){lastDay=current;window.location.reload()}
 },15000);
})();