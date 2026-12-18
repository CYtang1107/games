const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 try{
 const page=await browser.newPage({viewport:{width:960,height:600}})
 page.on('pageerror',console.error)
 await page.goto(require('url').pathToFileURL(require('path').resolve('dist/index.html')).href)
 await page.waitForTimeout(450)
 await page.screenshot({path:'dist/opening.png'})
 await page.click('#sound')
 for(const [dx,dy,next] of [[-1.05,0,'02   /'],[-1.34,-1,'03   /'],[1.55,1.13,'again']]){
 await page.mouse.move(480,300);await page.mouse.down()
 await page.mouse.move(480+dx*600/6.6,300+dy*600/6.6);await page.mouse.up()
 await page.waitForFunction(s=>document.querySelector('#chapter').textContent.includes(s),next,{timeout:5000})
 }
 await page.waitForTimeout(250);await page.screenshot({path:'dist/ending.png'})
 await page.click('#reset')
 await page.waitForSelector('text=Memory 01 / 03',{timeout:2000})
 console.log('All memories and replay passed')
 }finally{await browser.close()}
})()

