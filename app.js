'use strict';
const $=id=>document.getElementById(id), images={astronaut:'Astronaut',chelsea:'Cat',camera:'Camera',coffee:'Coffee'}, widths=[16,32,64], levels=[15,50,85];
const src=n=>PICS[n], avg=a=>a.reduce((s,x)=>s+x,0)/a.length, f=(x,d=2)=>x.toFixed(d);
const rows=Object.values(DB.runs), get=(n,k,s,r,m='denoise')=>DB.runs[[n,k,s,r,m,128].join('_')];
let nameNow='astronaut', index=26, layer=0, timer, current, sheet=new Image(), token=0;
const img=new Image(), err=document.createElement('canvas'), draw=err.getContext('2d',{willReadFrequently:true});
err.width=err.height=128;
for(const split of document.querySelectorAll('.split')){
 const slider=split.querySelector('input');
 slider.oninput=()=>{split.style.setProperty('--split',slider.value+'%');split.querySelector('b').style.visibility=slider.value<23?'hidden':'visible';split.querySelector('b+b').style.visibility=slider.value>77?'hidden':'visible'};
 slider.oninput();
}
function buttons(id,fn){
 let buttons=Array.from($(id).querySelectorAll('button'));
 buttons.forEach((b,i)=>b.onclick=()=>{
 buttons.forEach(e=>{e.classList.toggle('on',e===b);e.setAttribute('aria-pressed',String(e===b))});fn(i);
 });
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='▶ Replay'}
const FRAMES={},pending={};
async function read(key){
 if(PICS[key])return PICS[key];
 const [n,k,s,r]=key.split('_'),file=[n,s,r].join('_');
 if(!pending[file])pending[file]=new Promise((resolve,reject)=>{
  const tag=document.createElement('script');
  tag.src=file+'.js';tag.onload=resolve;
  tag.onerror=()=>{delete pending[file];reject(new Error(file))};
  document.head.append(tag);
 });
 await pending[file];return FRAMES[key];
}
const noiseView=new Image();
let cx=58,cy=30;
function crop(){
 if(!$('lens').open||!sheet.naturalWidth||$('compare').classList.contains('wait'))return;
 cx=Math.min(116,Math.max(12,Math.round(cx)));cy=Math.min(116,Math.max(12,Math.round(cy)));
 let ctx=$('target').getContext('2d');
 ctx.drawImage(img,0,0);ctx.strokeStyle='#f54b11';ctx.lineWidth=1.5;ctx.strokeRect(cx-12,cy-12,24,24);
 for (const [id,pic,offset] of [['truth',img,0],['observed',noiseView,0],['recovered',sheet,index*128]]){
  if(pic.naturalWidth)$(id).getContext('2d').drawImage(pic,cx-12,cy-12+offset,24,24,0,0,24,24);
 }
 const pixels=id=>$(id).getContext('2d').getImageData(0,0,24,24).data;
 const x=pixels('truth'),y=pixels('recovered');
 let sum=0;
 for(let i=0;i<x.length;i++)if(i%4!==3)sum+=Math.abs(x[i]-y[i]);
 $('region').textContent='Patch 24 × 24 px · Center ('+cx+', '+cy+') · Local mean absolute error '+f(sum/(24*24*3))+' (8-bit RGB)';
}
$('lens').ontoggle=crop;noiseView.onload=crop;
$('target').onclick=e=>{const r=e.currentTarget.getBoundingClientRect();cx=128*(e.clientX-r.left)/r.width;cy=128*(e.clientY-r.top)/r.height;crop()};
$('target').onkeydown=e=>{const m={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key];if(m){e.preventDefault();cx+=m[0];cy+=m[1];crop()}};
$('copy').onclick=async()=>{
 const {n,k,s,r}=current;
 const q=new URLSearchParams({n,k,s,r,t:DB.steps[index],x:cx,y:cy,z:+$('lens').open,l:layer});
 const link='https://xxl20221060115.github.io/deep-decoder-lab/?'+q+'#lab';
 try{await navigator.clipboard.writeText(link);$('copy').textContent='Link copied';setTimeout(()=>$('copy').textContent='Copy run link',1800)}
 catch{prompt('Copy this link',link)}
};
async function select(){
 stop();let n=nameNow,k=+$('width').value,s=+$('sigma').value,r=+$('seed').value;
 current=get(n,k,s,r);
 let a=++token;
 const film=new Image(), clean=new Image();
 $('compare').classList.add('wait');
 $('note').textContent='Loading frames…';
 try{
 [film.src,clean.src]=await Promise.all([read([n,k,s,r,'denoise',128].join('_')),read(n)]);
 }catch(e){if(a===token)$('note').textContent='Could not load the frames. Try another setting or reload the page.';return}
 Promise.all([film.decode(),clean.decode()]).then(()=>{
 if(a!==token)return;
 sheet=film;img.src=clean.src;noiseView.src=src([n,s,r].join('_'));
 return img.decode().then(()=>{if(a===token){$('compare').classList.remove('wait');render()}});
 }).catch(()=>{if(a===token)$('note').textContent='The image could not be decoded. Check the project files or reload.'});
}
function render(){
 const {n,k,s,r,p,loss,raw}=current,t=DB.steps[index], peak=p.indexOf(Math.max(...p));
 draw.drawImage(sheet,0,index*128,128,128,0,0,128,128);
 $('frame').src=err.toDataURL();
 if(layer===2){
 const pixels=draw.getImageData(0,0,128,128);
 draw.drawImage(img,0,0);const clean=draw.getImageData(0,0,128,128);
 for(let i=0;i<pixels.data.length;i++)if(i%4!==3)pixels.data[i]=3*Math.abs(pixels.data[i]-clean.data[i]);
 draw.putImageData(pixels,0,0);$('input').src=err.toDataURL();
 } else $('input').src=src(layer?n:[n,s,r].join('_'));
 $('time').value=index;$('step').textContent='Step '+t;
 $('loss').textContent=f(loss[index],5);$('count').textContent=(6*k*k+15*k).toLocaleString('en-US');
 $('psnr').textContent=f(p[index]);
 $('note').textContent='Gain over noisy input '+(p[index]>=raw?'+':'')+f(p[index]-raw)+' dB. Peak '+f(p[peak])+' dB at step '+DB.steps[peak]+'.';
 $('peak').onclick=()=>jump(peak);
 let X=t=>35+t/1200*463,Y=v=>200-(v-4)*6.3, colors=['#007771','#ed4b20','#7153be'];
 let lines='',keys='';
 for(let v=5;v<=30;v+=5)lines+='<path stroke="#dddcd6" d="M35 '+Y(v)+'h463"/><text x="5" y="'+(Y(v)+4)+'">'+v+'</text>';
 for(let v=0;v<=1200;v+=300)lines+='<text text-anchor="middle" x="'+X(v)+'" y="220">'+v+'</text>';
 lines+='<path stroke="#343738" stroke-dasharray="4 4" d="M'+X(t)+' 14V200"/>';
 widths.forEach((w,i)=>{
 const vals=get(n,w,s,r).p;
 const pts=vals.map((v,j)=>X(DB.steps[j])+','+Y(v)).join(' ');
 lines+='<polyline fill="none" stroke="'+colors[i]+'" stroke-width="'+(w===k?3.5:1.7)+'" points="'+pts+'"/><circle cx="'+X(t)+'" cy="'+Y(vals[index])+'" r="5" fill="'+colors[i]+'" stroke="white"/>';
 keys+='<span style="color:'+colors[i]+'">● k='+w+' '+f(vals[index])+'</span>';
 });
 $('plot').innerHTML=lines;$('keys').innerHTML=keys;
 crop();
}
function jump(i){stop();index=i;if(!$('compare').classList.contains('wait'))render()}
$('photos').innerHTML=Object.entries(images).map(([n,v])=>'<button title="'+v+'" class="'+(n===nameNow?'on':'')+'"><img src="'+src(n)+'" alt="'+v+'"></button>').join('');
buttons('photos',i=>{nameNow=Object.keys(images)[i];select()});
buttons('refs',i=>{layer=i;$('ref').textContent=['Noisy','Reference','Error × 3'][i];if(!$('compare').classList.contains('wait'))render()});
for(let id of ['sigma','width','seed'])$(id).onchange=select;
$('time').oninput=e=>jump(+e.target.value);
$('end').onclick=()=>jump(26);
$('plot').onclick=e=>{
 const rect=$('plot').getBoundingClientRect();
 const t=1200*((e.clientX-rect.left)*520/rect.width-35)/463;
 const d=DB.steps.map(x=>Math.abs(x-t));jump(d.indexOf(Math.min(...d)));
};
$('play').onclick=()=>{
 if(timer)return stop();
 if($('compare').classList.contains('wait'))return;
 if(index===26)index=0;
 render();$('play').textContent='Ⅱ Pause';
 timer=setInterval(()=>{index++;render();if(index===26)stop()},320)
};
const query=new URLSearchParams(location.search);
if(get(query.get('n'),+query.get('k'),+query.get('s'),+query.get('r'))){
 $('sigma').value=query.get('s');$('width').value=query.get('k');$('seed').value=query.get('r');
 const j=DB.steps.indexOf(+query.get('t'));index=j<0?26:j;
 cx=+query.get('x')||58;cy=+query.get('y')||30;
 $('photos').children[Object.keys(images).indexOf(query.get('n'))].click();
 $('refs').children[[0,1,2].includes(+query.get('l'))?+query.get('l'):0].click();
 $('lens').open=query.get('z')==='1';
}else select();
function scores(i=0){
 let html='<tr><th>Noise σ</th>'+(i?'':'<th>Noisy</th><th>Gaussian blur</th>')+widths.map(k=>'<th>k = '+k+'</th>').join('')+'</tr>';
 for(let s of levels){
 let group=rows.filter(d=>d.mode==='denoise'&&d.s===s);
 let vals=widths.map(k=>avg(group.filter(d=>d.k===k).map(d=>i?d.ssim:d.p[26])));
 html+='<tr><th>'+s+'</th>'+(i?'':'<td>'+f(avg(group.map(d=>d.raw)))+'</td><td>'+f(avg(group.map(d=>d.blur)))+'</td>')+vals.map((v,j)=>'<td><button data-k="'+widths[j]+'" data-s="'+s+'" class="'+(v===Math.max(...vals)?'winner':'')+'">'+f(v,i?3:2)+' ↗</button></td>').join('')+'</tr>';
 }
 $('scores').innerHTML=html;
 $('scores').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('width').value=b.dataset.k;$('sigma').value=b.dataset.s;index=26;select();location.hash='lab'});
 $('definition').textContent=(i?'Higher SSIM means greater local similarity. We compare the 8-bit output with the reference in 7 × 7 windows and average over RGB.':'The Gaussian baseline uses a one-pixel standard deviation and reflected boundaries. We clip the result to [0, 1].')+' Orange marks the best mean network score in each row. Selecting a score keeps your image and seed.';
}
scores();buttons('metric',scores);
const pairs=DB.pairs, gain=p=>p[5]-p[6], wins=pairs.filter(p=>gain(p)>0).length;
$('blind').innerHTML='<small>Baseline · k = 32 at step 1,200</small><strong>+'+f(avg(pairs.map(gain)))+' dB</strong><div>'+wins+' / 36 trials improved</div>'+levels.map(s=>{let g=avg(pairs.filter(p=>p[1]===s).map(gain));return '<div class="gain">σ '+s+'<i style="width:'+g*48+'%"></i>+'+f(g)+'</div>'}).join('')+'<small>Five trials lost quality and one tied. Explore all 36 below.</small>';
$('choices').innerHTML='<tr>'+['Image','σ','Seed','k','Step','Selected (dB)','Fixed (dB)','Best observed (dB)'].map(v=>'<th>'+v+'</th>').join('')+'</tr>'+pairs.map(p=>'<tr>'+p.map((v,i)=>'<td>'+(i===0?images[v]:i<5?v:f(v))+'</td>').join('')+'</tr>').join('');
function tile(n,l){return '<figure><img src="'+src(n)+'" alt="'+l+'"><figcaption>'+l+'</figcaption></figure>'}
Array.from($('choices').rows).slice(1).forEach((row,i)=>{
 const [n,s,r,k,t]=pairs[i];
 const link=document.createElement('button');link.textContent=images[n]+' ↗';
 link.onclick=()=>{
  $('sigma').value=s;$('width').value=k;$('seed').value=r;index=DB.steps.indexOf(t);
  $('photos').children[Object.keys(images).indexOf(n)].click();
  location.hash='lab';
 };
 row.cells[0].replaceChildren(link);
});
function limits(i){
 const n=Object.keys(images)[i],result=m=>get(n,32,m==='nearest'?50:0,17,m).p[26],key=m=>[n,32,m==='nearest'?50:0,17,m,128].join('_');
 $('holes').innerHTML=['quarter','hole'].map((m,j)=>tile(key(m)+'_in',j?'Central hole · 25%':'Scattered · 25%')+tile(key(m),'Output · '+f(result(m))+' dB')).join('');
 $('gap').textContent=images[n]+' gains '+f(result('quarter')-result('hole'))+' dB with scattered gaps. Across all four images, mean PSNR is 25.17 dB for scattered gaps and 9.05 dB for a central hole. The masks also hide different content, so shape alone cannot explain the gap.';
 const last=new Image();last.onload=()=>{if($('last')?.dataset.name!==n)return;let c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(last,0,-26*128);$('last').src=c.toDataURL()};
 $('ablate').innerHTML=tile(n+'_50_17','Input · σ = 50')+tile(key('nearest'),'Nearest · '+f(result('nearest'))+' dB')+'<figure><img id="last" data-name="'+n+'" alt="Bilinear reconstruction"><figcaption>Bilinear · '+f(get(n,32,50,17).p[26])+' dB</figcaption></figure>'+tile(n,'Reference');
 read(n+'_32_50_17_denoise_128').then(url=>last.src=url);
 $('why').textContent='We fixed k = 32, seed 17 and 1,200 steps. Nearest-neighbor upsampling copies the same vector into each new position. Shared pointwise operations keep those copies identical, leaving a 4 × 4 grid of solid colors. Mean PSNR across four images falls from 23.26 dB with bilinear interpolation to 15.26 dB.';
}
$('subjects').innerHTML=Object.values(images).map((v,i)=>'<button class="'+(i?'':'on')+'">'+v+'</button>').join('');
limits(0);buttons('subjects',limits);
let near=false, stage=0, animation;
function grid(){
 let w=+$('weight').value/100,A=Array.from({length:16},(_,j)=>Math.sin(j*7.4)),B=A.slice().reverse();
 let mix=A.map((a,i)=>w*a+.5*B[i]);
 function up(x,y){
 if(near)return mix[4*(y>>1)+(x>>1)];
 let v=0;
 for(let r=0;r<4;r++)for(let c=0;c<4;c++)
 v+=mix[4*r+c]*Math.max(0,1-Math.abs(c-Math.max(0,Math.min(3,x*.5-.25))))*Math.max(0,1-Math.abs(r-Math.max(0,Math.min(3,y*.5-.25))));
 return v;
 }
 let u=Array.from({length:64},(_,i)=>up(i%8,i>>3)),relu=u.map(x=>Math.max(0,x)),mu=avg(relu),sd=Math.sqrt(avg(relu.map(v=>(v-mu)**2))+1e-5),cn=relu.map(v=>(v-mu)/sd);
 $('wval').textContent=f(w);
 function cells(a){return '<div class="pixels" style="--n:'+Math.sqrt(a.length)+'">'+a.map(v=>'<i title="'+f(v,3)+'" style="background:'+(v>=0?'#ff7146':'#56cecf')+';opacity:'+Math.min(1,.08+Math.abs(v)*.72)+'"></i>').join('')+'</div>'}
 $('cells').innerHTML=[cells(A)+cells(B),cells(mix),cells(u),cells(relu),cells(cn)].map((v,j)=>'<button class="'+(j===stage?'active':'')+'"><div>'+v+'</div>'+['Inputs A and B','Mix',near?'Nearest':'Bilinear','ReLU','Normalize'][j]+'</button>').join('');
 $('cells').querySelectorAll('button').forEach((el,j)=>el.onclick=()=>{halt();stage=j;grid()});
 $('explain').textContent=['These two 4 × 4 maps are a teaching example. Orange is positive, teal is negative, and brightness indicates magnitude. Hover over a cell to inspect its value.','Every location uses wA + 0.5B. The top left cell now equals '+f(mix[0],3)+'.',near?'Nearest-neighbor interpolation copies each value into a 2 × 2 block.':'Bilinear interpolation expands 4 × 4 to 8 × 8 by weighting neighboring values according to distance.','ReLU sets negative values to zero. The result has '+relu.filter(v=>!v).length+' zero entries.','Subtract the channel mean of '+f(mu,3)+' and divide by the stabilized standard deviation of '+f(sd,3)+'. This example uses unit scale and zero bias.'][stage];
}
function halt(){clearInterval(animation);animation=null;$('animate').textContent='▶ Play sequence'}
$('animate').onclick=()=>{if(animation)return halt();stage=0;grid();$('animate').textContent='Ⅱ Pause';animation=setInterval(()=>{stage++;grid();if(stage===4)halt()},2200)};
$('weight').oninput=()=>{halt();stage=1;grid()};
$('interp').onclick=()=>{halt();near=!near;stage=2;grid()};grid();
$('downloads').innerHTML=['scores','history','validation','selection','train','analyze'].map((a,i)=>'<a download href="'+(i<4?a+'.csv':a+'.py')+'">'+['Run scores CSV','Training history CSV','Validation CSV','Selections CSV','Training script','Analysis script'][i]+' ↓</a>').join('');

