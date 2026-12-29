import {BadRequestException} from '@nestjs/common';
const ExcelJS=require('exceljs');
const yauzl=require('yauzl');
const maxUploadMb = process.env.VERCEL ? 4 : 5;
export const MAX_UPLOAD=maxUploadMb*1024*1024;
const MAX_EXPANDED=24*1024*1024;
function invalid(message:string):never{throw new BadRequestException(message);}
// Read every entry before handing the archive to the workbook parser.
export function inspectZip(buffer:Buffer):Promise<void>{return new Promise((resolve,reject)=>{
 let zip:any;let done=false;let count=0;let total=0;const names=new Set<string>();
 const fail=()=>{if(done)return;done=true;try{zip?.close();}catch{}reject(new BadRequestException('Invalid or oversized XLSX archive'));};
 yauzl.fromBuffer(buffer,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(err:any,z:any)=>{
 if(err)return fail();zip=z;z.on('error',fail);z.on('end',()=>{if(done)return;if(!names.has('[Content_Types].xml')||!names.has('xl/workbook.xml'))return fail();done=true;resolve();});
 z.on('entry',(e:any)=>{if(done)return;const n=e.fileName;if(++count>128||names.has(n)||n.includes('..')||n.startsWith('/')||(e.generalPurposeBitFlag&1)||e.uncompressedSize>MAX_EXPANDED||total+e.uncompressedSize>MAX_EXPANDED||/externalLinks|vbaProject|embeddings/i.test(n))return fail();names.add(n);if(n.endsWith('/')){z.readEntry();return;}z.openReadStream(e,(error:any,stream:any)=>{if(error)return fail();let size=0;const chunks:Buffer[]=[];stream.on('error',fail);stream.on('data',(chunk:Buffer)=>{if(done)return;size+=chunk.length;total+=chunk.length;if(total>MAX_EXPANDED||size>e.uncompressedSize){stream.destroy();fail();return;}if(/\.(xml|rels)$/i.test(n))chunks.push(chunk);});stream.on('end',()=>{if(done)return;if(size!==e.uncompressedSize)return fail();const xml=Buffer.concat(chunks).toString('utf8');if(/<!DOCTYPE|<!ENTITY|TargetMode\s*=\s*["']External/i.test(xml))return fail();if(/^xl\/worksheets\/[^/]+\.xml$/.test(n)){for(const m of xml.matchAll(/\br\s*=\s*["']([A-Z]*)(\d+)["']/g)){if(Number(m[2])>10001||m[1].length>2)return fail();}}z.readEntry();});});});z.readEntry();});});}
export async function parseWorkbook(file:any,headers:string[]):Promise<{rows:any[];numbers:number[]}>{
 if(!file||!Buffer.isBuffer(file.buffer)||!file.buffer.length||file.buffer.length>MAX_UPLOAD||typeof file.originalname!=='string'||!/\.xlsx$/i.test(file.originalname))invalid(`A valid .xlsx file up to ${maxUploadMb} MB is required`);
 await inspectZip(file.buffer);const workbook=new ExcelJS.Workbook();try{await workbook.xlsx.load(file.buffer);}catch{invalid('Malformed XLSX workbook');}
 if(workbook.worksheets.length!==1)invalid('Exactly one worksheet required');const sheet=workbook.worksheets[0];if(sheet.rowCount>10001||sheet.columnCount>headers.length)invalid('Unexpected worksheet dimensions');
 const rows:any[]=[];const numbers:number[]=[];
 const value=(cell:any)=>{const v=cell.value;if(v===null||v===undefined)return undefined;if(typeof v==='string')return v.trim()?v:undefined;if(typeof v==='object'&&('formula' in v||'sharedFormula' in v))invalid('Formula cells are not allowed');invalid('Only text cells are allowed; format phone and plate as Text');};
 headers.forEach((h,i)=>{if(value(sheet.getRow(1).getCell(i+1))!==h)invalid('Invalid header: expected '+h);});
 sheet.eachRow({includeEmpty:false},(row:any,n:number)=>{if(n===1)return;const out:Record<string,string>={};headers.forEach((h,i)=>{const v=value(row.getCell(i+1));if(v!==undefined)out[h]=v;});if(!Object.keys(out).length)return;if(rows.length>=1000)invalid('Maximum 1000 data rows');rows.push(out);numbers.push(n);});
 if(!rows.length)invalid('Workbook contains no data rows');return {rows,numbers};
}
