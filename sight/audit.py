"""Standalone audit of packed public RGB evidence and CSV, no gym needed.
Run beside all five .bin files, vision.py and vision.csv. Requires numpy and cv2.
The T pose must be recoverable at every recorded decision from the stored
RGB shots alone. CSV entries are independently counted from these archives.
"""
from pathlib import Path
import struct,json,csv
import numpy as np
import cv2
from vision import locate,size
with open('vision.csv') as stream:
    scores={(r['method'],int(r['reset'])):r for r in csv.DictReader(stream)}
assert len(scores)==500
starts={};count=0
for method in ['single','periodic','always','selective','clear']:
    raw=Path(method+'.bin').read_bytes()
    offsets=struct.unpack_from('<101I',raw)
    assert offsets[0]==404 and offsets[-1]==len(raw)
    ok=steps=photos=decisions=0
    for j in range(100):
        b=raw[offsets[j]:offsets[j+1]]
        n=struct.unpack_from('<I',b)[0]
        r,ds=json.loads(b[4:4+n])
        seed,key,col,success,length,peak,last,plans,total,wait=r
        assert seed==j+8000 and method==key
        s=scores[(key,seed)]
        assert all(int(s[k])==v for k,v in [('steps',length),('success',success),('decisions',plans),('waiting',wait),('exposures',total),('mask_start',col)])
        assert abs(float(s['peak'])-peak)<1e-10 and abs(float(s['last'])-last)<1e-10
        assert success==int(last>.95) and (success or length==300)
        states=np.frombuffer(b,dtype='<u2',count=(length+1)*6,offset=4+n).reshape(-1,6)
        assert np.array_equal(starts.setdefault(seed,states[0]),states[0])
        assert abs(states[1:,5].max()/60000-peak)<1e-5
        png=np.frombuffer(b,dtype='u1',offset=4+n+states.nbytes)
        sheet=cv2.imdecode(png,1)[:,:,::-1]
        def frame(k):
            y=k//16*128;x=k%16*128
            return sheet[y:y+128,x:x+128].copy()
        ptr=0
        assert len(ds)==plans and sum(d[1]-d[0] for d in ds)==wait
        for i,(a,t,area,second,pose,point,pe,ae) in enumerate(ds):
            front=frame(ptr);ptr+=1
            assert size(front)==area
            if col>=0:assert (front[:,col:col+16]==[20,34,49]).all()
            expected=method=='always' or (method=='periodic' and i%3==0) or (method=='selective' and area<395)
            assert t==a+int(expected) and expected==(second!=0)
            if second==-1:
                assert t==length and pose is None
                continue
            if second==1:
                other=frame(ptr);ptr+=1
                start=col+44 if col<60 else col-44
                assert (other[:,start:start+16]==[20,34,49]).all()
                front[:,col:col+16]=other[:,col:col+16]
            new=locate(front)
            assert new is not None and np.allclose(new,pose,atol=1e-5,rtol=0)
            assert 0<=point<36
            decisions+=1
        assert ptr==total
        ok+=success;steps+=length;photos+=total
    count+=photos
    print(method,ok,'/ 100',steps/100,'mean steps',photos,'images',decisions,'poses')
print(count,'exposures verified')
