// Kasba Kitchen API — Cloudflare Worker + D1
// Real saved orders/reservations/payments. Payment gateway stays SANDBOX
// until SSLCommerz merchant keys are added as Worker secrets.
const MENU = {
 1:["Chicken Biryani",220],2:["Beef Tehari",280],3:["Mutton Kacchi Biryani",420],
 4:["Chicken Fried Rice",240],5:["Vegetable Khichuri",150],6:["Smoky Chicken Burger",199],
 7:["Beef Cheese Burger",299],8:["Crispy Fried Chicken (2 pc)",260],9:["Chicken Shawarma",180],
 10:["Loaded French Fries",160],11:["Chicken Cheese Pizza (10 inch)",549],
 12:["Beef Pepperoni Pizza (10 inch)",699],13:["Veggie Delight Pizza (8 inch)",399],
 14:["Creamy Chicken Pasta",320],15:["Spicy Naga Pasta",340],16:["Hilsa Fish Thali",450],
 17:["Beef Bhuna Thali",380],18:["Chicken Roast Thali",330],19:["Veg Bhorta Thali",190],
 20:["Chicken Tikka Kebab",260],21:["Beef Seekh Kebab",320],22:["Chicken Wings (6 pc)",240],
 23:["Vegetable Singara (4 pc)",80],24:["Fuchka Plate",120],25:["Borhani",90],
 26:["Cold Coffee",160],27:["Mango Lassi",150],28:["Firni Cup",110],29:["Misti Doi",100],
 101:["Family Biryani Combo (4 jon)",899],102:["Burger Duo Combo (2 jon)",449],
 103:["Bangla Thali Juti Combo",749]
};
const STATUSES=["new","accepted","preparing","ready","out_for_delivery","delivered","cancelled"];
let inited=false;
const hits=new Map();
function cors(req){
  const o=req.headers.get("Origin")||"";
  const ok=o==="https://kasba-kitchen.pages.dev"||o.endsWith(".kasba-kitchen.pages.dev")||o.startsWith("http://localhost");
  return {"Access-Control-Allow-Origin":ok?o:"https://kasba-kitchen.pages.dev",
    "Access-Control-Allow-Methods":"GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type,Authorization,X-Admin-Token",
    "Access-Control-Max-Age":"86400"};
}
function json(req,data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{...cors(req),"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
}
function clean(v,max=300){return String(v??"").trim().slice(0,max);}
function phoneOk(p){return /^(\+?880|0)1[3-9]\d{8}$/.test(String(p).replace(/[\s-]/g,""));}
function normPhone(p){let d=String(p).replace(/\D/g,"");if(d.startsWith("880"))d="0"+d.slice(3);return d;}
function isAdmin(req,env){
  const t=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"")||req.headers.get("X-Admin-Token")||"";
  return !!env.ADMIN_TOKEN && t.length===env.ADMIN_TOKEN.length && t===env.ADMIN_TOKEN;
}
async function init(env){
  if(inited)return;
  const stmts=[
   `CREATE TABLE IF NOT EXISTS customers(phone TEXT PRIMARY KEY,name TEXT,loyalty_points INTEGER DEFAULT 0,total_spent INTEGER DEFAULT 0,orders_count INTEGER DEFAULT 0,created_at TEXT,updated_at TEXT)`,
   `CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,client_ref TEXT,name TEXT,phone TEXT,address TEXT,pay_method TEXT,gateway TEXT,pay_status TEXT DEFAULT 'unpaid',txn_id TEXT,subtotal INTEGER,discount INTEGER DEFAULT 0,delivery INTEGER DEFAULT 0,tip INTEGER DEFAULT 0,total INTEGER,voucher TEXT,order_type TEXT DEFAULT 'delivery',zone TEXT,table_no TEXT,scheduled_at TEXT,status TEXT DEFAULT 'new',rider TEXT,note TEXT,is_test INTEGER DEFAULT 0,created_at TEXT,updated_at TEXT)`,
   `CREATE TABLE IF NOT EXISTS order_items(order_id TEXT,item_id INTEGER,name TEXT,price INTEGER,qty INTEGER,spice TEXT)`,
   `CREATE TABLE IF NOT EXISTS reservations(id TEXT PRIMARY KEY,name TEXT,phone TEXT,date TEXT,time TEXT,guests TEXT,status TEXT DEFAULT 'pending',created_at TEXT)`,
   `CREATE TABLE IF NOT EXISTS payments(tran_id TEXT PRIMARY KEY,order_id TEXT,gateway TEXT,method TEXT,amount INTEGER,status TEXT,mode TEXT DEFAULT 'sandbox',created_at TEXT,updated_at TEXT)`,
   `CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT,channel TEXT,recipient TEXT,message TEXT,order_id TEXT,created_at TEXT)`,
   `CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT,updated_at TEXT)`
  ];
  for(const s of stmts) await env.DB.prepare(s).run();
  inited=true;
}
async function orderRow(env,id){
  const o=await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first();
  if(!o)return null;
  const items=await env.DB.prepare("SELECT item_id AS id,name,price,qty,spice FROM order_items WHERE order_id=?").bind(id).all();
  o.items=items.results; return o;
}
export default {
 async fetch(req,env){
  const url=new URL(req.url), path=url.pathname.replace(/\/+$/,"")||"/";
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(req)});
  // basic rate limit: 120 req/min/IP
  const ip=req.headers.get("CF-Connecting-IP")||"unknown", now=Date.now();
  const h=(hits.get(ip)||[]).filter(t=>now-t<60000); h.push(now); hits.set(ip,h);
  if(h.length>120)return json(req,{ok:false,error:"rate_limited"},429);
  try{
   await init(env);
   if(path==="/api/health")return json(req,{ok:true,service:"kasba-kitchen-api",database:"d1",paymentMode:env.SSLCOMMERZ_STORE_ID?"live-configured":"sandbox",time:new Date().toISOString()});
   if(path==="/api/menu"&&req.method==="GET")
     return json(req,{ok:true,items:Object.entries(MENU).map(([id,v])=>({id:+id,name:v[0],price:v[1]}))});
   if(path==="/api/settings"&&req.method==="GET"){
     const rows=await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('whatsapp_number','facebook_page','messenger_username','analytics_id')").all();
     const s={whatsapp_number:"",facebook_page:"",messenger_username:"",analytics_id:""};
     for(const r of rows.results)s[r.key]=r.value;
     return json(req,{ok:true,settings:s});
   }
   if(path==="/api/orders"&&req.method==="POST"){
     const b=await req.json().catch(()=>null); if(!b)return json(req,{ok:false,error:"bad_json"},400);
     const name=clean(b.name,80), phone=normPhone(b.phone||""), address=clean(b.address,300);
     if(!name||!phoneOk(phone))return json(req,{ok:false,error:"name_and_valid_bd_phone_required"},400);
     if(!Array.isArray(b.items)||!b.items.length||b.items.length>50)return json(req,{ok:false,error:"items_required"},400);
     let subtotal=0; const items=[];
     for(const it of b.items){
       const m=MENU[+it.id]; const qty=Math.min(50,Math.max(1,parseInt(it.qty)||0));
       if(!m||!qty)return json(req,{ok:false,error:"unknown_item_"+it.id},400);
       subtotal+=m[1]*qty; items.push({id:+it.id,name:m[0],price:m[1],qty,spice:clean(it.spice,30)});
     }
     const discount=Math.min(subtotal,Math.max(0,parseInt(b.discount)||0));
     const delivery=Math.min(500,Math.max(0,parseInt(b.delivery)||0));
     const tip=Math.min(2000,Math.max(0,parseInt(b.tip)||0));
     const total=subtotal-discount+delivery+tip;
     const id="KK-"+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,6).toUpperCase();
     const ts=new Date().toISOString();
     await env.DB.prepare(`INSERT INTO orders(id,client_ref,name,phone,address,pay_method,gateway,pay_status,subtotal,discount,delivery,tip,total,voucher,order_type,zone,table_no,scheduled_at,status,note,is_test,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'new',?,?,?,?)`)
       .bind(id,clean(b.client_ref,40),name,phone,address,clean(b.pay_method||b.pay||"COD",60),clean(b.gateway||"cod",30),
        ["paid","failed","refunded"].includes(b.pay_status)?b.pay_status:"unpaid",
        subtotal,discount,delivery,tip,total,clean(b.voucher,30),clean(b.order_type||"delivery",20),
        clean(b.zone,80),clean(b.table_no,20),clean(b.scheduled_at,40),clean(b.note,300),b.is_test?1:0,ts,ts).run();
     for(const it of items)
       await env.DB.prepare("INSERT INTO order_items(order_id,item_id,name,price,qty,spice) VALUES(?,?,?,?,?,?)")
         .bind(id,it.id,it.name,it.price,it.qty,it.spice).run();
     const pts=Math.floor(total/10);
     await env.DB.prepare(`INSERT INTO customers(phone,name,loyalty_points,total_spent,orders_count,created_at,updated_at) VALUES(?,?,?,?,1,?,?)
       ON CONFLICT(phone) DO UPDATE SET name=excluded.name,loyalty_points=loyalty_points+excluded.loyalty_points,total_spent=total_spent+excluded.total_spent,orders_count=orders_count+1,updated_at=excluded.updated_at`)
       .bind(phone,name,pts,total,ts,ts).run();
     await env.DB.prepare("INSERT INTO notifications(channel,recipient,message,order_id,created_at) VALUES('system',?,?,?,?)")
       .bind(phone,`Order ${id} received. Total ৳${total}.`,id,ts).run();
     return json(req,{ok:true,order:await orderRow(env,id),loyalty_points_earned:pts},201);
   }
   const mOrder=path.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
   if(mOrder&&req.method==="GET"){
     const o=await orderRow(env,mOrder[1]);
     return o?json(req,{ok:true,order:o}):json(req,{ok:false,error:"not_found"},404);
   }
   if(path==="/api/orders"&&req.method==="GET"){
     const phone=normPhone(url.searchParams.get("phone")||"");
     if(!phoneOk(phone))return json(req,{ok:false,error:"valid_phone_required"},400);
     const rows=await env.DB.prepare("SELECT id FROM orders WHERE phone=? ORDER BY created_at DESC LIMIT 20").bind(phone).all();
     const orders=[]; for(const r of rows.results)orders.push(await orderRow(env,r.id));
     return json(req,{ok:true,orders});
   }
   if(path==="/api/reservations"&&req.method==="POST"){
     const b=await req.json().catch(()=>null); if(!b)return json(req,{ok:false,error:"bad_json"},400);
     const name=clean(b.name,80),phone=normPhone(b.phone||""),date=clean(b.date,20);
     if(!name||!phoneOk(phone)||!/^\d{4}-\d{2}-\d{2}$/.test(date))return json(req,{ok:false,error:"name_phone_date_required"},400);
     const id="RSV-"+Date.now().toString(36).toUpperCase();
     await env.DB.prepare("INSERT INTO reservations(id,name,phone,date,time,guests,status,created_at) VALUES(?,?,?,?,?,?,'pending',?)")
       .bind(id,name,phone,date,clean(b.time||"19:00",10),clean(b.guests||"4",10),new Date().toISOString()).run();
     return json(req,{ok:true,reservation:{id,name,phone,date,time:clean(b.time||"19:00",10),guests:clean(b.guests||"4",10),status:"pending"}},201);
   }
   if(path==="/api/payments/callback"&&req.method==="POST"){
     const b=await req.json().catch(()=>null); if(!b)return json(req,{ok:false,error:"bad_json"},400);
     const tran=clean(b.tran_id||b.txn_id,80), orderId=clean(b.order_id,40);
     const status=["success","failed","cancelled"].includes(b.status)?b.status:"failed";
     if(!tran||!orderId)return json(req,{ok:false,error:"tran_id_and_order_id_required"},400);
     const existing=await env.DB.prepare("SELECT * FROM payments WHERE tran_id=?").bind(tran).first();
     if(existing)return json(req,{ok:true,idempotent:true,payment:existing});
     const o=await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(orderId).first();
     if(!o)return json(req,{ok:false,error:"order_not_found"},404);
     const amount=parseInt(b.amount)||o.total;
     if(amount!==o.total)return json(req,{ok:false,error:"amount_mismatch",expected:o.total},400);
     const ts=new Date().toISOString();
     // Sandbox only: live SSLCommerz must be verified server-to-server with
     // val_id via the Validation API before marking paid (keys not set yet).
     await env.DB.prepare("INSERT INTO payments(tran_id,order_id,gateway,method,amount,status,mode,created_at,updated_at) VALUES(?,?,?,?,?,?,'sandbox',?,?)")
       .bind(tran,orderId,clean(b.gateway,30),clean(b.method,60),amount,status,ts,ts).run();
     const payStatus=status==="success"?"paid":status;
     await env.DB.prepare("UPDATE orders SET pay_status=?,txn_id=?,gateway=?,updated_at=? WHERE id=?")
       .bind(payStatus,tran,clean(b.gateway,30),ts,orderId).run();
     return json(req,{ok:true,payment:{tran_id:tran,order_id:orderId,amount,status,mode:"sandbox"}});
   }
   // ---- admin (token) ----
   if(path.startsWith("/api/admin/")){
     if(!isAdmin(req,env))return json(req,{ok:false,error:"admin_token_required"},401);
     if(path==="/api/admin/orders"&&req.method==="GET"){
       const rows=await env.DB.prepare("SELECT id FROM orders ORDER BY created_at DESC LIMIT 100").all();
       const orders=[]; for(const r of rows.results)orders.push(await orderRow(env,r.id));
       const res=await env.DB.prepare("SELECT * FROM reservations ORDER BY created_at DESC LIMIT 50").all();
       const pay=await env.DB.prepare("SELECT * FROM payments ORDER BY created_at DESC LIMIT 50").all();
       return json(req,{ok:true,orders,reservations:res.results,payments:pay.results});
     }
     const mAdmin=path.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)$/);
     if(mAdmin&&req.method==="PATCH"){
       const b=await req.json().catch(()=>({}));
       const o=await orderRow(env,mAdmin[1]); if(!o)return json(req,{ok:false,error:"not_found"},404);
       const status=STATUSES.includes(b.status)?b.status:o.status;
       const rider=b.rider!==undefined?clean(b.rider,80):o.rider;
       let payStatus=o.pay_status;
       if(status==="delivered"&&payStatus==="unpaid")payStatus="paid";
       await env.DB.prepare("UPDATE orders SET status=?,rider=?,pay_status=?,updated_at=? WHERE id=?")
         .bind(status,rider,payStatus,new Date().toISOString(),mAdmin[1]).run();
       return json(req,{ok:true,order:await orderRow(env,mAdmin[1])});
     }
     if(mAdmin&&req.method==="DELETE"){
       await env.DB.prepare("DELETE FROM order_items WHERE order_id=?").bind(mAdmin[1]).run();
       await env.DB.prepare("DELETE FROM payments WHERE order_id=?").bind(mAdmin[1]).run();
       const r=await env.DB.prepare("DELETE FROM orders WHERE id=?").bind(mAdmin[1]).run();
       return json(req,{ok:true,deleted:r.meta.changes});
     }
     if(path==="/api/admin/settings"&&req.method==="PUT"){
       const b=await req.json().catch(()=>({}));
       const allowed=["whatsapp_number","facebook_page","messenger_username","analytics_id"];
       for(const k of allowed)if(b[k]!==undefined)
         await env.DB.prepare("INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at")
           .bind(k,clean(b[k],120),new Date().toISOString()).run();
       return json(req,{ok:true});
     }
   }
   return json(req,{ok:false,error:"not_found",path},404);
  }catch(e){ return json(req,{ok:false,error:"server_error",detail:String(e).slice(0,200)},500); }
 }
};
