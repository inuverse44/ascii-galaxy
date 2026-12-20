import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
const site = process.env.PAGES_DIR ?? "pages";
const output = process.env.BENCH_DIR ?? ".";
const mime={".js":"text/javascript",".html":"text/html",".png":"image/png"};
const serve=createServer((req,res)=>{
  const path = new URL(req.url,"http://localhost").pathname;
  const file=path==="/"?"/index.html":path;
  if(!/^\/(?:[a-z0-9-]+\/)?[a-z0-9.-]+$/i.test(file))return res.writeHead(404).end();
  try{res.writeHead(200,{"Content-Type":mime[file.match(/\.[^.]+$/)?.[0]]??"application/octet-stream"});res.end(readFileSync(site+file));}
  catch {res.writeHead(404).end();}
});
await new Promise(r=>serve.listen(0,"127.0.0.1",r));
const port=serve.address().port;
const browser=await chromium.launch({args: ["--single-process", "--no-zygote"]});
try {
  for(const viewport of [{width:1440,height:860},{width:390,height:844}].filter(v=>!process.argv[2]||v.width===Number(process.argv[2]))){
    const page=await browser.newPage({viewport,reducedMotion:"no-preference"});
    const errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/?still&measure`);
    await page.waitForFunction(()=>window.frameTimes?.length>0);
    const before=await page.evaluate(()=>window.equilibriumMeasurement());
    if(before.steps!==0)throw Error("started too early");
    await page.screenshot({path:`${output}/initial-${viewport.width}.png`});
    const result=await page.evaluate(async()=>{
      const measure=window.equilibriumMeasurement;
      const pause=document.querySelector("#playback-toggle");
      const start=performance.now();
      const initial=measure();
      const samples=[];
      const record=()=>{
        const {radii,...rest}=measure();
        samples.push({wall:(performance.now()-start)/1000,...rest,outer:radii.filter(r=>r>1.5*initial.r90).length/radii.length,hidden:document.hidden});
      };
      record();pause.click();
      const timer=setInterval(record,250);
      while(performance.now()-start<61000 || measure().steps<5040){
        if(performance.now()-start>67000)throw Error("simulation clock lagged at " + JSON.stringify(samples.at(-1)));
        await new Promise(r=>setTimeout(r,100));
      }
      clearInterval(timer);record();pause.click();
      return {samples, count:window.starCount(), fpsWorkP95:[...window.frameTimes].sort((a,b)=>a-b)[Math.floor(window.frameTimes.length*.95)]};
    });
    await page.screenshot({path:`${output}/final-${viewport.width}.png`});
    const first=result.samples[0], last=result.samples.at(-1);
    const max=key=>Math.max(...result.samples.map(key));
    const quality={viewport,wall:last.wall,steps:last.steps,time:last.time,r90Initial:first.r90,r90End:last.r90,
      maxDrift90:max(s=>Math.abs(s.r90/first.r90-1)),maxGrowth95:max(s=>s.r95/first.r95-1),maxOuter:max(s=>s.outer),msPaintP95:result.fpsWorkP95};
    if(errors.length||result.count!==480||result.samples.some(s=>s.hidden)||quality.maxDrift90>.15||quality.maxGrowth95>.25||quality.maxOuter>.05||last.time/last.wall<.34)
      throw Error(JSON.stringify({quality,errors}));
    await page.getByRole("button",{name:"Simulation settings"}).click();
    const validation=await page.getByRole("link",{name:/validation/i}).getAttribute("href");
    if(!validation)throw Error("validation route inaccessible");
    const route=await page.request.get(new URL(validation,page.url()).href);
    if(!route.ok())throw Error("validation returns an error");
    writeFileSync(`${output}/browser-${viewport.width}.json`,JSON.stringify({quality,...result},null,2));
    console.log(JSON.stringify(quality));
    await page.close();
  }
} finally {
  await browser.close();
  serve.close();
}
