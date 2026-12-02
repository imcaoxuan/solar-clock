import {sun,parts,dateAt,tzOffset,solarClock,plan,clock,solarText,signed} from './solar.mjs';
const $=id=>document.getElementById(id);
const cities={shanghai:[31.2304,121.4737,'Asia/Shanghai','上海','SHANGHAI'],wuhan:[30.5928,114.3055,'Asia/Shanghai','武汉','WUHAN'],osaka:[34.6937,135.5023,'Asia/Tokyo','大阪','OSAKA'],newyork:[40.7128,-74.006,'America/New_York','纽约','NEW YORK'],la:[34.0522,-118.2437,'America/Los_Angeles','洛杉矶','LOS ANGELES'],urumqi:[43.8256,87.6168,'Asia/Shanghai','乌鲁木齐','URUMQI'],london:[51.5074,-.1278,'Europe/London','伦敦','LONDON'],sydney:[-33.8688,151.2093,'Australia/Sydney','悉尼','SYDNEY'],tromso:[69.6492,18.9553,'Europe/Oslo','特罗姆瑟','TROMSØ']};
let state={lat:31.2304,lon:121.4737,tz:'Asia/Shanghai',name:'上海',en:'SHANGHAI',preset:'shanghai',weight:25,cap:60,target:'23:00'};
try{const saved=JSON.parse(localStorage.getItem('solar-clock-v1'));if(saved&&Number.isFinite(saved.lat)&&Math.abs(saved.lat)<=90&&Number.isFinite(saved.lon)&&Math.abs(saved.lon)<=180&&Number.isFinite(saved.weight)&&saved.weight>=0&&saved.weight<=100&&[30,60,90,120].includes(saved.cap)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(saved.target)){new Intl.DateTimeFormat('en',{timeZone:saved.tz});state={...state,...saved};}}catch{}
let todayModel=null,modelKey='',followToday=true;
function persist(){try{localStorage.setItem('solar-clock-v1',JSON.stringify(state));}catch{}}
function message(t){$('status').textContent=t;}
function utcLabel(ms){const n=tzOffset(ms,state.tz);return 'UTC'+(n>=0?'+':'−')+String(Math.floor(Math.abs(n)/60)).padStart(2,'0')+':'+String(Math.abs(n)%60).padStart(2,'0');}
function duration(m){return `${Math.floor(Math.round(m)/60)} 小时 ${Math.round(m)%60} 分`;}
function targetText(ms,day){if(ms===null)return {time:'—',note:'极昼 / 极夜：停用纬度模型'};const d=dateAt(ms,state.tz),diff=Math.round((Date.parse(d)-Date.parse(day))/86400000);const off=tzOffset(ms,state.tz);return {time:clock(ms,state.tz).slice(0,5),note:`${diff===1?'次日 · ':diff===-1?'前一日 · ':diff!==0?'跨日 · ':''}${d} · UTC${off>=0?'+':'−'}${Math.floor(Math.abs(off)/60)}${Math.abs(off)%60?':'+String(Math.abs(off)%60).padStart(2,'0'):''}`};}
function updatePlan(){
 try{
 if(!$('planDate').value||!$('target').value)throw Error('请填写完整日期和目标时间');
 const day=$('planDate').value,p=plan(day,state.target,state.lat,state.lon,state.tz,state.weight/100,state.cap);
 const a=targetText(p.pure,day),b=targetText(p.adjusted,day);
 $('solarBed').textContent=a.time;$('solarBedOffset').textContent=a.note;
 $('seasonBed').textContent=b.time;$('seasonBedOffset').textContent=b.note+(p.model.delta!==null?` · 比太阳时方案${p.model.delta>=0?'推迟':'提前'} ${Math.abs(p.model.delta).toFixed(1)} 分`:'');
 $('civilBed').textContent=state.target;document.querySelectorAll('.targetInline').forEach(x=>x.textContent=state.target);
 }catch(e){$('solarBed').textContent='—';$('seasonBed').textContent='—';message(e.message);}
}
function tick(){
 const now=Date.now(),day=dateAt(now,state.tz),key=day+'|'+JSON.stringify(state);
 if(key!==modelKey){todayModel=plan(day,state.target,state.lat,state.lon,state.tz,state.weight/100,state.cap).model;modelKey=key;if(followToday)$('planDate').value=day;updatePlan();
 $('daylightDate').textContent=day;$('dayLength').textContent=duration(todayModel.day);$('equator').textContent=duration(todayModel.equator);$('dayDiff').textContent=signed(todayModel.day-todayModel.equator)+' 分钟';$('dayBar').style.width=todayModel.day/1440*100+'%';$('polarNote').textContent=todayModel.polar?'当前为极昼或极夜。纬度模型暂停，仅保留当地时间与真太阳时。':'按太阳中心高度 −0.833° 估算，未考虑地形与实际天气。';}
 const s=solarClock(now,state.lon),delta=todayModel.delta;
 $('civil').textContent=clock(now,state.tz);$('civilDate').textContent=day+' · 当地日期';$('zoneLabel').textContent=state.tz+' · '+utcLabel(now);
 $('solar').textContent=solarText(s);$('solarDate').textContent=new Date(s).toISOString().slice(0,10)+' · 太阳日期';
 const offset=4*state.lon+sun(now).eot-tzOffset(now,state.tz);const wrapped=((offset+720)%1440+1440)%1440-720;
 $('solarOffset').textContent='相对当地时间 '+signed(wrapped)+' 分钟';
 $('seasonal').textContent=delta===null?'—':solarText(s-delta*60000);$('seasonalDate').textContent=delta===null?'极昼 / 极夜，参考时不适用':new Date(s-delta*60000).toISOString().slice(0,10)+' · 模型日期';$('latitudeOffset').textContent=delta===null?'日照模型已停用':'相对太阳时 '+signed(-delta)+' 分钟';
}
function sync(){
 $('lat').value=state.lat;$('lon').value=state.lon;$('timezone').value=state.tz;$('preset').value=state.preset in cities?state.preset:'custom';
 $('place').replaceChildren(document.createTextNode(state.name+' '));const en=document.createElement('span');en.textContent=state.en;$('place').append(en);
 $('locationMeta').textContent=`${Math.abs(state.lat).toFixed(4)}° ${state.lat>=0?'N':'S'} · ${Math.abs(state.lon).toFixed(4)}° ${state.lon>=0?'E':'W'}`;
 $('target').value=state.target;$('weight').value=state.weight;$('weightValue').textContent=state.weight+'%';$('cap').value=state.cap;
 modelKey='';persist();tick();
}
function edit(open){$('coords').hidden=!open;$('edit').setAttribute('aria-expanded',String(open));}
function lookup(lat,lon){if(typeof window.tzlookup!=='function')throw Error('时区数据库未加载，请手动填写 IANA 时区');return window.tzlookup(lat,lon);}
function coords(){const lat=Number($('lat').value),lon=Number($('lon').value);if(!$('lat').value||!$('lon').value||!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)throw Error('请输入有效经纬度：纬度 −90～90，经度 −180～180');return {lat,lon};}
$('preset').onchange=()=>{const v=$('preset').value;if(v==='custom'){edit(true);return;}const [lat,lon,tz,name,en]=cities[v];state={...state,lat,lon,tz,name,en,preset:v};followToday=true;sync();message('已切换到'+name+'，使用城市示例坐标。');};
$('edit').onclick=()=>edit($('coords').hidden);
$('autoZone').onclick=()=>{try{const {lat,lon}=coords();$('timezone').value=lookup(lat,lon);message('已近似查找时区；请核对，点击「应用」生效。');}catch(e){message(e.message);}};
$('coords').onsubmit=e=>{e.preventDefault();try{const {lat,lon}=coords(),tz=$('timezone').value.trim()||lookup(lat,lon);new Intl.DateTimeFormat('en',{timeZone:tz});state={...state,lat,lon,tz,name:'自定义位置',en:'CUSTOM LOCATION',preset:'custom'};followToday=true;sync();message('已应用坐标和时区。位置与偏好仅保存在本机。');}catch(e){message('无法应用：'+e.message);}};
$('locate').onclick=()=>{if(!navigator.geolocation){message('当前浏览器不支持定位，请手动输入坐标。');edit(true);return;}$('locate').disabled=true;message('正在请求浏览器位置权限…');navigator.geolocation.getCurrentPosition(pos=>{try{const lat=pos.coords.latitude,lon=pos.coords.longitude,tz=lookup(lat,lon);state={...state,lat,lon,tz,name:'我的位置',en:'CURRENT LOCATION',preset:'custom'};followToday=true;sync();message(`定位成功，精度约 ${Math.round(pos.coords.accuracy)} 米。时区为近似查找，可手动修正。`);}catch(e){message(e.message);edit(true);}finally{$('locate').disabled=false;}},err=>{$('locate').disabled=false;message(({1:'定位权限未获允许，请手动输入坐标。',2:'暂时无法获取位置，请手动输入坐标。',3:'定位超时，请重试或手动输入坐标。'})[err.code]||'定位失败，请手动输入坐标。');edit(true);},{enableHighAccuracy:false,timeout:12000,maximumAge:300000});};
$('weight').oninput=()=>{state.weight=Number($('weight').value);sync();};$('cap').onchange=()=>{state.cap=Number($('cap').value);sync();};
$('target').onchange=()=>{if(!$('target').value){message('请填写目标时间');return;}state.target=$('target').value;sync();};
$('planDate').onchange=()=>{followToday=false;updatePlan();};$('today').onclick=()=>{followToday=true;$('planDate').value=dateAt(Date.now(),state.tz);updatePlan();};
$('reset').onclick=()=>{try{localStorage.removeItem('solar-clock-v1');}catch{}location.reload();};
if(Intl.supportedValuesOf)for(const zone of Intl.supportedValuesOf('timeZone')){const o=document.createElement('option');o.value=zone;$('zones').append(o);}
$('planDate').value=dateAt(Date.now(),state.tz);sync();setInterval(()=>{try{tick();}catch(e){message(e.message);}},1000);
