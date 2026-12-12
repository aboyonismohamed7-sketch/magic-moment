import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root=process.env.DIST||'/tmp/lt/dist'; let calls=0;
const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.port==='9999'||req.headers.host.endsWith(':9999')){
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','GET, POST');if(req.method==='OPTIONS'){res.end();return;}
    if(u.pathname==='/products'&&process.env.SLOW&&!u.searchParams.get('q')&&!req.slowed){req.slowed=1;setTimeout(()=>srv.emit('request',req,res),4000);return;}
    if(u.pathname==='/products'){calls++;const pg=+u.searchParams.get('page');
      const products=Array.from({length:20},(_,i)=>{const id=String(1005012799665589+pg*100+i);const n='סט כלים לניקוי רכב '+pg+'-'+i;return {id,category:'accessories',names:{ar:n,he:n,en:n},price:59.39,originalPrice:123.73,currency:'ILS',positiveRate:100,sales:5,images:['https://ae-pic-a1.aliexpress-media.com/kf/Sd11bba9fa8d2465cafc5d662191c4ef5r.jpg'],link:'https://www.aliexpress.com/item/'+id+'.html?skuId=12000059370513295&pdp_ext_f=%7B%22sku_id%22%3A%2212000059370513295%22%7D?appkey=56480',rating:0,videos:[]}});
      if((u.searchParams.get('q')||'')==='zzempty'){res.end(JSON.stringify({products:[],page:pg,hasMore:true}));console.error('api empty',pg);return;}
      res.end(JSON.stringify({products,page:pg,hasMore:true}));console.error('api page',pg,u.searchParams.get('q')||'');return;}
    if(u.pathname==='/quote'){res.end(JSON.stringify({images:['https://ae01.alicdn.com/kf/a.jpg','https://ae01.alicdn.com/kf/b.jpg'],skus:[{id:'111',price:30.9,cost:12,stock:5,props:[{name:'Color',value:'Red',image:'https://ae01.alicdn.com/kf/r.jpg'},{name:'Size',value:'M',image:''}]},{id:'112',price:31.9,cost:13,stock:0,props:[{name:'Color',value:'Blue',image:''},{name:'Size',value:'M',image:''}]},{id:'113',price:32.9,cost:13,stock:4,props:[{name:'Color',value:'Red',image:''},{name:'Size',value:'L',image:''}]}],specs:[{name:'Material',value:'Steel'}],about:'A nice product description that is long enough to be shown here.',rating:4.6,reviews:321,deliveryDays:9}));return;}
    if(u.pathname==='/spin'){res.end(JSON.stringify({prize:'p5',expires:Date.now()+86400000,nonce:'x',sig:'y'}));return;}
    if(u.pathname==='/checkout'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{console.error('checkout',b.slice(0,300));res.end(JSON.stringify({approveUrl:'http://localhost:8088/#paid',number:'LM-TEST-1'}))});return;}
    const tok=(id)=>({token:'eyJ'+id+'.sig',prize:id,exp:Date.now()+7*864e5});
    if(u.pathname==='/contact'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{console.error('contact',b.slice(0,300));res.end(JSON.stringify({ok:true}));});return;}
    if(u.pathname==='/admin/orders'){const base={createdAt:new Date().toISOString(),total:59.9,customer:{name:'Dana',email:'d@x.co',phone:'0501234567',address:'Herzl 1',city:'Haifa',country:'IL'},items:[{id:'1',name:'Lamp',qty:1,unit:59.9,cost:30}],captureId:'CAP1'};res.end(JSON.stringify({orders:[{...base,number:'LM-A',status:'paid',hold:'fraud'},{...base,number:'LM-B',status:'paid',hold:'price',holdInfo:{now:40,then:30,net:12}},{...base,number:'LM-C',status:'ordered',late:'noShip',aeOrders:['8001'],aePaid:true}]}));return;}
    if(u.pathname==='/admin/desk'){res.end(JSON.stringify({paused:req.method==='POST'}));return;}
    if(u.pathname==='/admin/messages'){res.end(JSON.stringify({messages:[{id:'m1',at:new Date().toISOString(),kind:'return',email:'a@b.co',order:'LM-A',message:'המוצר הגיע שבור',done:false}]}));return;}
    if(u.pathname==='/admin/refund'||u.pathname==='/admin/order'||u.pathname==='/admin/message'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{console.error('admin',u.pathname,b);const j=JSON.parse(b||'{}');res.end(JSON.stringify({ok:true,order:{number:j.number,status:u.pathname==='/admin/refund'?'refunded':'ordered',total:59.9,createdAt:new Date().toISOString(),items:[],refunds:u.pathname==='/admin/refund'?[{amount:59.9}]:[],customer:{}}}));});return;}
    if(u.pathname==='/checkin'){res.end(JSON.stringify({d:new Date().toISOString().slice(0,10),n:'n'+Date.now(),s:'s'}));return;}
    if(u.pathname==='/checkin/claim'){res.end(JSON.stringify(tok('w7')));return;}
    if(u.pathname==='/ref/me'){res.end(JSON.stringify({code:'ABCDEFGH123456',earned:1,ready:0,coupons:[]}));return;}
    if(u.pathname==='/ref/welcome'){res.end(JSON.stringify(tok('ref')));return;}
    if(u.pathname==='/gift-ideas'){res.end(JSON.stringify({ideas:[{label:'ديناصورات',query:'dinosaur toy'},{label:'رسم',query:'kids drawing set'},{label:'علوم',query:'kids science kit'}]}));return;}
    if(u.pathname==='/review'){let n=0;req.on('data',c=>n+=c.length);req.on('end',()=>{console.error('review',n);res.end(JSON.stringify({ok:true,points:{n:'rv-x',p:100,s:'abc'}}));});return;}
    if(u.pathname==='/instant'){res.end(JSON.stringify({products:[]}));return;}
    if(u.pathname==='/reviews'){res.end(JSON.stringify({reviews:[]}));return;}
    if(u.pathname==='/storefront'){res.end(JSON.stringify({whatsapp:'972541234567',live:{on:true,url:'https://www.youtube.com/watch?v=abcdefghijk',title:'عروض مباشر',items:[]}}));return;}
    if(u.pathname==='/support-chat'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{res.end(JSON.stringify({reply:'أهلين! الشحن مجاني وبياخد 7-22 يوم عمل.',search:'',human:true}));});return;}
    if(u.pathname==='/ai-pick'){res.end(JSON.stringify({title:'غرفة نوم الأحلام',budget:300,items:[{label:'مخدة',query:'pillow',max:60},{label:'لمبة',query:'lamp',max:80},{label:'سجادة',query:'rug',max:120}]}));return;}
    if(u.pathname==='/s/log'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{console.error('slog',b);res.statusCode=204;res.end();});return;}
    if(u.pathname==='/voice-search'){let n=0;req.on('data',c=>n+=c.length);req.on('end',()=>{console.error('voice',n);res.end(JSON.stringify({text:'sa3a rjali'}));});return;}
    if(u.pathname==='/admin/cj-balance'){res.end(JSON.stringify({ok:true,amount:3.2,connected:true}));return;}
    if(u.pathname==='/admin/cj-retry'){res.end(JSON.stringify({ok:true,placed:0,waiting:1}));return;}
    if(u.pathname==='/image-search'){res.end(JSON.stringify({query:'red backpack'}));return;}
    res.end('{}');return;}
  let f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
  if(fs.existsSync(f)&&fs.statSync(f).isDirectory()) f=path.join(f,'index.html');
  if(!fs.existsSync(f)) f=path.join(root,'index.html');
  const ext=path.extname(f); res.setHeader('Content-Type',{'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream');
  res.end(fs.readFileSync(f));
}).listen(Number(process.argv[2]));
