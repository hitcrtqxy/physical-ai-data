"""Rebuild engine.wasm from a pinned release of Pymunk/Chipmunk2D.

Python 3.12+, ziglang 0.14.1 (pip) or a zig 0.14.1 executable in PATH.
Supply pymunk-6.11.1.tar.gz as the first argument for a local build.
"""
from hashlib import sha256
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
from urllib.request import urlretrieve

HERE = Path(__file__).resolve().parent
ARCHIVE = 'pymunk-6.11.1.tar.gz'
URL = 'https://files.pythonhosted.org/packages/10/c6/ea45f078e138c133d6c0c00457941bb4bd9554be9a763801f32f3470f426/' + ARCHIVE
DIGEST = '1917849f63e1f699df21d6a1f5d1c250adddbae25e9c124f0bed765154c94ef8'
PARTS = ('Arbiter Array BBTree Body Collision Constraint HashSet PolyShape '
         'Robust Shape Space SpaceComponent SpaceStep SpatialIndex').split()


def build():
    try:
        import ziglang
        zig = str(Path(ziglang.__file__).parent / 'zig')
    except ImportError:
        zig = 'zig'
    if subprocess.check_output([zig,'version'], text=True).strip() != '0.14.1':
        raise SystemExit('Zig 0.14.1 is required to reproduce this binary')
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp)/ARCHIVE
        if len(sys.argv)>1:
            shutil.copyfile(sys.argv[1], src)
        else:
            urlretrieve(URL, src)
        if sha256(src.read_bytes()).hexdigest()!=DIGEST:
            raise SystemExit('Source archive digest mismatch')
        with tarfile.open(src) as t:
            t.extractall(path=tmp, filter='data')
        root=Path('pymunk-6.11.1')/'Chipmunk2D'
        sources=['chipmunk.c']+['cp'+name+'.c' for name in PARTS]
        cmd=[
            zig, 'cc', '-target','wasm32-wasi','-mexec-model=reactor','-std=c99',
            '-D_GNU_SOURCE','-DNDEBUG','-DCP_OVERRIDE_MESSAGE','-DCP_USE_DOUBLES=1',
            '-I'+str(root/'include'),'-O3','-ffp-contract=off','-Wl,--export=restart',
            '-Wl,--export=observe','-Wl,--export=advance','-Wl,--strip-all','-Wl,-z,stack-size=131072',
            *(str(root/'src'/n) for n in sources), str(HERE/'engine.c'), '-o','engine.wasm'
        ]
        subprocess.run(cmd, check=True, cwd=tmp)
        output = Path(tmp)/'engine.wasm'
        data=output.read_bytes()
        print('SHA256',sha256(data).hexdigest())
        (HERE/'engine.wasm').write_bytes(data)


if __name__ == '__main__':
    build()
