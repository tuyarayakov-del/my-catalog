'use strict'
const $=id=>document.getElementById(id)
let db,items=[],draft,active,pic,busy=false
const fields=['name','yuan','rate','shipping','weight','tariff']
const valid=(s,key)=>typeof s==='string' && (key==='name'?s.length<=160&&!!s.trim():['shipping','weight','tariff'].includes(key)&&!s||/^\d{1,9}([.,]\d{1,6})?$/.test(s)&&(key!=='rate'||num(s)>0))
const num=s=>Number(s.replace(',','.'))
const money=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽'
const price=p=>num(p.yuan)*num(p.rate)
const delivery=p=>p.weight||p.tariff?num(p.weight)*num(p.tariff):num(p.shipping)
const complete=p=>(!p.weight&&!p.tariff)||(num(p.weight)>0&&!!p.tariff)
const total=p=>money(price(p)+delivery(p))
function write(fn){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('products','readwrite')
 tx.oncomplete=resolve
 tx.onabort=()=>reject(tx.error)
 fn(tx.objectStore('products'))
 })
}
function error(){alert('Не удалось сохранить данные. Проверьте свободное место и разрешения браузера.')}
const openDB=indexedDB.open('my-catalog',1)
openDB.onupgradeneeded=()=>openDB.result.createObjectStore('products',{keyPath:'id'})
openDB.onerror=error
openDB.onsuccess=()=>{db=openDB.result;load()}
function load(){
 const req=db.transaction('products').objectStore('products').getAll()
 req.onsuccess=()=>{
 items=req.result.filter(p=>p.id!=='draft').reverse()
 draft=req.result.find(p=>p.id==='draft')
 render()
 }
 req.onerror=error
}
function zoom(url){
 $('large').src=url;$('large').style.width='100%';$('viewer').showModal()
}
$('large').onclick=()=>{$('large').style.width=$('large').style.width==='100%'?'220%':'100%'}
document.querySelectorAll('dialog').forEach(d=>d.querySelector('button').onclick=()=>d.close())
function render(){
 const q=$('search').value.trim().toLowerCase()
 const list=items.filter(p=>p.name.toLowerCase().includes(q))
 const n=items.length
 $('count').textContent=n+' '+(n%100>=11&&n%100<=14?'товаров':n%10===1?'товар':[2,3,4].includes(n%10)?'товара':'товаров')
 $('grid').replaceChildren()
 if(draft){
 const b=document.createElement('button')
 b.textContent='Продолжить черновик · '+(draft.name||'Новый товар')
 b.style.cssText='grid-column:1/-1;overflow-wrap:anywhere;color:#007963'
 b.onclick=()=>edit(draft.original)
 $('grid').append(b)
 }
 $('empty').hidden=!!list.length
 $('heading').textContent=q?'Ничего не найдено':'Здесь будут ваши товары'
 $('hint').textContent=q?'Попробуйте другое название':'Добавьте первый товар, чтобы рассчитать его себестоимость'
 $('first').hidden=!!q
 for(const p of list){
 const a=document.createElement('article')
 a.innerHTML='<button class="cover">◇</button><button class="info"><span></span><small></small><strong></strong></button>'
 const [photo,info]=a.querySelectorAll('button')
 if(p.pic){
 const img=new Image()
 img.loading='lazy';img.src=p.pic;img.alt=p.name;img.className='cover'
 photo.replaceChildren(img)
 }
 photo.onclick=()=>p.pic?zoom(p.pic):edit(p.id)
 info.onclick=()=>edit(p.id)
 info.children[0].textContent=p.name
 info.children[1].textContent=p.yuan+' ¥ · курс '+p.rate+(p.weight?' · '+p.weight+' кг':'')+' · доставка '+money(delivery(p))
 info.children[2].textContent=total(p)
 $('grid').append(a)
 }
}
$('search').oninput=render
function values(){
 return Object.fromEntries(fields.map(k=>[k,$(k).value.trim()]))
}
function calculate(){
 const p=values()
 for(const k of fields)$(k).setCustomValidity(valid(p[k],k)?'':k==='name'?'Укажите название':k==='rate'?'Укажите курс больше нуля':'Введите число от 0, до 6 знаков после запятой')
 const ok=valid(p.yuan,'yuan')&&valid(p.rate,'rate')
 $('rub').textContent=ok?money(price(p)):'—'
 const weighted=!!(p.weight||p.tariff)
 $('legacy').hidden=weighted||!p.shipping
 if(weighted&&!complete(p)){
  if(!(num(p.weight)>0))$('weight').setCustomValidity('Введите вес больше нуля')
  if(!p.tariff)$('tariff').setCustomValidity('Введите тариф или 0 для бесплатной доставки')
 }
 const ready=complete(p)&&['weight','tariff','shipping'].every(k=>valid(p[k],k))
 $('delivery').textContent=ready?money(delivery(p)):'—'
 $('total').textContent=ok&&ready?total(p):'—'
}
function edit(id=null){
 if(!db||busy)return
 if(draft&&draft.original!==id){
 if(!confirm('Удалить текущий черновик и открыть другую карточку?'))return
 write(s=>s.delete('draft')).catch(error);draft=null;render()
 }
 active=id
 const p=draft||items.find(p=>p.id===id)||{}
 fields.forEach(k=>$(k).value=p[k]||'')
 $('title').textContent=id?'Изменить товар':'Новый товар'
 $('remove').textContent=id?'Удалить товар':'Удалить черновик'
 picture(p.pic||'')
 calculate();$('editor').showModal();$('editor').scrollTop=0
}
function picture(url){
 pic=url
 $('preview').src=url||'icon.png'
 $('preview').style.display=url?'block':'none'
 $('choose').textContent=url?'Заменить фото':'＋ Добавить фото'
}
$('preview').onclick=()=>zoom(pic)
$('first').onclick=$('add').onclick=()=>edit()
function autosave(){
 calculate()
 draft={...values(),original:active,id:'draft',pic}
 write(s=>s.put(draft)).catch(error)
}
$('editor').onclose=render
fields.forEach(k=>$(k).oninput=autosave)
$('photo').onchange=async e=>{
 const file=e.target.files[0];if(!file||busy)return
 e.target.value=''
 busy=$('save').disabled=$('remove').disabled=true
 const url=URL.createObjectURL(file)
 try{
 const img=new Image();img.src=url;await img.decode()
 const c=document.createElement('canvas'),scale=Math.min(1,1800/Math.max(img.width,img.height))
 c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
 const data=c.toDataURL('image/jpeg',.86)
 if(!data.startsWith('data:image/jpeg'))throw Error()
 picture(data);autosave();render()
 }catch{alert('Не удалось открыть фото. Попробуйте JPEG или PNG.')}
 finally{URL.revokeObjectURL(url);busy=$('save').disabled=$('remove').disabled=false}
}
async function commit(p){
 try{
 await write(s=>{if(p)s.put(p);else if(active)s.delete(active);s.delete('draft')})
 draft=null;$('editor').close();$('search').value='';load()
 }catch{error()}
}
$('product').onsubmit=e=>{e.preventDefault();if(!busy)commit({...values(),shipping:$('weight').value.trim()?'':$('shipping').value.trim(),id:active||Date.now(),pic})}
$('remove').onclick=()=>{if(confirm(active?'Удалить товар и его фото?':'Удалить черновик?'))commit(null)}
$('copies').onclick=$('backup').onclick=()=>{
 if(!db||busy)return
 const a=$('download')
 if(a.href)URL.revokeObjectURL(a.href)
 a.hidden=true
 $('export').disabled=!items.length&&!draft
 $('menu').showModal()
}
$('export').onclick=async()=>{
 const file=new File([JSON.stringify({version:1,items,draft})],'catalog-'+new Date().toISOString().slice(0,10)+'.json',{type:'application/json'})
 const a=$('download')
 a.download=file.name;a.href=URL.createObjectURL(file);a.hidden=false
 try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return}}
 catch(e){if(e.name==='AbortError')return}
 a.click()
}
$('restore').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 e.target.value=''
 try{
 const data=JSON.parse(await f.text())
 const ids=new Set()
 function check(p,isDraft){
 if(p.weight===undefined&&p.tariff===undefined){p.weight='';p.tariff=''}
 if(!isDraft&&!complete(p))throw Error()
 if(typeof p.pic!=='string'||p.pic&&(!p.pic.startsWith('data:image/jpeg;base64,')||/[^A-Za-z0-9+/=]/.test(p.pic.slice(23))))throw Error()
 if(!fields.every(k=>typeof p[k]==='string'&&(isDraft||valid(p[k],k))))throw Error()
 }
 if(data.version!==1||!Array.isArray(data.items))throw Error()
 for(const p of data.items){
 if(!Number.isSafeInteger(p.id)||p.id<=0||ids.has(p.id))throw Error()
 ids.add(p.id);check(p,false)
 }
 if(data.draft){
 if(data.draft.id!=='draft'||data.draft.original!==null&&!ids.has(data.draft.original))throw Error()
 check(data.draft,true)
 }
 if(!ids.size&&!data.draft)throw Error()
 if(!confirm('Товаров в копии — '+ids.size+'. Полностью заменить текущий каталог и черновик?'))return
 try{
 await write(s=>{s.clear();data.items.forEach(p=>s.put(p));if(data.draft)s.put(data.draft)})
 $('menu').close();$('search').value='';load()
 }catch{error()}
 }catch{alert('Файл копии не распознан. Каталог не изменён.')}
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('status').textContent='Доступно без интернета').catch(()=>$('status').textContent='Офлайн-режим недоступен')
