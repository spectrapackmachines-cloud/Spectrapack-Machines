const fs=require('node:fs'),{join}=require('node:path');const rate=16000,count=rate*2,bytes=Buffer.alloc(44+count*2);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(count*2,40);
for(let i=0;i<count;i++){const t=i/rate,phase=t%.5,envelope=phase<.25?Math.min(1,phase/.02,(.25-phase)/.02):0;bytes.writeInt16LE(Math.round(7000*Math.sin(2*Math.PI*(t<1?880:660)*t)*envelope),44+i*2);}
fs.writeFileSync(join(__dirname,'alarm.wav'),bytes);
