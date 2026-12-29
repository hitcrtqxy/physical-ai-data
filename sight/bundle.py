"""Build .bin archives from the 500 rollouts; raw camera inputs are lossless.
A file begins with 101 uint32 byte offsets. Each episode contains a uint32
JSON length, JSON [score, decisions], six uint16 per frame (4 coordinates
offset by 128 & scaled by 64, yaw x10000, coverage x60000), then a PNG.
A 16-column PNG sheet holds all 128x128 RGB exposures in chronological order.
"""
import json,struct,zlib
import cv2,numpy as np
from pathlib import Path
def chunk(key,data):
 return struct.pack('>I',len(data))+key+data+struct.pack('>I',zlib.crc32(key+data))
def encode(rgb):
 # All colours in these observations fit an indexed palette. Verify losslessly.
 h,w,_=rgb.shape
 px=(rgb[:,:,0].astype('u4')<<16)|(rgb[:,:,1].astype('u4')<<8)|rgb[:,:,2]
 pal,ids=np.unique(px.ravel(),return_inverse=True)
 assert len(pal)<=256
 rows=np.zeros((h,w+1),'u1');rows[:,1:]=ids.reshape(h,w)
 data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,3,0,0,0))
 data+=chunk(b'PLTE',(pal[:,None]>>[16,8,0]).astype('u1').tobytes())
 data+=chunk(b'IDAT',zlib.compress(rows.tobytes(),7))+chunk(b'IEND',b'')
 assert np.array_equal(cv2.imdecode(np.frombuffer(data,'u1'),1)[:,:,::-1],rgb)
 return data
def build(key):
 row,path,ds=json.loads(Path('frames/'+key+'.json').read_text())
 t=np.array(path)
 assert len(path)==row[4]+1 and row[3]==int(row[6]>.95)
 assert len(ds)+sum(d[3]==1 for d in ds)==row[8]
 assert np.isclose(t[-1,-1],row[6],atol=1e-6)
 q=np.rint((t[:,1:]+[128,128,128,128,0,0])*[64,64,64,64,10000,60000])
 assert np.all((q>=0)&(q<65536))
 js=json.dumps([row,ds],separators=(',',':')).encode()
 rgb=cv2.imread('frames/'+key+'.png')[:,:,::-1]
 return struct.pack('<I',len(js))+js+q.astype('<u2').tobytes()+encode(rgb)
if __name__=='__main__':
 for method in ['single','selective','always','periodic','clear']:
    buffers=[build(method+'-'+str(x)) for x in range(8000,8100)]
    index=np.cumsum([404]+list(map(len,buffers))).astype('<u4')
    Path(method+'.bin').write_bytes(index.tobytes()+b''.join(buffers))
    print(method,index[-1],flush=True)
