import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root=process.env.DIST||'/tmp/lt/dist'; let calls=0;
http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.port==='9999'||req.headers.host.endsWith(':9999')){
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','GET, POST');if(req.method==='OPTIONS'){res.end();return;}
    if(u.pathname==='/products'){calls++;const pg=+u.searchParams.get('page');
      const products=Array.from({length:20},(_,i)=>{const id=String(1005012799665589+pg*100+i);const n='סט כלים לניקוי רכב '+pg+'-'+i;return {id,category:'accessories',names:{ar:n,he:n,en:n},price:59.39,originalPrice:123.73,currency:'ILS',positiveRate:100,sales:5,images:['https://ae-pic-a1.aliexpress-media.com/kf/Sd11bba9fa8d2465cafc5d662191c4ef5r.jpg'],link:'https://www.aliexpress.com/item/'+id+'.html?skuId=12000059370513295&pdp_ext_f=%7B%22sku_id%22%3A%2212000059370513295%22%7D?appkey=56480',rating:0,videos:[]}});
      res.end(JSON.stringify({products,page:pg,hasMore:true}));console.error('api page',pg,u.searchParams.get('q')||'');return;}
    if(u.pathname==='/quote'){res.end(JSON.stringify({images:['https://ae01.alicdn.com/kf/a.jpg','https://ae01.alicdn.com/kf/b.jpg'],skus:[{id:'111',price:30.9,cost:12,stock:5,props:[{name:'Color',value:'Red',image:'https://ae01.alicdn.com/kf/r.jpg'},{name:'Size',value:'M',image:''}]},{id:'112',price:31.9,cost:13,stock:0,props:[{name:'Color',value:'Blue',image:''},{name:'Size',value:'M',image:''}]},{id:'113',price:32.9,cost:13,stock:4,props:[{name:'Color',value:'Red',image:''},{name:'Size',value:'L',image:''}]}],specs:[{name:'Material',value:'Steel'}],about:'A nice product description that is long enough to be shown here.',rating:4.6,reviews:321,deliveryDays:9}));return;}
    if(u.pathname==='/spin'){res.end(JSON.stringify({prize:'p5',expires:Date.now()+86400000,nonce:'x',sig:'y'}));return;}
    if(u.pathname==='/checkout'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{console.error('checkout',b.slice(0,300));res.end(JSON.stringify({approveUrl:'http://localhost:8088/#paid',number:'LM-TEST-1'}))});return;}
    const tok=(id)=>({token:'eyJ'+id+'.sig',prize:id,exp:Date.now()+7*864e5});
    if(u.pathname==='/checkin'){res.end(JSON.stringify({d:new Date().toISOString().slice(0,10),n:'n'+Date.now(),s:'s'}));return;}
    if(u.pathname==='/checkin/claim'){res.end(JSON.stringify(tok('w7')));return;}
    if(u.pathname==='/ref/me'){res.end(JSON.stringify({code:'ABCDEFGH123456',earned:1,ready:0,coupons:[]}));return;}
    if(u.pathname==='/ref/welcome'){res.end(JSON.stringify(tok('ref')));return;}
    if(u.pathname==='/gift-ideas'){res.end(JSON.stringify({ideas:[{label:'ديناصورات',query:'dinosaur toy'},{label:'رسم',query:'kids drawing set'},{label:'علوم',query:'kids science kit'}]}));return;}
    if(u.pathname==='/image-search'){res.end(JSON.stringify({query:'red backpack'}));return;}
    res.end('{}');return;}
  let f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
  if(!fs.existsSync(f)) f=path.join(root,'index.html');
  const ext=path.extname(f); res.setHeader('Content-Type',{'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream');
  res.end(fs.readFileSync(f));
}).listen(Number(process.argv[2]));
