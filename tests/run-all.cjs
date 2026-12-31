'use strict';
// A single command that works on Windows, macOS and Linux without a shell
// or package manager. Sequential execution keeps peak memory bounded.
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const files=fs.readdirSync(__dirname)
 .filter(name=>name.endsWith('.cjs')&&name!=='stream-endurance.cjs'&&name!==path.basename(__filename))
 .sort();
const runs=[...files.map(name=>[name]),['stream-endurance.cjs'],['stream-endurance.cjs','--worker']];
const failed=[];
for(const [file,...args] of runs){
 const name=[file,...args].join(' ');
 process.stdout.write('\n['+name+']\n');
 const child=spawnSync(process.execPath,['--max-old-space-size=384',path.join(__dirname,file),...args],
  {cwd:path.resolve(__dirname,'..'),stdio:'inherit',shell:false});
 if(child.status!==0){
  failed.push(name);console.error('FAIL',name,child.error||child.signal||child.status)
 }
}
console.log('\n'+(runs.length-failed.length)+'/'+runs.length+' suites passed');
if(failed.length){console.error('Failed:',failed.join(', '));process.exitCode=1}
