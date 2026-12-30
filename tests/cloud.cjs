// Online smoke test for the widget staging directory, in a fresh Chrome profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage();
    const key='w8k.catalog';
    await page.goto(pathToFileURL(path.resolve(__dirname,'../dist/widget/index.html')).href);
    await page.waitForFunction(k=>!!localStorage.getItem(k),key,{timeout:20000});
    const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const data=await read();
    assert.ok(data.items.length && Date.parse(data.updated));
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>document.querySelectorAll('nav button').length>0);
    assert.deepEqual(await read(),data);
    console.log('PASS online catalog and offline cache',data.updated,data.items.length);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
