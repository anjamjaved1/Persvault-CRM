import {mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Layers} from 'lucide-react';
const output=new URL('../public/icons/',import.meta.url);await mkdir(output,{recursive:true});
for(const [filename,size] of [['icon-192.png',192],['icon-512.png',512],['apple-touch-icon.png',180],['app-1024.png',1024]]){
 const inset=Math.round(size*.22),inner=size-2*inset;
 const logo=Buffer.from(renderToStaticMarkup(React.createElement(Layers,{size:inner,color:'#ffffff',strokeWidth:1.5})));
 await sharp({create:{width:size,height:size,channels:4,background:'#176b53'}}).composite([{input:await sharp(logo).png().toBuffer(),left:inset,top:inset}]).png().toFile(new URL(filename,output).pathname.replace(/^\/([A-Z]:)/i,'$1'));
}
