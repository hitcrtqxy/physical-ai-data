"""Known T shape + fixed colour. Estimate its pose from an RGB array only.
Gym PushT renders at 512 then downsamples to 128. Nothing here reads a simulator,
time, initial condition, trajectory or score. The T can be partly offscreen.
"""
import cv2
import numpy as np
from math import atan2,cos,sin,pi
cv2.setNumThreads(1)
W=128
# In local block coordinates, simulator-unit T outline, expanded by the
# renderer's two-unit rim. Adjacent mask transitions mark subpixel edges.
BOUND=np.array([[-62,-2],[62,-2],[62,32],[17,32],[17,122],[-17,122],[-17,32],[-62,32]])
END=np.roll(BOUND,-1,axis=0)
LX,LY=np.minimum(BOUND,END).T
HX,HY=np.maximum(BOUND,END).T
VX=HX==LX
def segment(rgb):
    return cv2.inRange(rgb,(110,130,148),(149,170,195))
def size(rgb):
    return cv2.countNonZero(segment(rgb))
def edges(rgb,stack):
    hidden=(rgb[:,:,0]<110) # masked pixels and robot
    samples=[]
    for axis in (0,1):
        diff=(np.diff(stack,axis=axis)!=0)&~(np.diff(hidden,axis=axis)|np.take(hidden,range(W-1),axis=axis))
        j,i=np.nonzero(diff)
        samples.append(np.c_[i+.5*axis,j+.5*(1-axis)])
    return (np.concatenate(samples)+.5)*512/W-.5
def initialize(seg):
    m=cv2.moments(seg,binaryImage=True); z=m['m00']
    if z<5:return None
    x,y=m['m10']/z,m['m01']/z
    phi=.5*atan2(2*m['mu11'],m['mu20']-m['mu02'])
    c,s=cos(phi),sin(phi)
    # Orient long axis toward the narrow end using its third moment.
    skew=c**3*m['mu30']+3*c*c*s*m['mu21']+3*c*s*s*m['mu12']+s**3*m['mu03']
    if skew<0:phi+=pi
    a=phi-pi/2
    p=(np.array([x,y])+.5)*512/W-.5
    # 41 is the silhouette centroid of the outlined T. Do not use 45 (COM).
    return p+np.array([sin(a),-cos(a)])*41,a
def locate(rgb):
    seg=segment(rgb); p0=initialize(seg)
    if p0 is None:return None
    p,a=p0
    edge=edges(rgb,seg)
    # Robust point-to-line ICP. Only use visible, valid mask transitions.
    for it in range(5):
        c,s=cos(a),sin(a)
        R=np.array([[c,-s],[s,c]])
        x,y=((edge-p)@R).T
        dd=(np.maximum(x[:,None]-HX,0)+np.minimum(x[:,None]-LX,0))**2
        dd+=(np.maximum(y[:,None]-HY,0)+np.minimum(y[:,None]-LY,0))**2
        j=np.argmin(dd,axis=1)
        dist=dd[np.arange(len(j)),j]
        dx=VX[j];dy=~dx
        b=np.where(dx,x-LX[j],y-LY[j])
        A=np.stack((dx,dy,np.where(dx,-y,x)),axis=1)
        weight=1/(1+dist/(8 if it<2 else 3)**2)
        B=A.T*weight
        u,v,w=np.linalg.solve(B@A+np.diag([.02,.02,100]),B@b)
        p=p+R@np.array([u,v]);a+=w
        if abs(u)+abs(v)+abs(w)*45<.005:break
    return np.array([p[0],p[1],a%(2*pi)])
