"""Reproduce the comparison. Place the five dependencies experiment, dynamics,
refine, distill and ablation beside this script. CPU versions in requirements.txt."""
from experiment import *
from ablation import evaluate,rollout as episode
from dynamics import Local,train as model
def job(arg):
 key,r=arg
 reset=range(5000,5300)
 if key in ('wide','mixed','teacher'):
    return evaluate(key,r,reset)
 env=gym.make('gym_pusht/PushT-v0',obs_type='state',max_episode_steps=300)
 res=[]; paths={}; ids={}
 if key=='direct': net=train('uniform',r)
 if key=='local': f=model()
 for i in reset:
    if key=='direct': row,tr=rollout(net,env,i)
    else:
        controller=Local(f)
        row,tr=episode(controller,env,i)
        ids[i]=controller.decisions
    res.append([key,r,*row]); paths[i]=np.round(tr,6).tolist()
 env.close()
 Path(f'{key}-{r}.json').write_text(json.dumps(paths,separators=(',',':')))
 if ids: Path('decisions.json').write_text(json.dumps(ids,separators=(',',':')))
 print(key,sum(r[3] for r in res),np.mean([r[4] for r in res]),flush=True)
 return res
if __name__=='__main__':
 download()
 tasks=[('direct',17),('teacher',0),('local',0)]+[(k,r) for r in REPS for k in ('wide','mixed')]
 with ProcessPoolExecutor(max_workers=min(5,os.cpu_count() or 1)) as pool:
    runs=list(pool.map(job,tasks))
 with open('scores.csv','w',newline='') as f:
    w=csv.writer(f);w.writerow(['method','train_seed','reset_seed','success','steps','max_coverage','end_coverage'])
    for rows in runs:w.writerows(rows)
