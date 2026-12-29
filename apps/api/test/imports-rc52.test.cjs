const {test}=require('node:test');const assert=require('node:assert/strict');const ExcelJS=require('exceljs');const {parseWorkbook}=require('../dist/modules/imports/workbook');
async function file(rows){const w=new ExcelJS.Workbook();const s=w.addWorksheet('Import');for(const r of rows)s.addRow(r);return {originalname:'test.xlsx',buffer:Buffer.from(await w.xlsx.writeBuffer())};}
const h=['phone','full_name'];
test('RC52 text and physical row numbers',async()=>{const r=await parseWorkbook(await file([h,['09000000001','Test'],[],['09000000002','Other']]),h);assert.deepEqual(r.numbers,[2,4]);assert.equal(r.rows[0].phone,'09000000001');});
test('RC52 wrong header',async()=>assert.rejects(parseWorkbook(await file([['wrong','full_name'],['a','b']]),h)));
test('RC52 formula rejected',async()=>assert.rejects(parseWorkbook(await file([h,[{formula:'1+1',result:2},'Test']]),h)));
test('RC52 numeric phone rejected',async()=>assert.rejects(parseWorkbook(await file([h,[900000001,'Test']]),h)));
test('RC52 malformed archive',async()=>assert.rejects(parseWorkbook({originalname:'test.xlsx',buffer:Buffer.from('bad')},h)));
test('RC52 empty workbook data',async()=>assert.rejects(parseWorkbook(await file([h]),h)));
