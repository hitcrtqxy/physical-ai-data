/*
 * Physical AI · PushT live in the browser.
 * C reimplementation of the setup and PD update from Gym-PushT 0.1.8
 * (Hugging Face, Apache-2.0). No Python interpreter, renderer or scoring.
 * Physics from the Chipmunk2D source distributed with Pymunk 6.11.1.
 * See NOTICE.txt for licenses. All exported functions use simulation units.
 */
#include <chipmunk/chipmunk.h>

static cpSpace *world;
static cpBody *pusher, *tee;
static cpShape *shapes[7];
static int contacts, walls;
static cpVect point, impulse;
static double out[16];

// Hard assertions are fatal in the WASM reactor. No stdio runtime needed.
void cpMessage(const char *c,const char *f,int line,int e,int h,const char *m,...){
    __builtin_trap();
}

static void colliding(cpArbiter *arb, cpSpace *space, cpDataPointer user) {
    cpBody *a, *b;
    cpArbiterGetBodies(arb, &a, &b);
    if (a!=tee && b!=tee) return;
    if (a!=pusher && b!=pusher) {
        walls += cpArbiterGetCount(arb);
        return;
    }
    cpContactPointSet set=cpArbiterGetContactPointSet(arb);
    contacts += set.count;
    // Last point on the T, summed impulses on the T from the pusher.
    if (set.count) point=a==tee?set.points[set.count-1].pointA:set.points[set.count-1].pointB;
    cpVect total=cpArbiterTotalImpulse(arb);
    impulse=cpvadd(impulse, a==tee?total:cpvneg(total));
}

static void clearContacts(void) {
    contacts=walls=0;
    point=impulse=cpvzero;
}

static void teardown(void) {
    if (!world) return;
    for (int i=6; i>=0; --i) {
        cpSpaceRemoveShape(world,shapes[i]);
        cpShapeFree(shapes[i]);
    }
    cpSpaceRemoveBody(world,tee);
    cpSpaceRemoveBody(world,pusher);
    cpBodyFree(tee);
    cpBodyFree(pusher);
    cpSpaceFree(world);
    world=NULL;
}

static void wall(int n, double ax,double ay,double bx,double by) {
    cpBody *staticbody=cpSpaceGetStaticBody(world);
    shapes[n]=cpSpaceAddShape(world,cpSegmentShapeNew(staticbody,cpv(ax,ay),cpv(bx,by),2));
}

double *observe(void) {
    cpVect p=cpBodyGetPosition(pusher), b=cpBodyGetPosition(tee), u=cpBodyGetVelocity(pusher), v=cpBodyGetVelocity(tee);
    out[0]=p.x;out[1]=p.y;out[2]=b.x;out[3]=b.y;out[4]=cpBodyGetAngle(tee);
    out[5]=contacts;out[6]=walls;out[7]=point.x;out[8]=point.y;
    out[9]=impulse.x;out[10]=impulse.y;
    out[11]=u.x;out[12]=u.y;out[13]=v.x;out[14]=v.y;out[15]=cpBodyGetAngularVelocity(tee);
    return out;
}

double *restart(double px, double py, double x, double y, double angle, int raw, double moment) {
    teardown();
    world=cpSpaceNew();
    cpSpaceSetGravity(world,cpvzero);
    cpSpaceSetDamping(world,0);
    wall(0,5,506,5,5);
    wall(1,5,5,506,5);
    wall(2,506,5,506,506);
    wall(3,5,506,506,506);
    pusher=cpBodyNewKinematic();
    cpBodySetPosition(pusher,cpv(256,400));
    cpSpaceAddBody(world,pusher);
    shapes[4]=cpSpaceAddShape(world,cpCircleShapeNew(pusher,15,cpvzero));
    // The reference sets a Python attribute on bodies, not shape friction.
    // Keep shape friction at Chipmunk's default. Retain legacy box inertia.
    const cpVect cross[4]={{-60,30},{60,30},{60,0},{-60,0}};
    const cpVect stem[4]={{-15,30},{-15,120},{15,120},{15,30}};
    tee=cpBodyNew(1,2*cpMomentForPoly(1,4,cross,cpvzero,0));
    shapes[5]=cpPolyShapeNew(tee,4,cross,cpTransformIdentity,0);
    shapes[6]=cpPolyShapeNew(tee,4,stem,cpTransformIdentity,0);
    cpBodySetCenterOfGravity(tee,cpvmult(cpvadd(cpShapeGetCenterOfGravity(shapes[5]),cpShapeGetCenterOfGravity(shapes[6])),0.5));
    cpBodySetAngle(tee,0);
    cpBodySetPosition(tee,cpv(256,300));
    cpSpaceAddBody(world,tee);
    cpSpaceAddShape(world,shapes[5]);
    cpSpaceAddShape(world,shapes[6]);
    cpSpaceAddCollisionHandler(world,0,0)->postSolveFunc=colliding;
    cpBodySetPosition(pusher,cpv(px,py));
    // Legacy Gym initializers set position before rotating about the COM.
    if (raw) cpBodySetPosition(tee,cpv(x,y));
    cpBodySetAngle(tee,angle);
    if (!raw) cpBodySetPosition(tee,cpv(x,y));
    clearContacts();
    cpSpaceStep(world,0.01);
    if (moment!=3000) cpBodySetMoment(tee,moment);
    clearContacts();
    return observe();
}

double *advance(double ax,double ay) {
    clearContacts();
    const cpVect target=cpv(ax,ay);
    for (int i=0;i<10;i++) {
        cpVect p=cpBodyGetPosition(pusher), v=cpBodyGetVelocity(pusher);
        cpVect a=cpvsub(cpvmult(cpvsub(target,p),100),cpvmult(v,20));
        cpBodySetVelocity(pusher,cpvadd(v,cpvmult(a,0.01)));
        cpSpaceStep(world,0.01);
    }
    return observe();
}
