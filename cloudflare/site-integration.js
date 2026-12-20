/* ===== REAL BACKEND WIRING (Cloudflare Worker + D1) =====
   Order/reservation server-e save hoy. API na cholle local fallback. */
(function(){
"use strict";
var API="https://kasba-kitchen-api.kasbakitchen.workers.dev";
window.KK_API=API;
function apiFetch(path,opts){
  opts=opts||{};opts.headers=Object.assign({"Content-Type":"application/json"},opts.headers||{});
  return fetch(API+path,opts).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j;});});
}
window.kkApi=apiFetch;
/* server settings: WhatsApp / Facebook / Messenger / Analytics */
apiFetch("/api/settings").then(function(j){
  var s=j.settings||{};window.KK_SETTINGS=s;
  if(s.whatsapp_number&&typeof waNumber!=="undefined"&&!waNumber){
    waNumber=s.whatsapp_number.replace(/\D/g,"");
    if(typeof updateWaOrderBtn==="function")updateWaOrderBtn();
    if(typeof renderWaSettings==="function")renderWaSettings();
  }
  if(s.analytics_id){ /* Cloudflare Web Analytics beacon, token Admin theke bosalei cholbe */
    var sc=document.createElement("script");sc.defer=true;
    sc.src="https://static.cloudflareinsights.com/beacon.min.js";
    sc.setAttribute("data-cf-beacon",JSON.stringify({token:s.analytics_id}));
    document.head.appendChild(sc);
  }
}).catch(function(){});
/* order -> server */
var _createOrder=createOrder;
createOrder=function(name,phone,addr,pay,paid,opts){
  var o=_createOrder(name,phone,addr,pay,paid,opts);
  o._apiPromise=apiFetch("/api/orders",{method:"POST",body:JSON.stringify({
    client_ref:o.id,name:o.name,phone:o.phone,address:o.addr,pay_method:o.pay,gateway:o.gateway||"cod",
    pay_status:o.payStatus,items:o.items,discount:(o.discount||0)+(o.loyaltyDiscount||0),
    delivery:o.delivery,tip:o.tip||0,voucher:o.voucher,order_type:o.orderType,zone:o.zone,
    table_no:o.tableNo,scheduled_at:o.scheduledAt
  })}).then(function(j){
    o.serverId=j.order.id;
    toast("☁️ Order server-e save hoyeche — Server ID: "+o.serverId);
    var el=document.getElementById("coOk");
    if(el&&el.innerHTML.indexOf(o.id)>-1)
      el.innerHTML+='<div class="demo-note" style="margin-top:10px">☁️ <b>Server-e save hoyeche.</b> Tracking ID: <b>'+o.serverId+'</b> — ei ID ba mobile number diye jekono device theke track korte parba.</div>';
    if(o._pendingPayment)postPayment(o,o._pendingPayment);
    return j;
  }).catch(function(){
    toast("⚠️ Server-e save hoyni (internet/API problem) — order ekhon ei browser-ei ache");
    return null;
  });
  return o;
};
function postPayment(o,p){
  return apiFetch("/api/payments/callback",{method:"POST",body:JSON.stringify({
    tran_id:p.txnId,order_id:o.serverId,gateway:p.gateway,method:p.method,amount:o.total,status:p.status
  })}).catch(function(){});
}
/* gateway payment result -> server */
if(typeof applyPaymentResult==="function"){
  var _apply=applyPaymentResult;
  applyPaymentResult=function(order,gwId,method,status){
    var txn=_apply(order,gwId,method,status);
    var p={txnId:txn.id,gateway:gwId,method:method,status:status};
    if(order.serverId)postPayment(order,p);else order._pendingPayment=p;
    return txn;
  };
}
/* tracking: server first for KK- id / phone, local fallback */
var _searchTrack=searchTrack;
searchTrack=function(q){
  q=(q||document.getElementById("trackInp").value||"").trim();
  if(!q){_searchTrack(q);return;}
  var isId=/^KK-/i.test(q), digits=q.replace(/\D/g,"");
  var local=orders.some(function(o){return o.id.toLowerCase()===q.toLowerCase();});
  if(local&&!isId){_searchTrack(q);return;}
  var url=isId?"/api/orders/"+encodeURIComponent(q.toUpperCase()):"/api/orders?phone="+encodeURIComponent(digits);
  apiFetch(url).then(function(j){
    var list=j.order?[j.order]:(j.orders||[]);
    if(!list.length)throw new Error("not_found");
    document.getElementById("trackMsg")&&(document.getElementById("trackMsg").textContent="");
    document.getElementById("trackResult").innerHTML=list.map(function(o){
      var items=(o.items||[]).map(function(i){return esc(i.name)+" × "+i.qty;}).join(", ");
      return '<div class="panel" style="box-shadow:none"><div class="ordercard"><div class="top"><span class="oid">'+esc(o.id)+'</span> '+statusBadge(o.status)+'</div>'+
      "<div>"+items+"</div>"+
      '<div class="meta">👤 '+esc(o.name)+" • 📍 "+esc(o.address||"")+"</div>"+
      '<div class="meta">💰 Total <b>'+tk(o.total)+"</b> • "+esc(o.pay_method||"")+" • Payment: <b>"+esc(o.pay_status)+"</b>"+
      (o.txn_id?" • 🧾 "+esc(o.txn_id):"")+(o.rider?" • 🛵 "+esc(o.rider):"")+"</div>"+
      '<div class="meta">☁️ Server theke live status • '+esc((o.created_at||"").replace("T"," ").slice(0,16))+"</div></div></div>";
    }).join("");
    toast("☁️ Server theke order status esheche");
  }).catch(function(){_searchTrack(q);});
};
/* reservation -> server */
var resForm=document.getElementById("resForm");
if(resForm)resForm.addEventListener("submit",function(){
  var r=reservations&&reservations[0];
  if(!r||r.demo||r.serverId)return;
  apiFetch("/api/reservations",{method:"POST",body:JSON.stringify(r)}).then(function(j){
    r.serverId=j.reservation.id;
    toast("☁️ Reservation server-e save hoyeche: "+r.serverId);
  }).catch(function(){toast("⚠️ Reservation server-e save hoyni — browser-e ache");});
});
/* Facebook share + Messenger + copy link bar */
function shareBar(){
  var hero=document.querySelector(".offers");if(!hero||document.getElementById("kkShare"))return;
  var d=document.createElement("div");d.id="kkShare";d.className="offers";d.style.marginTop="10px";
  var u=encodeURIComponent("https://kasba-kitchen.pages.dev/");
  d.innerHTML='<a class="offer" style="text-decoration:none" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u='+u+'"><b>📘 Facebook-e Share Koro</b><span>kasba-kitchen.pages.dev</span></a>'+
   '<button class="offer" type="button" id="kkMessenger" style="cursor:pointer;text-align:left"><b>💬 Messenger-e Chat</b><span>Facebook Page username bosale khulbe</span></button>'+
   '<button class="offer" type="button" id="kkCopy" style="cursor:pointer;text-align:left"><b>🔗 Website Link Copy Koro</b><span>kasba-kitchen.pages.dev</span></button>';
  hero.parentNode.insertBefore(d,hero.nextSibling);
  document.getElementById("kkCopy").onclick=function(){
    if(navigator.clipboard)navigator.clipboard.writeText("https://kasba-kitchen.pages.dev/");
    toast("🔗 Link copy hoyeche: kasba-kitchen.pages.dev");
  };
  document.getElementById("kkMessenger").onclick=function(){
    var s=window.KK_SETTINGS||{};
    if(s.messenger_username)window.open("https://m.me/"+encodeURIComponent(s.messenger_username),"_blank");
    else toast("💬 Age Admin Panel → Server Settings-e Facebook Page username bosao");
  };
}
/* Admin: server orders + settings panel */
function adminPanel(){
  var view=document.getElementById("view-admin");if(!view||document.getElementById("kkServerPanel"))return;
  var p=document.createElement("div");p.className="panel";p.id="kkServerPanel";
  p.innerHTML="<h3>☁️ Server Orders (Real Database — Cloudflare D1)</h3>"+
   '<p class="meta">Shob customer-er order ekhane ashbe. Admin token diye load koro — token Muse-er kache secure-e rakha ache, chaile Muse theke nao. Token ei browser-ei save thakbe.</p>'+
   '<div class="field"><label>Admin Token</label><input id="kkAdminToken" type="password" placeholder="Admin token bosao" autocomplete="off"></div>'+
   '<button class="btn green" id="kkLoadOrders">☁️ Server Order Load Koro</button> '+
   '<span class="meta" id="kkServerMsg"></span><div id="kkServerOrders" style="margin-top:12px"></div>'+
   "<h4 style='margin:18px 0 8px'>🌐 Server Settings (WhatsApp / Facebook / Analytics)</h4>"+
   '<div class="field"><label>WhatsApp Number (+880)</label><input id="kkSetWa" placeholder="+8801XXXXXXXXX"></div>'+
   '<div class="field"><label>Facebook Page Username</label><input id="kkSetFb" placeholder="e.g. kasbakitchen"></div>'+
   '<div class="field"><label>Messenger Username (m.me/…)</label><input id="kkSetMsg" placeholder="e.g. kasbakitchen"></div>'+
   '<div class="field"><label>Cloudflare Analytics Token (optional)</label><input id="kkSetAn" placeholder="Analytics token"></div>'+
   '<button class="btn" id="kkSaveSettings">💾 Server Settings Save Koro</button>';
  view.insertBefore(p,view.children[1]||null);
  var tok=document.getElementById("kkAdminToken");
  tok.value=localStorage.getItem("kk_admin_token")||"";
  tok.addEventListener("change",function(){localStorage.setItem("kk_admin_token",tok.value.trim());});
  function auth(){return {"Authorization":"Bearer "+tok.value.trim()};}
  document.getElementById("kkLoadOrders").onclick=function(){
    if(!tok.value.trim()){toast("Age admin token bosao");return;}
    localStorage.setItem("kk_admin_token",tok.value.trim());
    document.getElementById("kkServerMsg").textContent="Load hocche…";
    apiFetch("/api/admin/orders",{headers:auth()}).then(function(j){
      document.getElementById("kkServerMsg").textContent="✅ "+j.orders.length+" server order, "+j.reservations.length+" reservation, "+j.payments.length+" payment";
      document.getElementById("kkServerOrders").innerHTML=j.orders.map(function(o){
        var opts=FLOW.concat(["cancelled"]).map(function(s){
          return '<option value="'+s+'"'+(o.status===s?" selected":"")+">"+STATUS[s]+"</option>";}).join("");
        var items=(o.items||[]).map(function(i){return esc(i.name)+" × "+i.qty;}).join(", ");
        return '<div class="ordercard"><div class="top"><span class="oid">'+esc(o.id)+"</span> "+statusBadge(o.status)+(o.is_test?' <span class="tag">TEST</span>':"")+"</div>"+
         "<div>"+items+"</div>"+
         '<div class="meta">👤 '+esc(o.name)+" • 📞 "+esc(o.phone)+" • 📍 "+esc(o.address||"")+"</div>"+
         '<div class="meta">💰 <b>'+tk(o.total)+"</b> • "+esc(o.pay_method||"")+" • "+esc(o.pay_status)+"</div>"+
         '<div class="actions"><label style="margin:0">Status:</label><select data-kk-status="'+esc(o.id)+'">'+opts+"</select></div></div>";
      }).join("")||'<div class="empty">Server-e kono order nai</div>';
      document.querySelectorAll("[data-kk-status]").forEach(function(sel){
        sel.addEventListener("change",function(){
          apiFetch("/api/admin/orders/"+sel.getAttribute("data-kk-status"),
            {method:"PATCH",headers:auth(),body:JSON.stringify({status:sel.value})})
            .then(function(){toast("☁️ Server order status update hoyeche: "+sel.value);})
            .catch(function(){toast("⚠️ Status update hoyni — token check koro");});
        });
      });
    }).catch(function(){document.getElementById("kkServerMsg").textContent="❌ Load hoyni — admin token vul hote pare";});
  };
  document.getElementById("kkSaveSettings").onclick=function(){
    if(!tok.value.trim()){toast("Age admin token bosao");return;}
    var body={
      whatsapp_number:document.getElementById("kkSetWa").value.trim(),
      facebook_page:document.getElementById("kkSetFb").value.trim().replace(/^@/,""),
      messenger_username:document.getElementById("kkSetMsg").value.trim().replace(/^@/,""),
      analytics_id:document.getElementById("kkSetAn").value.trim()};
    apiFetch("/api/admin/settings",{method:"PUT",headers:auth(),body:JSON.stringify(body)})
      .then(function(){
        window.KK_SETTINGS=Object.assign(window.KK_SETTINGS||{},body);
        if(body.whatsapp_number){waNumber=body.whatsapp_number.replace(/\D/g,"");updateWaOrderBtn();}
        toast("✅ Server settings save hoyeche — ekhon shob visitor-er jonno kaj korbe");
      }).catch(function(){toast("⚠️ Save hoyni — admin token check koro");});
  };
}
shareBar();adminPanel();
/* PWA service worker */
if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(function(){});
})();
