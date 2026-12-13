/* Local file exchange only. No Archicad connection or model commands. */
(function(root){'use strict';
const text=v=>{if(v==null)return '';if(typeof v==='object')throw Error('Formula, rich-text or linked cells must be exported as plain values first.');return String(v).trim();};
function delimited(input,separator){
 const out=[];
 let row=[],value='',quoted=false;
 const limitError='Use at most 10,000 rows and 250 columns.';
 input=input.replace(/^\uFEFF/,'');
 for(let i=0;i<input.length;i++){
  if(out.length===10000)throw Error(limitError);
  const c=input[i];
  if(c==='"'){
   if(quoted&&input[i+1]==='"'){value+='"';i++;}
   else if(!quoted&&value!=='')throw Error('Unexpected quote in schedule.');
   else quoted=!quoted;
  }else if(!quoted&&c===separator){
   if(row.length===249)throw Error(limitError);
   row.push(value);
   value='';
  }else if(!quoted&&(c==='\r'||c==='\n')){
   if(c==='\r'&&input[i+1]==='\n')i++;
   row.push(value);
   out.push(row);
   row=[];
   value='';
  }else value+=c;
 }
 if(quoted)throw Error('Unclosed quoted field.');
 if(value||row.length){row.push(value);out.push(row);}
 return out;
}
const fields=['id','sourceId','kind','height','width','qty','floor','room','glazing','glazingColour','frameColour','notes'];
const writable=['glazing','glazingColour','frameColour','notes'];
function project(table,o){if(!Array.isArray(table)||table.length>10000)throw Error('Invalid schedule table.');const factor={mm:1,cm:10,m:1000,in:25.4}[o.units];if(!factor)throw Error('Choose the dimension units.');const start=Number(o.headerRow),end=o.lastRow?Number(o.lastRow):table.length;if(!Number.isInteger(start)||start<1||!Number.isInteger(end)||end<=start||end>table.length)throw Error('Check header and last data row.');if(!o.sourceHash||!o.sheet)throw Error('Source file identity is required.');const m=o.mapping,get=(r,k)=>m[k]>=0?text(r[m[k]]):'';for(const k of ['id','height','width'])if(!(Number.isInteger(m[k])&&m[k]>=0))throw Error('Map '+k+'.');const rows=[],seen=new Set(),ids=new Set();for(let index=start;index<end;index++){const r=table[index]||[];if(r.every(v=>v==null||v===''))continue;const id=get(r,'id'),sourceId=get(r,'sourceId')||id;if(!id||!sourceId)throw Error('Row '+(index+1)+': missing opening / source ID.');if(seen.has(sourceId)||ids.has(id))throw Error('Duplicate opening or source ID: '+id+'. Export one unique element per row.');seen.add(sourceId);ids.add(id);const kindRaw=get(r,'kind')||o.defaultKind,kind=/^window$/i.test(kindRaw)?'Window':/^door$/i.test(kindRaw)?'Door':null;if(!kind)throw Error('Row '+(index+1)+': choose Window or Door; map mixed schedules explicitly.');const height=Number(get(r,'height'))*factor,width=Number(get(r,'width'))*factor,qty=get(r,'qty')?Number(get(r,'qty')):1;if(!(height>0&&height<=30000&&width>0&&width<=30000&&Number.isInteger(qty)&&qty>0&&qty<=10000))throw Error('Row '+(index+1)+': invalid dimensions or quantity. Use plain numbers without unit suffixes.');const row={key:'archicad-'+(index+1)+'-'+o.sourceHash.slice(0,16),id,kind,room:get(r,'room'),floor:get(r,'floor'),elevation:'',config:'',qty,height,width,basis:'Internal window size',clearH:0,clearW:0,subsill:0,subsillMode:'Not required',confirmed:false,handing:'TBC',glazingLayers:get(r,'glazing')||'TBC',glazing:get(r,'glazingColour')||'TBC',frameColour:get(r,'frameColour')||'TBC',notes:get(r,'notes'),archicad:{sourceHash:o.sourceHash,sourceId,sourceRow:index+1,sheet:o.sheet}};rows.push(row);}if(!rows.length||rows.length>3000)throw Error('Import 1–3,000 opening rows.');return {version:1,p:{project:o.projectName||'Archicad schedule',measurementBasis:'Internal window size',clearH:0,clearW:0,notes:'Archicad file exchange: check dimension basis, configuration, handing and specifications before confirming openings.',archicadSource:{sourceHash:o.sourceHash,sheet:o.sheet,mapping:{...m},headerRow:start,units:o.units}},rows,quotes:{},docs:[],procurement:[],preorder:{}};}
function returnPlan(table,p,o){if(!p||p.version!==1||!Array.isArray(p.rows)||p.rows.length>3000)throw Error('Choose a WinMatch project JSON.');const source=p.p?.archicadSource;if(!source||source.sourceHash!==o.sourceHash||source.sheet!==o.sheet)throw Error('Use the exact original workbook and worksheet used for this import. Project source identity does not match.');if(!o.confirmTextProperties)throw Error('Confirm that the mapped destinations are editable Archicad text properties.');const selected=Object.entries(o.mapping).filter(([f,c])=>writable.includes(f)&&Number.isInteger(c)&&c>=0);if(!selected.length)throw Error('Map at least one reviewed property.');const sourceCols=new Set(Object.entries(source.mapping).filter(([k,c])=>!writable.includes(k)&&c>=0).map(([,c])=>c)),dest=new Set();for(const [,c]of selected){if(sourceCols.has(c)||dest.has(c))throw Error('Each property needs its own destination column; identifiers and dimension columns cannot be changed.');dest.add(c);}const changes=[],seen=new Set();let skipped=0;for(const r of p.rows){const a=r.archicad;if(!a||a.sourceHash!==o.sourceHash||a.sheet!==o.sheet){skipped++;continue;}if(r.qty!==1)throw Error(r.id+': return requires one element per row, quantity 1.');if(seen.has(a.sourceId))throw Error('Duplicate source identity in returned project.');seen.add(a.sourceId);const index=Number(a.sourceRow)-1,row=table[index];if(!row||index<source.headerRow)throw Error('Original source row is unavailable.');const identityCol=source.mapping.sourceId>=0?source.mapping.sourceId:source.mapping.id;if(text(row[identityCol])!==a.sourceId)throw Error('Original element identity changed at row '+a.sourceRow+'.');for(const [field,column]of selected){const after=text(r[field==='glazing'?'glazingLayers':field==='glazingColour'?'glazing':field]);if(!after||after==='TBC')continue;const before=text(row[column]);if(before!==after)changes.push({id:r.id,sourceId:a.sourceId,row:a.sourceRow,column:column+1,field,before,after});}}if(!seen.size)throw Error('No matching Archicad elements in this project.');return {changes,matched:seen.size,skipped};}
root.WinMatchArchicad={delimited,project,returnPlan,fields,writable,text};
})(typeof window==='undefined'?globalThis:window);
