import { test } from "node:test";
import assert from "node:assert/strict";
import { VisualDeck, projectFiles } from "../../apps/web/src/components/presentations/project.ts";

const text = {
  kind:"text", text:'A "quoted" term, \\ and </script>', x:25, y:75, size:32, font:"Arial",
  color:"#212121", bold:true, italic:false, step:1
};
const page={title:"Lecture",notes:"Wait for answers",layers:[text]};
const deck={width:1440,height:1080,title:"Lecture",background:"#ffffff",pages:[page],media:{}};

test("an imported 4:3 deck keeps 25 slides, notes and click builds in the native project",()=>{
  const files=projectFiles({...deck,pages:Array(25).fill(page)});
  const read=path=>new TextDecoder().decode(files[path]);
  assert.match(read("src/presentation.ts"),/width: 1440, height: 1080/);
  const source=read("src/slides/Slide25.ts");
  assert.ok(source.includes("Text("+JSON.stringify(text.text)));
  assert.ok(source.includes(page.notes));
  assert.match(source,/FadeIn\(item1, 300\)/);
});

test("image layers require matching assets and portable local filenames",()=>{
  const layer={kind:"image",x:0,y:0,w:320,h:240,file:"diagram.png"};
  const pageWithImage={...page,layers:[layer]};
  const input={...deck,pages:[pageWithImage]};
  assert.equal(VisualDeck.safeParse(input).success,false);
  const data="data:image/png;base64,YQ==";
  assert.deepEqual(projectFiles({...input,media:{"diagram.png":data}})["public/media/diagram.png"],Uint8Array.of(97));
  assert.equal(VisualDeck.safeParse({...deck,media:{"../diagram.png":data}}).success,false);
  assert.equal(VisualDeck.safeParse({...deck,media:{"diagram.png":"https://example.org/image"}}).success,false);
});

test("a visual project cannot inject expressions through numerical properties",()=>{
  assert.throws(()=>projectFiles({...deck,pages:[{...page,layers:[{...text,size:"32 + 32"}]}]}));
});
