const rad=Math.PI/180;
export function sun(ms){
 const t=(ms/86400000+2440587.5-2451545)/36525;
 const l=(280.46646+t*(36000.76983+t*.0003032))%360;
 const m=357.52911+t*(35999.05029-.0001537*t);
 const e=.016708634-t*(.000042037+.0000001267*t);
 const c=Math.sin(m*rad)*(1.914602-t*(.004817+.000014*t))+Math.sin(2*m*rad)*(.019993-.000101*t)+Math.sin(3*m*rad)*.000289;
 const omega=125.04-1934.136*t;
 const eps=(23+(26+(21.448-t*(46.815+t*(.00059-t*.001813)))/60)/60+.00256*Math.cos(omega*rad))*rad;
 const y=Math.tan(eps/2)**2;
 const eot=4/rad*(y*Math.sin(2*l*rad)-2*e*Math.sin(m*rad)+4*e*y*Math.sin(m*rad)*Math.cos(2*l*rad)-.5*y*y*Math.sin(4*l*rad)-1.25*e*e*Math.sin(2*m*rad));
 const dec=Math.asin(Math.sin(eps)*Math.sin((l+c-.00569-.00478*Math.sin(omega*rad))*rad));
 return {eot,dec};
}
export function parts(ms,tz){
 const f=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 return Object.fromEntries(f.formatToParts(new Date(ms)).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
}
export function dateAt(ms,tz){const p=parts(ms,tz);return `${p.year}-${p.month}-${p.day}`;}
export function tzOffset(ms,tz){const p=parts(ms,tz);return (Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-Math.floor(ms/1000)*1000)/60000;}
export function solarClock(ms,lon){return ms+(4*lon+sun(ms).eot)*60000;}
export function dayLength(lat,dec){
 const a=Math.sin(lat*rad)*Math.sin(dec),b=Math.cos(lat*rad)*Math.cos(dec),h=Math.cos(90.833*rad);
 if(Math.abs(b)<1e-12)return {minutes:a>h?1440:0,polar:true};
 const c=(h-a)/b;
 if(c<=-1)return {minutes:1440,polar:true};
 if(c>=1)return {minutes:0,polar:true};
 return {minutes:8*Math.acos(c)/rad,polar:false};
}
export function latitudeModel(ms,lat,weight,cap){
 const {dec}=sun(ms),day=dayLength(lat,dec),equator=dayLength(0,dec);
 const raw=(day.minutes-equator.minutes)/2*weight;
 return {day:day.minutes,equator:equator.minutes,delta:day.polar?null:Math.max(-cap,Math.min(cap,raw)),raw,polar:day.polar};
}
export function solve(label,lon){let ms=label-4*lon*60000;for(let i=0;i<8;i++)ms=label-(4*lon+sun(ms).eot)*60000;return ms;}
export function plan(date,target,lat,lon,tz,weight,cap){
 const midnight=Date.parse(date+'T00:00:00Z');
 let base=null;
 for(let i=-2;i<=2;i++){const b=midnight+i*86400000; if(dateAt(solve(b+720*60000,lon),tz)===date){if(base!==null)throw Error('此日期没有唯一太阳正午');base=b;}}
 if(base===null)throw Error('所选时区跳过了此日期，请改用其他日期');
 const [h,m]=target.split(':').map(Number),label=base+(h*60+m)*60000;
 const pure=solve(label,lon),model=latitudeModel(solve(base+720*60000,lon),lat,weight,cap);
 const adjusted=model.delta===null?null:solve(label+model.delta*60000,lon);
 return {pure,adjusted,model,eot:sun(pure).eot,offset:tzOffset(pure,tz)-4*lon-sun(pure).eot};
}
export function clock(ms,tz){const p=parts(ms,tz);return `${p.hour}:${p.minute}:${p.second}`;}
export function solarText(ms){return new Date(ms).toISOString().slice(11,19);}
export function signed(v,d=1){return (v>=0?'+':'−')+Math.abs(v).toFixed(d);}
