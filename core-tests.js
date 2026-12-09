const fs=require('fs');const html=fs.readFileSync(require('path').join(__dirname,'..','bill-composer.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];

const core=script.split('/*CORE*/')[1].split('/*ENDCORE*/')[0];
const C=new Function(core+';return{toPaisa,priceRange,allowed,validatePrice,fmt,generate,validateBill,sigOf,buildXlsx,readXlsx,parseImport}')();
const assert=require('assert');const R=100;
let r=C.priceRange(100*R,1*R);assert.deepEqual([r.min,r.max],[110*R,120*R]);
r=C.priceRange(500*R,5*R);assert.deepEqual([r.min,r.max],[550*R,600*R]);
assert.deepEqual(C.allowed(101*R,5*R),[112*R,117*R]);
assert.throws(()=>C.priceRange(1*R,1*R));assert.throws(()=>C.validatePrice(100*R,1*R,109*R));assert.throws(()=>C.validatePrice(100*R,1*R,121*R));assert.throws(()=>C.validatePrice(500*R,5*R,551*R));
assert.equal(C.fmt(15600000),'Rs. 1,56,000');assert.equal(C.toPaisa('1,250.50'),125050);assert.throws(()=>C.toPaisa('1.005'));assert.throws(()=>C.toPaisa(true));
const P=(pid,cost,step,stock)=>({pid,name:pid,cost:cost*R,step:step*R,stock});
const cat=[P('A',400,5,20),P('B',900,5,10),P('C',190,1,30),P('D',850,5,8),P('E',60,1,50),P('F',150,1,15),P('G',320,5,12),P('H',450,5,6)];
const cm={};cat.forEach(p=>cm[p.pid]={cost:p.cost,step:p.step,stock:p.stock,active:true});
for(const [i,t] of [5500,12345,999,20000,33333,40010].entries()){const x=C.generate(t*R,cat,{seed:i});assert.equal(x.status,'found',t+x.msg);assert.equal(x.lines.reduce((a,l)=>a+l.qty*l.price,0),t*R);assert.deepEqual(C.validateBill(x.lines,cm,t*R),[])}
assert.equal(C.generate(75010*R,cat,{seed:1}).status,'exhausted');
assert.equal(C.generate(500*R,[P('X',100,1,1)]).status,'exhausted');
assert.equal(C.generate(5500*R,cat,{limitMs:0}).status,'limit');
// alternatives
const shown=new Set();for(let k=0;k<6;k++){const x=C.generate(9000*R,cat,{seed:k,exclude:shown});assert.equal(x.status,'found');assert(!shown.has(C.sigOf(x.lines)));shown.add(C.sigOf(x.lines))}
const one=[P('X',100,1,1)];const f1=C.generate(110*R,one);assert.equal(f1.status,'found');assert.equal(C.generate(110*R,one,{exclude:new Set([C.sigOf(f1.lines)])}).status,'exhausted');
assert.equal(C.generate(9000*R,cat,{minP:4,seed:2}).lines.length>=4,true);
assert(C.generate(9000*R,cat,{maxP:3,seed:2}).lines.length<=3);
// brute-force completeness
const two=[P('A',10,1,2),P('B',15,1,3)];const reach=new Set();
const g=p=>[0,...C.allowed(p.cost,p.step).flatMap(pr=>[...Array(p.stock)].map((_,q)=>pr*(q+1)))];
for(const a of g(two[0]))for(const b of g(two[1]))if(a+b)reach.add(a+b);
for(let t=1;t<200;t++){const x=C.generate(t*R,two,{seed:3});assert.equal(x.status==='found',reach.has(t*R),'t='+t)}
(async()=>{
 const rows=[['product_id','name','cost_price','stock','price_step','active','min_sell_price','max_sell_price'],['P1','Tee & <Co>',400,10,5,'yes',416,460],['P2','Cap',12.5,0,0.5,'no',null,null]];
 const bytes=C.buildXlsx('Products',rows);const sh=await C.readXlsx(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 assert.equal(sh.Products[1][1],'Tee & <Co>');assert.equal(sh.Products[1][2],400);
 let pv=C.parseImport(sh.Products,{});console.log(JSON.stringify({n:pv.new.length,e:pv.errors}));
 const ex={P1:{id:'P1',name:'Tee & <Co>',cost:40000,stock:10,step:500,active:true}};pv=C.parseImport(sh.Products,ex);assert.equal(pv.unchanged.length,1);
 const bad=[rows[0],['P1','',400,10,5,'yes'],['P2','A',-1,1.5,0,'maybe'],['P3','B','=1+1',1,1,'yes'],['P4','C',1,1,1,'yes'],['P5','D',100,1,1,'yes'],['P5','E',100,1,1,'yes']];
 pv=C.parseImport(bad,{});console.log(pv.errors.map(e=>e.row+':'+e.field).join(' '));assert.equal(pv.new.length,0);
 assert.throws(()=>C.parseImport([['product_id','name']],{}));
 // perf
 let s=1;const rnd=()=>(s=s*16807%2147483647)/2147483647;const big=[...Array(300)].map((_,i)=>P('P'+i,50+Math.floor(rnd()*2950),[1,5,10][Math.floor(rnd()*3)],1+Math.floor(rnd()*40)));
 const t0=Date.now();for(const t of [5500,48210,250000]){const x=C.generate(t*R,big,{seed:1,limitMs:20000});console.log(t,x.status,Date.now()-t0,'ms')}
 console.log('ALL OK');
})().catch(e=>{console.error(e);process.exit(1)});
