var token=localStorage.getItem('kaoyun_token')||'';
var adminRole=localStorage.getItem('kaoyun_role')||'';
var products=[];
var allOrders=[];
var allAutoShip=[];
var allAccounts=[];
var benefitRowCount=1;
var currentTags=[];
var API='/api';

document.addEventListener('DOMContentLoaded',function(){
if(token){showAdminPanel();loadData();}
document.addEventListener('keydown',function(e){
if(e.key==='Enter'&&document.getElementById('loginPage').style.display!=='none')doLogin();
});
});

async function doLogin(){
var u=document.getElementById('loginUsername').value.trim();
var p=document.getElementById('loginPassword').value;
if(!u||!p){showToast('请输入用户名和密码');return;}
try{
var res=await fetch(API+'/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});
var data=await res.json();
if(data.code===200){
token=data.data.token;
adminRole=data.data.role;
localStorage.setItem('kaoyun_token',token);
localStorage.setItem('kaoyun_role',adminRole);
localStorage.setItem('kaoyun_profile',JSON.stringify(data.data));
showAdminPanel();loadData();
}else{showToast(data.msg);}
}catch(e){showToast('登录失败');}
}
function logout(){
if(!confirm('确定退出？'))return;
localStorage.removeItem('kaoyun_token');
localStorage.removeItem('kaoyun_role');
localStorage.removeItem('kaoyun_profile');
location.reload();
}
function showAdminPanel(){
document.getElementById('loginPage').style.display='none';
document.getElementById('adminPanel').style.display='flex';
var profile=JSON.parse(localStorage.getItem('kaoyun_profile')||'{}');
document.getElementById('adminNickname').textContent=profile.nickname||'管理员';
document.getElementById('adminAvatar').textContent=(profile.nickname||'A').charAt(0);
}
function auth(){return{Authorization:'Bearer '+token};}
async function loadData(){await Promise.all([loadStats(),loadProducts(),loadOrders(),loadAutoShip(),loadAccounts(),loadSettings()]);}

function switchPage(page){
document.querySelectorAll('.main > div[id]').forEach(function(d){d.style.display='none';});
document.querySelectorAll('.nav-item').forEach(function(n){n.classList.remove('active');});
document.getElementById('page-'+page).style.display='block';
var nav=document.querySelector('.nav-item[onclick="switchPage(\''+page+'\')"]');
if(nav)nav.classList.add('active');
var titles={dashboard:'数据面板',products:'商品管理',orders:'订单管理',autoShip:'自动发货',settings:'店铺设置',accounts:'子账号管理'};
document.getElementById('topbarTitle').textContent=titles[page]||'';
}

// 统计
async function loadStats(){
try{
var res=await fetch(API+'/admin/stats',{headers:auth()});
var d=await res.json();
if(d.code===200){
document.getElementById('statTotalOrders').textContent=d.data.totalOrders;
document.getElementById('statTotalRevenue').textContent='¥'+d.data.totalRevenue.toFixed(2);
document.getElementById('statTodayOrders').textContent=d.data.todayOrders;
document.getElementById('statTodayRevenue').textContent='¥'+d.data.todayRevenue.toFixed(2);
renderWeekChart(d.data.weekOrders||[]);
}
}catch(e){}
}
function renderWeekChart(weekData){
var c=document.getElementById('weekChart');
var days=['日','一','二','三','四','五','六'];
var today=new Date();
var html='';
for(var i=6;i>=0;i--){
var dt=new Date(today);dt.setDate(dt.getDate()-i);
var ds=dt.toISOString().slice(0,10);
var item=weekData.find(function(w){return w.date===ds;});
var cnt=item?item.count:0;
var vals=weekData.map(function(w){return w.count||0;});
vals.push(1);
var max=Math.max.apply(null,vals);
var h=cnt>0?Math.max(20,(cnt/max)*150):4;
html+='<div class="bar-item"><div class="bar" style="height:'+h+'px;"></div><div class="bar-value">'+cnt+'</div><div class="bar-label">'+(dt.getMonth()+1)+'/'+dt.getDate()+'('+days[dt.getDay()]+')</div></div>';
}
c.innerHTML=html;
}

// 商品
async function loadProducts(){
try{
var res=await fetch(API+'/admin/products',{headers:auth()});
var d=await res.json();
if(d.code===200){products=d.data;renderProducts();renderProductOptions();}
}catch(e){}
}
function renderProducts(){
var tb=document.getElementById('productsTbody');
if(!products.length){tb.innerHTML='<tr><td colspan="6" class="empty-state"><i class="fas fa-box-open"></i><p>暂无商品</p></td></tr>';return;}
var html='';
for(var i=0;i<products.length;i++){
var p=products[i];
var sb=p.status==='active'?'<span class="badge badge-gr">上架</span>':'<span class="badge badge-gy">下架</span>';
var del=adminRole==='admin'?'<button class="btn btn-sm btn-danger" onclick="deleteProduct('+p.id+')"><i class="fas fa-trash"></i></button>':'';
html+='<tr><td><div style="display:flex;align-items:center;gap:10px;"><div style="width:40px;height:40px;border-radius:6px;background:'+p.cover_color+';display:flex;align-items:center;justify-content:center;"><i class="fas fa-book" style="color:#fff;opacity:0.7;"></i></div><div><div style="font-weight:500;">'+p.title+'</div><div style="font-size:12px;color:var(--t3);">'+(p.subtitle||'')+'</div></div></div></td><td><span style="color:var(--p);font-weight:600;">¥'+p.price+'</span>'+(p.original_price?'<br><span style="color:var(--t3);font-size:12px;text-decoration:line-through;">¥'+p.original_price+'</span>':'')+'</td><td>'+p.stock+'</td><td>'+sb+'</td><td>'+p.sort_order+'</td><td><button class="btn btn-sm btn-d" onclick="editProduct('+p.id+')"><i class="fas fa-edit"></i></button> '+del+'</td></tr>';
}
tb.innerHTML=html;
}
function renderProductOptions(){
var sel=document.getElementById('autoShipProduct');
if(!sel)return;
var html='<option value="">通用规则（所有商品）</option>';
for(var i=0;i<products.length;i++){html+='<option value="'+products[i].id+'">'+products[i].title+'</option>';}
sel.innerHTML=html;
}
function openProductModal(id){
document.getElementById('productId').value='';
document.getElementById('productModalTitle').textContent='添加商品';
document.getElementById('productTitle').value='';
document.getElementById('productSubtitle').value='';
document.getElementById('productPrice').value='';
document.getElementById('productOriginalPrice').value='';
document.getElementById('productStock').value='999';
document.getElementById('productSort').value='0';
document.getElementById('productCoverColor').value='#FF6B35';
document.getElementById('productColorPreview').value='#FF6B35';
document.getElementById('productStatus').value='active';
currentTags=[];
benefitRowCount=1;
document.getElementById('tagsWrap').innerHTML='<input type="text" id="tagInput" placeholder="输入后回车添加标签" style="border:none;outline:none;flex:1;min-width:100px;font-size:13px;">';
document.getElementById('benefitsWrap').innerHTML='<input type="text" class="form-input" id="benefit0" placeholder="如：📚 27公共课全年" style="margin-bottom:8px;">';
setupTagInput();
renderProductOptions();
if(id){
var p=products.find(function(x){return x.id===id;});
if(p){
document.getElementById('productId').value=p.id;
document.getElementById('productModalTitle').textContent='编辑商品';
document.getElementById('productTitle').value=p.title;
document.getElementById('productSubtitle').value=p.subtitle||'';
document.getElementById('productPrice').value=p.price;
document.getElementById('productOriginalPrice').value=p.original_price||'';
document.getElementById('productStock').value=p.stock;
document.getElementById('productSort').value=p.sort_order;
document.getElementById('productCoverColor').value=p.cover_color;
document.getElementById('productColorPreview').value=p.cover_color;
document.getElementById('productStatus').value=p.status;
currentTags=(p.tags||[]).slice();
renderTagChips();
benefitRowCount=1;
var wrap=document.getElementById('benefitsWrap');
wrap.innerHTML='';
var bens=p.benefits||[];
if(bens.length===0)bens=[''];
for(var j=0;j<bens.length;j++){
var inp=document.createElement('input');
inp.type='text';inp.className='form-input';inp.id='benefit'+j;inp.value=bens[j];inp.placeholder='如：📚 27公共课全年';inp.style.marginBottom='8px';
wrap.appendChild(inp);
benefitRowCount=j+1;
}
}
}
document.getElementById('productModal').classList.add('show');
}
function renderTagChips(){
var wrap=document.getElementById('tagsWrap');
var html='';
for(var i=0;i<currentTags.length;i++){html+='<span class="tag-chip">'+currentTags[i]+' <i class="fas fa-times" onclick="removeTag('+i+')"></i></span>';}
html+='<input type="text" id="tagInput" placeholder="输入后回车" style="border:none;outline:none;flex:1;min-width:100px;font-size:13px;">';
wrap.innerHTML=html;
document.getElementById('tagInput').focus();
}
function removeTag(i){currentTags.splice(i,1);renderTagChips();}
function setupTagInput(){
var inp=document.getElementById('tagInput');
if(!inp)return;
inp.addEventListener('keydown',function(e){
if(e.key==='Enter'){e.preventDefault();var v=e.target.value.trim();if(v&&currentTags.indexOf(v)===-1){currentTags.push(v);renderTagChips();}}
});
}
function addBenefitRow(){
var wrap=document.getElementById('benefitsWrap');
var inp=document.createElement('input');
inp.type='text';inp.className='form-input';inp.id='benefit'+benefitRowCount;inp.placeholder='如：📚 27公共课全年';inp.style.marginBottom='8px';
wrap.appendChild(inp);
benefitRowCount++;
}
function closeProductModal(){document.getElementById('productModal').classList.remove('show');}
function editProduct(id){openProductModal(id);}
async function saveProduct(){
var title=document.getElementById('productTitle').value.trim();
var price=parseFloat(document.getElementById('productPrice').value);
if(!title||isNaN(price)){showToast('请填写商品名称和价格');return;}
var benefits=[];
for(var i=0;i<benefitRowCount;i++){var v=document.getElementById('benefit'+i);if(v&&v.value.trim())benefits.push(v.value.trim());}
var body={title:title,subtitle:document.getElementById('productSubtitle').value.trim(),cover_color:document.getElementById('productCoverColor').value,tags:currentTags,benefits:benefits,price:price,original_price:parseFloat(document.getElementById('productOriginalPrice').value)||null,stock:parseInt(document.getElementById('productStock').value)||999,sort_order:parseInt(document.getElementById('productSort').value)||0,status:document.getElementById('productStatus').value};
var id=document.getElementById('productId').value;
if(id)body.id=parseInt(id);
try{
var res=await fetch(API+'/admin/products',{method:'POST',headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify(body)});
var d=await res.json();
if(d.code===200){closeProductModal();loadProducts();showToast('保存成功');}else{showToast(d.msg);}
}catch(e){showToast('保存失败');}
}
async function deleteProduct(id){
if(!confirm('确定删除该商品？'))return;
try{
var res=await fetch(API+'/admin/products/'+id,{method:'DELETE',headers:auth()});
var d=await res.json();
if(d.code===200){loadProducts();showToast('删除成功');}else{showToast(d.msg);}
}catch(e){showToast('删除失败');}
}

// 订单
async function loadOrders(){
try{
var res=await fetch(API+'/admin/orders',{headers:auth()});
var d=await res.json();
if(d.code===200){allOrders=d.data.orders||[];renderOrders();}
}catch(e){}
}
function renderOrders(){
var tb=document.getElementById('ordersTbody');
var sm={pending:['待支付','badge-yl'],paid:['已支付','badge-or'],shipped:['已发货','badge-gr'],completed:['已完成','badge-gy'],refunded:['已退款','badge-gy']};
if(!allOrders.length){tb.innerHTML='<tr><td colspan="6" class="empty-state"><i class="fas fa-receipt"></i><p>暂无订单</p></td></tr>';return;}
var html='';
for(var i=0;i<allOrders.length;i++){
var o=allOrders[i];
var s=sm[o.status]||[o.status,'badge-gy'];
var btn=o.status==='paid'?'<button class="btn btn-sm btn-s" onclick="openShipModal('+o.id+')"><i class="fas fa-paper-plane"></i></button>':'<button class="btn btn-sm btn-d" onclick="viewShipContent(\''+escapeHtml(o.ship_content||'')+'\')"><i class="fas fa-eye"></i></button>';
html+='<tr><td><span style="font-size:12px;color:var(--t3);">'+o.order_no+'</span></td><td>'+(o.product_title||'-')+'</td><td><span style="color:var(--p);font-weight:600;">¥'+(o.total_fee||0).toFixed(2)+'</span></td><td><span class="badge '+s[1]+'">'+s[0]+'</span></td><td><span style="font-size:12px;color:var(--t3);">'+(o.created_at||'').slice(0,16)+'</span></td><td>'+btn+'</td></tr>';
}
tb.innerHTML=html;
}
function escapeHtml(s){return s.replace(/'/g,"\\'").replace(/\n/g,"\\n");}
function openShipModal(id){document.getElementById('shipOrderId').value=id;document.getElementById('shipContent').value='';document.getElementById('shipModal').classList.add('show');}
function closeShipModal(){document.getElementById('shipModal').classList.remove('show');}
async function confirmShip(){
var id=document.getElementById('shipOrderId').value;
var content=document.getElementById('shipContent').value.trim();
if(!content){showToast('请输入发货内容');return;}
try{
var res=await fetch(API+'/admin/orders/'+id+'/ship',{method:'POST',headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify({status:'shipped',ship_content:content})});
var d=await res.json();
if(d.code===200){closeShipModal();loadOrders();showToast('发货成功');}else{showToast(d.msg);}
}catch(e){showToast('发货失败');}
}
function viewShipContent(content){alert(content||'暂无发货内容');}

// 自动发货
async function loadAutoShip(){
try{
var res=await fetch(API+'/admin/auto-ship',{headers:auth()});
var d=await res.json();
if(d.code===200){allAutoShip=d.data||[];renderAutoShip();}
}catch(e){}
}
function renderAutoShip(){
var tb=document.getElementById('autoShipTbody');
if(!allAutoShip.length){tb.innerHTML='<tr><td colspan="3" class="empty-state"><i class="fas fa-paper-plane"></i><p>暂无发货规则</p></td></tr>';return;}
var html='';
for(var i=0;i<allAutoShip.length;i++){
var a=allAutoShip[i];
html+='<tr><td>'+(a.product_title?'<span>'+a.product_title+'</span>':'<span style="color:var(--t3);">通用</span>')+'</td><td><div style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+(a.content||'-')+'</div></td><td><button class="btn btn-sm btn-d" onclick="editAutoShip('+a.id+')"><i class="fas fa-edit"></i></button></td></tr>';
}
tb.innerHTML=html;
}
function openAutoShipModal(id){
document.getElementById('autoShipId').value='';
document.getElementById('autoShipContent').value='';
renderProductOptions();
document.getElementById('autoShipProduct').value='';
if(id){
var a=allAutoShip.find(function(x){return x.id===id;});
if(a){document.getElementById('autoShipId').value=a.id;document.getElementById('autoShipProduct').value=a.product_id||'';document.getElementById('autoShipContent').value=a.content||'';}
}
document.getElementById('autoShipModal').classList.add('show');
}
function editAutoShip(id){openAutoShipModal(id);}
function closeAutoShipModal(){document.getElementById('autoShipModal').classList.remove('show');}
async function saveAutoShip(){
var body={content:document.getElementById('autoShipContent').value.trim(),images:[]};
var pid=document.getElementById('autoShipProduct').value;
if(pid)body.product_id=parseInt(pid);
if(!body.content){showToast('请填写发货内容');return;}
try{
var res=await fetch(API+'/admin/auto-ship',{method:'POST',headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify(body)});
var d=await res.json();
if(d.code===200){closeAutoShipModal();loadAutoShip();showToast('保存成功');}else{showToast(d.msg);}
}catch(e){showToast('保存失败');}
}

// 设置
async function loadSettings(){
try{
var res=await fetch(API+'/admin/config',{headers:auth()});
var d=await res.json();
if(d.code===200){
var cfg=d.data;
if(document.getElementById('cfgShopName'))document.getElementById('cfgShopName').value=cfg.shop_name||'';
if(document.getElementById('cfgNotice'))document.getElementById('cfgNotice').value=cfg.notice||'';
if(document.getElementById('cfgWechat'))document.getElementById('cfgWechat').value=cfg.contact_wechat||'';
if(document.getElementById('cfgAutoReply'))document.getElementById('cfgAutoReply').value=cfg.auto_reply||'';
}
}catch(e){}
}
async function saveSettings(){
var body={
shop_name:document.getElementById('cfgShopName').value.trim(),
notice:document.getElementById('cfgNotice').value.trim(),
contact_wechat:document.getElementById('cfgWechat').value.trim(),
auto_reply:document.getElementById('cfgAutoReply').value.trim()
};
try{
var res=await fetch(API+'/admin/config',{method:'POST',headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify(body)});
var d=await res.json();
if(d.code===200)showToast('保存成功');else showToast(d.msg);
}catch(e){showToast('保存失败');}
}
async function changePassword(){
var oldPwd=document.getElementById('oldPassword').value;
var newPwd=document.getElementById('newPassword').value;
if(!oldPwd||!newPwd){showToast('请填写完整');return;}
if(newPwd.length<6){showToast('新密码至少6位');return;}
try{
var res=await fetch(API+'/admin/change-password',{method:'POST',headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify({oldPassword:oldPwd,newPassword:newPwd})});
var d=await res.json();
if(d.code===200){showToast('密码修改成功');document.getElementById('oldPassword').value='';document.getElementById('newPassword').value='';}else{showToast(d.msg);}
}catch(e){showToast('修改失败');}
}

// 子账号
async function loadAccounts(){
try{
var res=await fetch(API+'/admin/sub-accounts',{headers:auth()});
var d=await res.json();
if(d.code===200){allAccounts=d.data||[];renderAccounts();}
}catch(e){}
}
function renderAccounts(){
var tb=document.getElementById('accountsTbody');
var rm={admin:['管理员','badge-gr'],operator:['运营','badge-or'],customer:['客服','badge-gy']};
if(!allAccounts.length){tb.innerHTML='<tr><td colspan="5" class="empty-state"><i class="fas fa-users"></i><p>暂无子账号</p></td></tr>';return;}
var html='';
for(var i=0;i<allAccounts.length;i++){
var a=allAccounts[i];
var r=rm[a.role]||[a.role,'badge-gy'];
var del=a.id!==1?'<button class="btn btn-sm btn-d" onclick="editAccount('+a.id+')"><i class="fas fa-edit"></i></button> <button class="btn btn-sm btn-danger" onclick="deleteAccount('+a.id+')"><i class="fas fa-trash"></i></button>':'-';
html+='<tr><td>'+a.username+'</td><td>'+(a.nickname||'-')+'</td><td><span class="badge '+r[1]+'">'+r[0]+'</span></td><td><span style="font-size:12px;color:var(--t3);">'+(a.last_login?a.last_login.slice(0,16):'-')+'</span></td><td>'+del+'</td></tr>';
}
tb.innerHTML=html;
}
function openAccountModal(){
document.getElementById('accountId').value='';
document.getElementById('accountUsername').value='';
document.getElementById('accountNick').value='';
document.getElementById('accountPassword').value='';
document.getElementById('accountRole').value='operator';
document.getElementById('accountModal').classList.add('show');
}
function editAccount(id){
fetch(API+'/admin/sub-accounts',{headers:auth()}).then(function(r){return r.json();}).then(function(d){
if(d.code===200){
var a=d.data.find(function(x){return x.id===id;});
if(a){document.getElementById('accountId').value=a.id;document.getElementById('accountUsername').value=a.username;document.getElementById('accountNick').value=a.nickname||'';document.getElementById('accountRole').value=a.role;document.getElementById('accountPassword').value='';document.getElementById('accountModal').classList.add('show');}
}
});
}
function closeAccountModal(){document.getElementById('accountModal').classList.remove('show');}
async function saveAccount(){
var body={username:document.getElementById('accountUsername').value.trim(),nickname:document.getElementById('accountNick').value.trim(),role:document.getElementById('accountRole').value,password:document.getElementById('accountPassword').value};
var id=document.getElementById('accountId').value;
if(!body.username||!body.password){showToast('请填写用户名和密码');return;}
try{
var method=id?'PUT':'POST';
var url=API+'/admin/sub-accounts'+(id?'/'+id:'');
var res=await fetch(url,{method:method,headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify(body)});
var d=await res.json();
if(d.code===200){closeAccountModal();loadAccounts();showToast('保存成功');}else{showToast(d.msg);}
}catch(e){showToast('保存失败');}
}
async function deleteAccount(id){
if(!confirm('确定删除该账号？'))return;
try{
var res=await fetch(API+'/admin/sub-accounts/'+id,{method:'DELETE',headers:auth()});
var d=await res.json();
if(d.code===200){loadAccounts();showToast('删除成功');}else{showToast(d.msg);}
}catch(e){showToast('删除失败');}
}

// Toast
function showToast(msg){
var t=document.getElementById('toast');
t.textContent=msg;
t.classList.add('show');
setTimeout(function(){t.classList.remove('show');},2500);
}
</script>
</body>
</html>
