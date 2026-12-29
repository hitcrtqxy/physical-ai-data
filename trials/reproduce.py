#!/usr/bin/env python3
"""Reproduce Physical AI / 21 comparisons. Python 3.9+, standard library only.

Run python3 reproduce.py > trials.csv
By default reads adjacent site files or downloads 6 original public JSON files.
Run python3 reproduce.py --root /path/to/site > trials.csv for local-only.
Original samples, authors and licenses: see each source URL's metadata, and
https://hitcrtqxy.github.io/physical-ai-data/trials/#method .
All times are seconds within the website clip. Metrics describe 1-D signal
reconstruction only. Peak insertion uses the full signal, not online detection.
"""
import argparse
import csv
import hashlib
import json
import sys
from bisect import bisect_left
from pathlib import Path
from urllib.request import urlopen

ORIGIN = "https://hitcrtqxy.github.io/physical-ai-data/"
# Pin the bitstreams used in this experiment. If the published website ever
# changes the data, use a local checkout of commit 9ec48969035aaf3aa2278939e220484b08d7c180.
DIGEST = {
    'hoi': 'b5379bbdba54021b26a68e24cc6d3a645a5af7577b5a4e6d5506eccc9c77b910',
    'battery': 'efa40856755395d6b619fe6cd5865e4dd90a37eebe065252c6eb2bd3fb8cf034',
    'cabinet': 'c764d3e01cc954020def96230e4af67de3b3caec9a930e46c648c060e135c47a',
    'fork': 'eb5377bb9c897930c2a032450a7090d9895bc666fb1618887d1a1edba5cf6e4d',
    'tape': 'e2b7607b72575af8acd8c8f6fd7c966e13be0a47b9f04848133de4a382b08063',
    'towel': '1d61e2a7301b0d7faae7f3fa99828c38132454314c6a9cd4c6716b60c67aaecf'
}
CASES = ('open','close','battery','cabinet','fork','tape','towel')
METHODS = ('uniform','change','insert_peak')
BUDGETS = (8,16,32)
COLUMNS = ('case','source_file','signal','unit','start_s','end_exclusive_s','rows',
           'budget','method','reference_peak','reference_peak_s','retained_peak','retained_peak_s','peak_shift_s',
           'peak_loss','mae','worst_abs_error','worst_error_s','point_times_s','point_values')

def read(key, root):
    source = ('data/' if key == 'hoi' else 'atlasx/') + key + '/sample.json'
    path = (root or Path(__file__).resolve().parents[1]) / source
    if root is not None or path.is_file():
        raw = path.read_bytes()
    else:
        with urlopen(ORIGIN + source, timeout=45) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != DIGEST[key]:
        raise ValueError('Source differs from frozen reference: ' + source)
    return source, json.loads(raw)

def lerp(x, xs, ys):
    i = bisect_left(xs,x)
    if i == 0: return ys[0]
    if i == len(xs): return ys[-1]
    return ys[i-1] + (ys[i]-ys[i-1])*(x-xs[i-1])/(xs[i]-xs[i-1])

def mean(xs):
    return sum(xs)/len(xs)

def compare(src, case, start, rows, n):
    t = [r['t'] for r in rows]
    is_force = case in ('open','close')
    key,unit = ('fn','N') if is_force else ('abs(rs-rc)','native')
    y = [r['fn'] if is_force else abs(r['rs']-r['rc']) for r in rows]
    assert len(rows) == (600 if is_force else 300)
    assert all(r['valid'] for r in rows) and all(a < b for a,b in zip(t,t[1:]))
    def f(x): return lerp(x,t,y)
    i_peak = y.index(max(y))
    q = [(i+0.5)/n for i in range(n)]
    uniform = [start+6*x for x in q]
    diff = [abs(f(x+0.06)-f(x-0.06)) for x in t]
    # Smooth over 11 source samples. Zero pad exactly as the website does.
    sq = [(sum(diff[max(0,i-5):i+6])/11)**2 for i in range(len(t))]
    floor = 0.08 * mean(sq)
    cdf = []
    total = 0
    for v in sq:
        w = v + floor
        total += w
        cdf.append(total-w/2)
    cdf = [p/total for p in cdf]
    change = [lerp(x,cdf,t) for x in q]
    peak = uniform.copy()
    peak[min(range(n),key=lambda i:abs(uniform[i]-t[i_peak]))] = t[i_peak]
    for method,xs in zip(METHODS,(uniform,change,peak)):
        values = [f(x) for x in xs]
        errors = [abs(lerp(x,xs,values)-v) for x,v in zip(t,y)]
        yield (case,src,key,unit,start,start+6,len(t),n,method,max(y),t[i_peak],
               max(values),xs[values.index(max(values))],xs[values.index(max(values))]-t[i_peak],max(y)-max(values),mean(errors),max(errors),t[errors.index(max(errors))],
               '|'.join(format(z,'.9f') for z in xs),'|'.join(format(z,'.9f') for z in values))

def run(root):
    items = {k:read(k,root) for k in DIGEST}
    for case in CASES:
        src,d = items['hoi' if case in ('open','close') else case]
        start = {'open':1.2,'close':10.2}.get(case,(d['duration']-6)/2)
        rows = [r for r in d['rows'] if start <= r['t'] < start+6]
        for n in BUDGETS:
            yield from compare(src,case,start,rows,n)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, help="Local site directory (no network)")
    writer = csv.writer(sys.stdout,lineterminator='\n')
    writer.writerow(COLUMNS)
    for row in run(parser.parse_args().root):
        writer.writerow(format(x,'.9f') if isinstance(x,float) else x for x in row)
if __name__ == '__main__':
    main()
