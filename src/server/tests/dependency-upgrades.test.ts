import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {z} from 'zod';
import {decodeEventLogo} from '../event-branding.js';
import {slotSchema,type LabelInput} from '../labeling/types.js';
import {classifierJsonSchema} from '../labeling/classifier.js';

test('patched validators preserve strict typed-slot validation and Zod error handling',()=>{
  const slots={what:{value:'Learn SQL',source:'typed' as const}};
  assert.deepEqual(slotSchema.parse(slots),slots);
  for(const invalid of [
    {what:{value:'Learn SQL',source:'unexpected'}},
    {what:{value:'x'.repeat(4001),source:'typed'}},
    {what:{value:'Learn SQL',source:'typed',extra:true}},
  ]){
    const result=slotSchema.safeParse(invalid);
    assert.equal(result.success,false);
    if(!result.success)assert.ok(result.error instanceof z.ZodError);
  }
});

test('native classifier schemas keep shared, resolvable top-level references for both sides',()=>{
  for(const side of ['dream','give'] as const){
    const input:LabelInput={side,slots:{what:{value:'Help with SQL',source:'typed'}},chips:{},
      taxonomy:[{id:'role-sql-teacher',kind:'role',canonical:'SQL teacher',synonyms:[]}]};
    const schema=classifierJsonSchema(input);
    assert.equal(schema.additionalProperties,false);
    assert.ok(schema.$defs?.PersonTag);
    const walk=(value:unknown)=>{
      if(!value||typeof value!=='object')return;
      if('$ref' in value){
        const ref=String(value.$ref);
        assert.ok(ref.startsWith('#/$defs/'),ref);
        assert.ok(schema.$defs?.[ref.slice('#/$defs/'.length)],ref);
      }
      for(const child of Object.values(value))walk(child);
    };
    walk(schema);
    const fields=side==='dream'?['who_tags','self_tags']:['provider_tags','who_for_tags'];
    for(const field of fields){
      const definition=schema.properties?.[field];
      assert.ok(definition&&typeof definition==='object');
      assert.deepEqual(definition.items,{$ref:'#/$defs/PersonTag'});
    }
  }
});

test('patched image processing normalizes each supported logo format into a bounded PNG',async()=>{
  const image=sharp({create:{width:1024,height:768,channels:4,background:'#6346d5'}});
  for(const format of ['png','jpeg','webp'] as const){
    const bytes=await image.clone().toFormat(format).toBuffer();
    const normalized=await decodeEventLogo(bytes.toString('base64'));
    const metadata=await sharp(normalized).metadata();
    assert.equal(metadata.format,'png',format);
    assert.equal(metadata.width,512,format);
    assert.equal(metadata.height,384,format);
  }
  await assert.rejects(decodeEventLogo(Buffer.from('<svg/>').toString('base64')),/PNG, JPG or WebP/);
  await assert.rejects(decodeEventLogo('not-valid-base64'),/PNG, JPG or WebP/);
});
