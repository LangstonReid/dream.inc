import ts from 'typescript';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'../..');
const source=path.join(root,'artifacts/dream/src');
const files=[],findings=[];
async function collect(relative){
  try{
    for(const entry of await readdir(path.join(source,relative),{withFileTypes:true})){
      const child=path.join(relative,entry.name);
      if(entry.isDirectory())await collect(child);
      else if(/\.(ts|tsx)$/.test(child))files.push(child);
    }
  }catch(error){if(error.code!=='ENOENT')throw error;}
}
for(const dir of ['components/landing','sections/landing','visuals/landing','hooks/landing'])await collect(dir);
files.push('content/landing.ts','pages/Landing.tsx');
const banned=/\u2014|\b(?:magic(?:al)?|AI|algorithm|machine learning|unlock|supercharge|seamless|leverage|revolutioni[sz]e|game-?changing)\b/i;
for(const file of files){
  const text=await readFile(path.join(source,file),'utf8');
  const ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,file.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const report=(node,message)=>findings.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1}: ${message}`);
  function scan(node){
    if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isTemplateHead(node)||
      ts.isTemplateMiddle(node)||ts.isTemplateTail(node)||ts.isJsxText(node)){
      const parent=node.parent;
      const nonCopy=ts.isImportDeclaration(parent)||ts.isExportDeclaration(parent)||
        (ts.isPropertyAssignment(parent)&&parent.name===node)||
        (ts.isJsxAttribute(parent)&&!['alt','title','aria-label','placeholder'].includes(parent.name.getText(ast)));
      // The supplied partner proper name is not a claim about how Dream works.
      const value=node.text.replaceAll('Najoh.ai','Najoh');
      if(!nonCopy&&banned.test(value))report(node,'Banned character or wording in landing copy');
      if(file!=='content/landing.ts'&&/\d/.test(value)){
        let ancestor=node,attribute;
        while(ancestor&&!ts.isSourceFile(ancestor)){
          if(ts.isJsxAttribute(ancestor)){attribute=ancestor;break;}
          ancestor=ancestor.parent;
        }
        if((ts.isJsxText(node)||ts.isJsxExpression(parent)||
          (attribute&&['alt','title','aria-label','placeholder'].includes(attribute.name.getText(ast))))&&!nonCopy&&
          (!attribute||['alt','title','aria-label','placeholder'].includes(attribute.name.getText(ast)))){
          report(node,'Move displayed numeric copy into content/landing.ts');
        }
      }
    }
    ts.forEachChild(node,scan);
  }
  scan(ast);
}
const configSource=stripTypeScriptTypes(await readFile(path.join(source,'content/landing.ts'),'utf8'))
  .replaceAll('import.meta.env.MODE',JSON.stringify('production'));
const config=await import(`data:text/javascript;base64,${Buffer.from(configSource).toString('base64')}`);
assert.equal(config.IS_PRODUCTION,true);
assert.equal(config.showStat({verified:false}),false,'Unverified statistics can render in production');
assert.equal(config.showStat({verified:true}),true);
assert.equal(config.HERO_PROOF.verified,true,'Owner-confirmed hero figures lost approval');
assert(config.PILOTS.every(pilot=>pilot.verified),'Owner-confirmed pilot figures lost approval');
assert.equal(config.PILOT_LOGOS.permissionConfirmed,true,'Owner-approved pilot names lost approval');
if(findings.length){console.error(findings.join('\n'));process.exitCode=1;}
else console.log(`Landing copy policy passed across ${files.length} files; production evidence gates passed.`);
