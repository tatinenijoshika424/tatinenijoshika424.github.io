(function(root){
"use strict";
const CATALOG=[
{id:"node",name:"Cloud Node Kit",category:"Compute",sku:"CN-01",price:48,stock:8,art:"node",desc:"A compact compute kit for the demo warehouse."},
{id:"cache",name:"Cache Module",category:"Data",sku:"CM-02",price:24,stock:12,art:"cache",desc:"A high-speed memory kit for simulated order traffic."},
{id:"relay",name:"Event Relay",category:"Messaging",sku:"ER-03",price:36,stock:6,art:"relay",desc:"A messaging relay for asynchronous workloads."}
];
class Engine{
constructor(){this.reset()}
reset(){this.clock=0;this.seq=0;this.keys=new Map();this.orders=[];this.events=[];this.offline=false;this.duplicates=0;this.rejected=0;this.inventory=Object.fromEntries(CATALOG.map(p=>[p.id,{initial:p.stock,available:p.stock,reserved:0,shipped:0}]));this.log("SYSTEM","Lab ready. Inventory initialized.","info")}
log(service,message,type="info"){this.events.unshift({clock:this.clock,service,message,type});this.events=this.events.slice(0,80)}
submit(items,key){const normalized=Object.fromEntries(Object.entries(items||{}).filter(([id,n])=>CATALOG.some(p=>p.id===id)&&Number.isInteger(n)&&n>0));
if(this.keys.has(key)){this.duplicates++;let order=this.keys.get(key);this.log("API",`Duplicate request ${key} → original ${order.id}; no stock changed.`,"warn");return{order,duplicate:true}}
if(!Object.keys(normalized).length)return{error:"Select at least one item."};
let order={id:"ORD-"+String(++this.seq).padStart(3,"0"),key,items:normalized,status:"QUEUED",attempts:0,due:this.clock+1,created:this.clock,total:Object.entries(normalized).reduce((s,[id,q])=>s+CATALOG.find(p=>p.id===id).price*q,0)};
this.orders.unshift(order);this.keys.set(key,order);
if(Object.entries(normalized).some(([id,q])=>this.inventory[id].available<q)){order.status="REJECTED";this.rejected++;this.log("INVENTORY",`${order.id} rejected: insufficient stock. No inventory reserved.`,"error");return{order}}
for(let [id,q] of Object.entries(normalized)){this.inventory[id].available-=q;this.inventory[id].reserved+=q}
this.log("API",`${order.id} accepted (idempotency key: ${key}).`,"info");this.log("INVENTORY",`${order.id}: all items reserved atomically.`,"good");this.log("QUEUE",`${order.id} enqueued for fulfillment.`,"info");return{order}}
tick(){this.clock++;for(let o of [...this.orders].reverse()){if(o.due>this.clock)continue;if(o.status==="PROCESSING"){if(this.offline){this.retry(o);continue}for(let [id,q] of Object.entries(o.items)){this.inventory[id].reserved-=q;this.inventory[id].shipped+=q}o.status="FULFILLED";this.log("WORKER",`${o.id} shipped. Reservation committed.`,"good");continue}
if(o.status!=="QUEUED"&&o.status!=="RETRYING")continue;o.attempts++;if(this.offline){this.retry(o);continue}o.status="PROCESSING";o.due=this.clock+1;this.log("WORKER",`${o.id} picked up for fulfillment (attempt ${o.attempts}).`,"info")}}
retry(o){if(o.attempts>=3){this.release(o);o.status="FAILED";this.log("DLQ",`${o.id} exhausted 3 attempts; reservation released.`,"error");return}o.status="RETRYING";o.due=this.clock+2**o.attempts;this.log("QUEUE",`${o.id} worker unavailable. Retry in ${2**o.attempts} ticks.`,"warn")}
release(o){for(let [id,q] of Object.entries(o.items)){this.inventory[id].reserved-=q;this.inventory[id].available+=q}}
cancel(id){let o=this.orders.find(v=>v.id===id);if(!o||!["QUEUED","RETRYING","PROCESSING"].includes(o.status))return false;this.release(o);o.status="CANCELLED";this.log("INVENTORY",`${id} cancelled; reservation released.`,"warn");return true}
setOffline(v){this.offline=v;this.log("WORKER",v?"Fulfillment worker is offline. Jobs will retry.":"Worker restored. Eligible queued jobs can resume.",v?"warn":"good")}
stats(){return{orders:this.orders.length,completed:this.orders.filter(o=>o.status==="FULFILLED").length,pending:this.orders.filter(o=>["QUEUED","PROCESSING","RETRYING"].includes(o.status)).length,duplicates:this.duplicates,rejected:this.rejected,failed:this.orders.filter(o=>o.status==="FAILED").length,reserved:Object.values(this.inventory).reduce((s,v)=>s+v.reserved,0),valid:Object.values(this.inventory).every(v=>v.available>=0&&v.reserved>=0&&v.shipped>=0&&v.available+v.reserved+v.shipped===v.initial)}}
}
const api={Engine,CATALOG};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FulfillmentLab=api;
})(typeof globalThis!=="undefined"?globalThis:this);
