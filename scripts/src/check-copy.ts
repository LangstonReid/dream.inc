import ts from 'typescript';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../..');
const dir=path.join(root,'artifacts/dream/src');
const findings:string[]=[];
async function visitDir(dir:string){
  for(const ent of await readdir(dir,{withFileTypes:true})){
    const file=path.join(dir,ent.name);
    if(ent.isDirectory())await visitDir(file);
    else if(/\.tsx?$/.test(file)){
      const source=await readFile(file,'utf8');
      const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
      const attendee=/\/(?:attendee|onboard)\//.test(file)||/\/(?:Profile|Matches|Messages|Settings|Invite)\.tsx$/.test(file);
      function scan(node:ts.Node){
        if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isJsxText(node)){
          const value=node.text;
          // Import paths, keys and class names are not presented to attendees.
          const p=node.parent;
          const nonCopy=ts.isImportDeclaration(p)||ts.isExportDeclaration(p)||
            (ts.isPropertyAssignment(p)&&p.name===node)||(ts.isJsxAttribute(p)&&['className','id','type','href','src','to','key'].includes(p.name.getText(ast)));
          if(!nonCopy&&(value.includes('\u2014')||(attendee&&/\b(?:AI|algorithm|model|generated)\b/i.test(value)))){
            const line=ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1;
            findings.push(`${path.relative(root,file)}:${line}`);
          }
        }
        ts.forEachChild(node,scan);
      }
      scan(ast);
    }
  }
}
await visitDir(dir);
if(findings.length){process.stderr.write(`Copy policy violations (existing UI remains unchanged):\n${findings.join('\n')}\n`);process.exitCode=1;}
else process.stdout.write('Copy policy passed\n');
